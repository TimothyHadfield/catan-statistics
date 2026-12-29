"""Step F (docs/gs-tune-plan.md): keep training Good Settler by playing, on GitHub Actions only.

    tune.py train --out DIR --minutes 60 [--job 0 --jobs 4 --round 15] [--resume DIR]   play and learn
    tune.py mean OUT IN [IN ...]                                                       average weight files
    tune.py duel --a DIR --b DIR --games 1000 [--ta 1 --tb 0]                          two seats each, in its own engine

Uses the installed `goodsettler` package through its public classes; no code or weights of it live in this repo.
Our setting on top of its engine: our harbours (tools/match/our-ports.js, before the install), the fair deck, its online move
rules and no resource on both sides of an offer. Loss = clipped PPO, reward +1 win / -1 loss, one pass over each decision.
A team of jobs: every --round minutes a job writes send-K.safetensors, and adds (mean - what it sent) once avg-K.safetensors is there.
"""
import argparse
import json
import os
import sys
import time

import numpy as np
import torch
from torch.nn import functional as F

OPEN, GIVE, WANT = 278, 268, 273
DECK_AT = 1037                      # 5 observation floats: the remaining dev deck by type, / 25
MAX_DECISIONS = 6000                # a game this long counts as lost by everyone


# ---------------------------------------------------------------- one game in our setting
class Table:
    def __init__(self, seed, kinds, rules=True):
        from goodsettler import Game
        from goodsettler.rules import OnlineRules
        self.g, self.kinds, self.rules, self.n = Game(int(seed)), kinds, OnlineRules() if rules else None, 0
        self.hidden = np.zeros((4, 256), dtype=np.float32)
        self.steps = [[], [], [], []]

    def _field(self, name, n):
        o = self.g.O[name]
        return self.g._state[o:o + n].astype(int)

    def observation(self, seat):  # the same change as tools/match/gs_server.py: the deck only as far as this seat can know it
        obs = self.g.observation(seat)
        held = (self._field("player_dev", 20) + self._field("player_dev_bought_this_turn", 20)).reshape(4, 5)
        deck = self._field("dev_deck", 5)
        unseen = deck + held.sum(0) - held[seat]
        total = unseen.sum()
        obs[DECK_AT:DECK_AT + 5] = unseen * (deck.sum() / total) / 25.0 if total else 0.0
        return obs

    def legal(self, seat):
        m = self.g.legal_mask()
        if m[GIVE:OPEN + 1].any():
            give, want = self.g.trade_give > 0, self.g.trade_want > 0
            m[WANT:WANT + 5] &= ~give
            m[GIVE:GIVE + 5] &= ~want
        if self.rules is not None:
            f = self.rules.filter(self.g, seat, m)
            if f.any():
                m = f
        return m

    def refused(self, seat, a):  # an offer its own rules refuse is taken off the list and the seat picks again
        return self.rules is not None and a == OPEN and not self.rules.admit(self.g, seat, a)[0]

    def play(self, seat, a):
        if self.rules is not None:
            self.rules.observe(self.g, seat, a)
        self.g.step(a)
        self.n += 1
        return self.g.done or self.n >= MAX_DECISIONS


class Player:
    """A network with a way to pick: temperature 0 = its best move, else a draw from logits / temperature."""

    def __init__(self, net, temperature, record=False):
        self.net, self.t, self.record, self.core = net, temperature, record, None
        net.value_head.register_forward_hook(lambda m, i, o: setattr(self, "core", i[0].detach()))


class Pool:
    """Many tables side by side. kinds of a table: which player sits on each seat."""

    def __init__(self, players, new_table, size, seed):
        self.players, self.new_table, self.made = players, new_table, 0
        self.gen = torch.Generator().manual_seed(seed)
        self.tables = [self._next() for _ in range(size)]
        self.decisions = 0
        self.keep_core = False

    def _next(self):
        t = self.new_table(self.made)
        self.made += 1
        return t

    @torch.no_grad()
    def step(self):
        """Every table makes one decision. Returns the tables that ended."""
        groups = {}
        for i, t in enumerate(self.tables):
            if t is not None:
                groups.setdefault(t.kinds[t.g.actor], []).append(i)
        ended = []
        for kind, idx in groups.items():
            pl = self.players[kind]
            ts = [self.tables[i] for i in idx]
            seats = [t.g.actor for t in ts]
            obs = np.stack([t.observation(s) for t, s in zip(ts, seats)]).astype(np.float32)
            legal = np.stack([t.legal(s) for t, s in zip(ts, seats)])
            hid = np.stack([t.hidden[s] for t, s in zip(ts, seats)])
            logits, value, h = pl.net(torch.from_numpy(obs), torch.from_numpy(hid))
            pick = self._pick(logits, legal, pl.t)
            again = [j for j, (t, s) in enumerate(zip(ts, seats)) if t.refused(s, int(pick[j]))]
            if again:
                legal[again, OPEN] = False
                pick[again] = self._pick(logits[again], legal[again], pl.t)
            if pl.record:
                lg = (logits / max(pl.t, 1e-6)).masked_fill(~torch.from_numpy(legal), -1e9)
                logp = F.log_softmax(lg, -1).gather(1, pick[:, None])[:, 0].numpy()
            value, h, core = value.numpy(), h.numpy(), pl.core.numpy() if self.keep_core and pl.record else None
            for j, (i, t, s) in enumerate(zip(idx, ts, seats)):
                t.hidden[s] = h[j]
                a = int(pick[j])
                if pl.record:
                    t.steps[s].append((obs[j], np.packbits(legal[j]), hid[j], a, logp[j], value[j], legal[j].sum() > 1, None if core is None else core[j]))
                self.decisions += 1
                if t.play(s, a):
                    ended.append(t)
                    self.tables[i] = self._next()
        return ended

    def _pick(self, logits, legal, temp):
        lg = logits.masked_fill(~torch.from_numpy(legal), -1e9)
        if temp <= 0:
            return lg.argmax(1)
        u = torch.rand(lg.shape, generator=self.gen).clamp_(1e-10, 1 - 1e-7)
        return (lg / temp - torch.log(-torch.log(u))).masked_fill(~torch.from_numpy(legal), -float("inf")).argmax(1)


# ---------------------------------------------------------------- learning
def advantages(value, reward, lam):
    v = np.append(np.asarray(value, dtype=np.float64), 0.0)
    a, last = np.zeros(len(value)), 0.0
    for i in reversed(range(len(value))):
        last = (reward if i == len(value) - 1 else 0.0) + v[i + 1] - v[i] + lam * last
        a[i] = last
    return a


def batch_of(games, lam):
    """Finished seats [(steps, reward)] -> arrays of the decisions with a real choice."""
    cols, adv, ret, val, won = [], [], [], [], []
    for steps, reward in games:
        a = advantages([s[5] for s in steps], reward, lam)
        for s, x in zip(steps, a):
            if s[6]:
                cols.append(s); adv.append(x); ret.append(x + s[5]); val.append(s[5]); won.append(reward)
    pick = lambda k: np.stack([c[k] for c in cols])
    return {"obs": torch.from_numpy(pick(0)), "legal": torch.from_numpy(np.unpackbits(pick(1), axis=1)[:, :286].astype(bool)), "hidden": torch.from_numpy(pick(2)),
            "action": torch.tensor([c[3] for c in cols]), "logp": torch.tensor(np.array([c[4] for c in cols], dtype=np.float32)), "adv": torch.tensor(np.array(adv, dtype=np.float32)),
            "ret": torch.tensor(np.array(ret, dtype=np.float32)), "value": np.array(val), "won": np.array(won), "core": None if cols[0][7] is None else torch.from_numpy(pick(7))}


def fit(value, won):
    """How well the win estimate fits results: share of the spread it explains, and its mean error (0 = right on average)."""
    return float(1 - ((won - value) ** 2).mean() / max(1e-9, won.var())), float((value - won).mean())


def learn_value(net, core, won, game, mb=512, lr=1e-4, most=12):
    """Fit the win estimate alone, on plain results of whole games. Every fifth game is held out; the best state on those is kept
    (the untouched one included), so it can't get worse by learning a few games by heart."""
    held = game % 5 == 0
    x, y, hx, hy = core[~held], won[~held], core[held], won[held]
    opt = torch.optim.Adam(net.value_head.parameters(), lr=lr)
    copy = lambda: {k: v.detach().clone() for k, v in net.value_head.state_dict().items()}

    def explains():
        with torch.no_grad():
            v = torch.cat([net.value_head(c.float())[:, 0] for c in hx.split(8192)])
        return fit(v.numpy(), hy.numpy())
    first = best = explains()
    state, bad, passes = copy(), 0, 0
    while passes < most and bad < 3:
        for idx in torch.randperm(len(x)).split(mb):
            loss = 0.5 * (net.value_head(x[idx].float())[:, 0] - y[idx]).pow(2).mean()
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
        passes += 1
        now = explains()
        bad += 1
        if now[0] > best[0]:
            best, state, bad = now, copy(), 0
    net.value_head.load_state_dict(state)
    return {"value_games": int(len(torch.unique(game))), "value_choices": len(core), "passes": passes, "held_before": round(first[0], 4), "held_after": round(best[0], 4), "bias_before": round(first[1], 4), "bias_after": round(best[1], 4)}


def learn(net, opt, b, o):
    adv = (b["adv"] - b["adv"].mean()) / (b["adv"].std() + 1e-8)
    log = {"kl": [], "clipped": [], "entropy": [], "value_loss": []}
    seen, stop = 0, False
    for idx in torch.randperm(len(adv)).split(o.mb):
        if len(idx) < o.mb // 2:
            break
        logits, value, _ = net(b["obs"][idx], b["hidden"][idx])
        lp = F.log_softmax((logits / o.temp).masked_fill(~b["legal"][idx], -1e9), -1)
        d = lp.gather(1, b["action"][idx, None])[:, 0] - b["logp"][idx]
        r = d.exp()
        pg = -torch.min(r * adv[idx], r.clamp(1 - o.clip, 1 + o.clip) * adv[idx]).mean()
        vl = 0.5 * (value - b["ret"][idx]).pow(2).mean()
        opt.zero_grad(set_to_none=True)
        (pg + o.vf * vl).backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(), 0.5)
        opt.step()
        seen += len(idx)
        with torch.no_grad():
            kl = float((r - 1 - d).mean())
            for k, v in (("kl", kl), ("clipped", float(((r - 1).abs() > o.clip).float().mean())), ("entropy", float(-(lp.exp() * lp).sum(-1).mean())), ("value_loss", float(vl))):
                log[k].append(v)
        if kl > 3 * o.max_kl:  # far off: leave the rest of this batch
            stop = True
            break
    q = max(1, len(log["kl"]) // 4)
    return {**{k: float(np.mean(v)) for k, v in log.items()}, "kl_end": float(np.mean(log["kl"][-q:])), "learned": seen, "stopped": stop}


def save(net, path):
    from safetensors.torch import save_file
    save_file({k: v.detach().contiguous().clone() for k, v in net.state_dict().items()}, path + ".tmp")
    os.replace(path + ".tmp", path)


def mean(out, files):
    from safetensors.torch import load_file, save_file
    sets = [load_file(f) for f in files]
    save_file({k: torch.stack([s[k].float() for s in sets]).mean(0).contiguous() for k in sets[0]}, out + ".tmp")
    os.replace(out + ".tmp", out)
    print(f"mean of {len(sets)} -> {out}", flush=True)


class Team:
    """Weights shared with the other jobs of the team, without waiting for them except at the very end."""

    def __init__(self, net, o):
        self.net, self.dir, self.every, self.sent, self.k, self.used = net, o.out, o.round * 60, {}, 0, 0
        self.last = round(o.minutes / o.round) if o.jobs > 1 else 0

    def path(self, kind, k):
        return os.path.join(self.dir, f"{kind}-{k}.safetensors")

    def tick(self, elapsed):
        while self.k < self.last - 1 and elapsed >= (self.k + 1) * self.every:
            self.send()
        self.take()

    def send(self):
        self.k += 1
        self.sent[self.k] = {n: v.detach().clone() for n, v in self.net.state_dict().items()}
        save(self.net, self.path("send", self.k))

    def take(self):
        from safetensors.torch import load_file
        for k in sorted(self.sent):
            if os.path.exists(self.path("avg", k)):
                avg, sent = load_file(self.path("avg", k)), self.sent.pop(k)
                if k < self.k:  # a newer copy is already out and holds the same difference: that one corrects it, once
                    continue
                with torch.no_grad():
                    for n, v in self.net.state_dict().items():
                        v.add_(avg[n] - sent[n])
                self.used += 1

    def finish(self):
        if not self.last:
            return
        while self.k < self.last - 1:  # rounds the last updates ran over
            self.send()
        self.send()
        t = time.time()
        while self.sent and time.time() - t < 20 * 60:
            self.take()
            time.sleep(1)


def train(o):
    from goodsettler import load_model
    torch.set_num_threads(o.threads)
    torch.manual_seed(o.seed * 100 + o.job)
    os.makedirs(o.out, exist_ok=True)
    first = load_model(os.environ["GOODSETTLER_MODEL"]).eval()
    net = load_model(o.resume if o.resume else os.environ["GOODSETTLER_MODEL"])
    for p in first.parameters():
        p.requires_grad_(False)
    head = list(net.value_head.parameters())
    ids = {id(p) for p in head}
    opt = torch.optim.Adam([{"params": [p for p in net.parameters() if id(p) not in ids], "lr": o.lr}, {"params": head, "lr": o.vlr}], eps=1e-5)
    if o.resume and os.path.exists(os.path.join(o.resume, "opt.pt")):
        opt.load_state_dict(torch.load(os.path.join(o.resume, "opt.pt"), weights_only=True))

    base = 5_000_000 + o.seed * 100_000_000 + o.job * 1_000_000

    def table(i):  # every third table is all learner; on the others two seats are the original, playing its best move
        k = "LLLL" if i % 3 == 0 else ("LFLF", "FLFL", "LLFF", "FLLF", "FFLL", "LFFL")[(i - i // 3 - 1) % 6]
        return Table(base + i, k)

    pool = Pool({"L": Player(net, o.temp, True), "F": Player(first, 0.0)}, table, o.pool, o.seed * 100 + o.job)
    team, t0, it, total = Team(net, o), time.time(), 0, 0
    log = open(os.path.join(o.out, "log.jsonl"), "a")
    def write(row):
        log.write(json.dumps(row) + "\n"); log.flush()
        print(json.dumps(row), flush=True)
    stock, games = [], 0  # what the win estimate is fitted on
    while True:
        elapsed = time.time() - t0
        if elapsed >= o.minutes * 60:
            break
        warm = elapsed < o.warm * 60
        if stock and not warm:
            write(learn_value(net, *(torch.cat(c) for c in zip(*stock))))
            stock = []
            for t in pool.tables:  # games under way: their estimates so far, by the new one
                for s in range(4):
                    if t.steps[s]:
                        with torch.no_grad():
                            v = net.value_head(torch.from_numpy(np.stack([x[7] for x in t.steps[s]])))[:, 0].numpy()
                        t.steps[s] = [x[:5] + (v[i], x[6], None) for i, x in enumerate(t.steps[s])]
        pool.keep_core = warm
        a, d0, done, n, mixed, wins, stuck, owner = time.time(), pool.decisions, [], 0, 0, 0, 0, []
        net.eval()
        while n < o.batch and time.time() - t0 < o.minutes * 60:
            for t in pool.step():
                w = t.g.winner
                stuck += w is None
                if "F" in t.kinds:
                    mixed += 1
                    wins += w is not None and t.kinds[w] == "L"
                games += 1
                for s in range(4):
                    if t.kinds[s] == "L" and t.steps[s]:
                        done.append((t.steps[s], 1.0 if w == s else -1.0))
                        real = sum(1 for x in t.steps[s] if x[6])
                        n += real
                        owner += [games] * real
        played, mid = pool.decisions - d0, time.time()
        if n < o.batch:
            break  # out of time: a part batch isn't learned from
        b = batch_of(done, o.lam)
        ev, bias = fit(b["value"], b["won"])
        if warm:
            stock.append((b["core"].half(), torch.tensor(b["won"], dtype=torch.float32), torch.tensor(owner)))
        r = {} if warm else learn(net, opt, b, o)
        it += 1
        total += 0 if warm else r["learned"]
        end = time.time()
        row = {"it": it, "warm": warm, "min": round((end - t0) / 60, 1), "seats": len(done), "choices": n, "played": played, "play_s": round(mid - a, 1), "learn_s": round(end - mid, 1),
               "play_per_s": round(played / (mid - a), 1), "learn_per_s": round(r.get("learned", 0) / max(0.01, end - mid), 1), "mixed": mixed, "mixed_win": round(wins / max(1, mixed), 4), "stuck": stuck,
               "explains": round(ev, 4), "bias": round(bias, 4), "averaged": team.used, "total": total, **{k: (round(v, 5) if isinstance(v, float) else v) for k, v in r.items()}}
        write(row)
        if not all(torch.isfinite(p).all() for p in net.parameters()):
            raise RuntimeError("weights are not finite")
        team.tick(time.time() - t0)
    team.finish()
    net.save_pretrained(os.path.join(o.out, "final"))
    torch.save(opt.state_dict(), os.path.join(o.out, "final", "opt.pt"))
    open(os.path.join(o.out, "done"), "w").write(json.dumps({"learned": total, "averaged": team.used, "left": len(team.sent)}))
    print(f"done: {total} decisions learned from, {team.used} averages used, {len(team.sent)} never came", flush=True)


def duel(o):
    """a and b on two seats each, every seating of a board; even = 50%."""
    from goodsettler import load_model
    torch.set_num_threads(o.threads)
    seats = ("ABAB", "BABA", "AABB", "BBAA")
    base = o.seed * 100_000
    pool = Pool({"A": Player(load_model(o.a), o.ta), "B": Player(load_model(o.b), o.tb)}, lambda i: Table(base + i // 4, seats[i % 4]) if i < o.games else None, min(o.pool, o.games), o.seed)
    wins = games = stuck = 0
    t0 = time.time()
    while any(t is not None for t in pool.tables):
        for t in pool.step():
            games += 1
            stuck += t.g.winner is None
            wins += t.g.winner is not None and t.kinds[t.g.winner] == "A"
    p, dt = wins / games, time.time() - t0
    se = (p * (1 - p) / games) ** 0.5
    r = {"a": o.a, "b": o.b, "ta": o.ta, "tb": o.tb, "games": games, "a_wins": round(p, 4), "lo": round(p - 1.96 * se, 4), "hi": round(p + 1.96 * se, 4), "stuck": stuck, "decisions": pool.decisions, "per_s": round(pool.decisions / dt, 1), "seconds": round(dt)}
    print(json.dumps(r), flush=True)
    if o.json:
        open(o.json, "w").write(json.dumps(r))


def main(argv):
    if argv[0] == "mean":
        return mean(argv[1], argv[2:])
    p = argparse.ArgumentParser()
    p.add_argument("cmd")
    p.add_argument("--threads", type=int, default=os.cpu_count())
    p.add_argument("--seed", type=int, default=0)
    p.add_argument("--pool", type=int, default=96)
    p.add_argument("--games", type=int, default=1000)
    p.add_argument("--a"); p.add_argument("--b"); p.add_argument("--json")
    p.add_argument("--ta", type=float, default=0.0); p.add_argument("--tb", type=float, default=0.0)
    p.add_argument("--out"); p.add_argument("--resume")
    p.add_argument("--job", type=int, default=0); p.add_argument("--jobs", type=int, default=1)
    p.add_argument("--minutes", type=float, default=30); p.add_argument("--warm", type=float, default=0); p.add_argument("--round", type=float, default=15)
    p.add_argument("--batch", type=int, default=16384); p.add_argument("--mb", type=int, default=512)
    p.add_argument("--temp", type=float, default=0.5); p.add_argument("--lr", type=float, default=1e-5); p.add_argument("--vlr", type=float, default=1e-5)
    p.add_argument("--clip", type=float, default=0.1); p.add_argument("--vf", type=float, default=0.5); p.add_argument("--lam", type=float, default=0.95); p.add_argument("--max-kl", type=float, default=0.02)
    o = p.parse_args(argv)
    {"train": train, "duel": duel}[o.cmd](o)


if __name__ == "__main__":
    main(sys.argv[1:])
