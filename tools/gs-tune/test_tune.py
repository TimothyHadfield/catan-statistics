"""Checks of tune.py on the runner (docs/gs-tune-plan.md). Each has a planted fault that must be noticed."""
import os
import sys

import numpy as np
import pytest
import torch
from torch.nn import functional as F

sys.path.insert(0, os.path.dirname(__file__))
import tune  # noqa: E402
from goodsettler import Agent, load_model  # noqa: E402


@pytest.fixture(scope="module")
def net():
    torch.set_num_threads(2)
    return load_model(os.environ["GOODSETTLER_MODEL"]).eval()


def by_agent(net, seed, games_mask=True, rules="online"):
    """The same setting through their own Agent, one table at a time: the moves it makes."""
    t, agent, moves = tune.Table(seed, "LLLL"), Agent(net, rules=rules), []
    t.rules = None  # their Agent brings its own rules
    g, plain = t.g, t.g.legal_mask
    while not g.done and len(moves) < 3000:
        s = g.actor
        g.legal_mask = plain
        m = t.legal(s) if games_mask else plain()
        g.legal_mask = lambda m=m: m
        real = g.observation
        g.observation = lambda seat, o=t.observation(s): o
        a = agent.act(g, s)
        g.observation, g.legal_mask = real, plain
        g.step(a)
        moves.append(a)
    return moves


def by_pool(net, seeds):
    log = {s: [] for s in seeds}

    class T(tune.Table):
        def __init__(self, seed):
            super().__init__(seed, "LLLL")
            self.seed = seed

        def play(self, seat, a):
            log[self.seed].append(a)
            return super().play(seat, a)

    pool = tune.Pool({"L": tune.Player(net, 0.0)}, lambda i: T(seeds[i]) if i < len(seeds) else None, len(seeds), 1)
    while any(t is not None for t in pool.tables):
        pool.step()
    return log


def test_same_moves_as_their_agent(net):
    seeds = [2050_00001, 2050_00002, 2050_00003, 2050_00004]
    log, bare, raw = by_pool(net, seeds), 0, 0
    for s in seeds:
        assert log[s] == by_agent(net, s), s
        bare += log[s] == by_agent(net, s, games_mask=False)
        raw += log[s] == by_agent(net, s, rules=None)
    print("games of", [len(log[s]) for s in seeds], "moves; the same without our offer rule in", bare, "of 4, without its online rules in", raw)
    assert raw < 4  # the planted fault: left-out rules must show (our offer rule never bit in these games)
    assert len(set(map(len, log.values()))) > 1


def test_our_harbours():
    from goodsettler import topology as T
    assert os.environ["OUR_PORTS"] == str([list(p) for p in T.PORT_TO_NODE]).replace(" ", "")


def test_fair_deck(net):
    t = tune.Table(2050_00009, "LLLL")
    rng = np.random.default_rng(1)
    checked = leaks = 0
    while not t.g.done and checked < 40:
        s = t.g.actor
        held = (t._field("player_dev", 20) + t._field("player_dev_bought_this_turn", 20)).reshape(4, 5)
        other = next((p for p in range(4) if p != s and held[p].sum()), None)
        if other is not None:  # one of their cards changes place with another kind in the deck
            deck, k = t._field("dev_deck", 5), int(np.flatnonzero(t._field("player_dev", 20).reshape(4, 5)[other] > 0)[0]) if t._field("player_dev", 20).reshape(4, 5)[other].any() else None
            swap = [j for j in range(5) if j != k and deck[j] > 0] if k is not None and k != 1 else []
            swap = [j for j in swap if j != 1]
            if swap:
                before, raw = t.observation(s), t.g.observation(s)
                o, p = t.g.O["player_dev"] + other * 5, t.g.O["dev_deck"]
                st, j = t.g._state, swap[0]
                st[o + k] -= 1; st[o + j] += 1; st[p + k] += 1; st[p + j] -= 1
                assert np.array_equal(before, t.observation(s))
                leaks += not np.array_equal(raw, t.g.observation(s))
                st[o + k] += 1; st[o + j] -= 1; st[p + k] -= 1; st[p + j] += 1
                checked += 1
        t.play(s, int(rng.choice(np.flatnonzero(t.legal(s)))))
    print("swaps", checked, "seen by the engine's own view", leaks)
    assert checked > 5 and leaks == checked


def play_some(net, temp, core=False):
    pool = tune.Pool({"L": tune.Player(net, temp, True)}, lambda i: tune.Table(2051_00000 + i, "LLLL"), 6, 3)
    pool.keep_core = core
    done = []
    while len(done) < 12:
        for t in pool.step():
            done += [(t.steps[s], 1.0 if t.g.winner == s else -1.0) for s in range(4)]
    return tune.batch_of(done, 0.95), done


def test_learning_step(net):
    import copy
    n = copy.deepcopy(net)
    b, done = play_some(n, 0.7, core=True)
    logits, value, _ = n(b["obs"], b["hidden"])
    lp = F.log_softmax((logits / 0.7).masked_fill(~b["legal"], -1e9), -1).gather(1, b["action"][:, None])[:, 0]
    assert float((lp - b["logp"]).abs().max()) < 2e-3  # the stored odds are the odds under the weights that played
    wrong = F.log_softmax(logits.masked_fill(~b["legal"], -1e9), -1).gather(1, b["action"][:, None])[:, 0]
    assert float((wrong - b["logp"]).abs().max()) > 0.05  # and a wrong temperature shows
    assert torch.allclose(n.value_head(b["core"])[:, 0], value, atol=1e-4)
    assert b["legal"].gather(1, b["action"][:, None]).all() and (b["legal"].sum(1) > 1).all()
    assert sum(r > 0 for _, r in done) * 4 == len(done)

    class O:
        temp, mb, clip, vf, max_kl = 0.7, 256, 0.1, 0.5, 0.02
    policy = lambda m: m(b["obs"][:200], b["hidden"][:200])[0]
    p0 = policy(n).detach()
    game, won, before = torch.arange(len(b["won"])) // 40, torch.tensor(b["won"], dtype=torch.float32), {k: v.clone() for k, v in n.value_head.state_dict().items()}
    noise = tune.learn_value(n, b["core"], won[torch.randperm(len(won))], game)  # nothing to learn: must not end worse on held-out games
    assert noise["held_after"] >= noise["held_before"]
    n.value_head.load_state_dict(before)
    r = tune.learn_value(n, b["core"], torch.sign(b["core"][:, 0] - b["core"][:, 0].median()), game, mb=32)  # something to learn; small groups, as three games in groups of 512 are only a step or two a pass
    assert r["held_after"] > r["held_before"] + 0.2
    assert torch.equal(p0, policy(n).detach())  # fitting the win estimate leaves the policy alone
    n.value_head.load_state_dict(before)
    # a made-up reward for one kind of move makes that move likelier: the sign of the update is right
    end = b["action"] == 181
    b["adv"] = end.float()
    opt = torch.optim.Adam(n.parameters(), lr=1e-5)
    odds = lambda: float(F.log_softmax((n(b["obs"][end], b["hidden"][end])[0] / 0.7).masked_fill(~b["legal"][end], -1e9), -1)[:, 181].mean())
    a = odds()
    tune.learn(n, opt, b, O)
    assert odds() > a


def test_advantages():
    a = tune.advantages([0.1, 0.2, 0.3], 1.0, 1.0)
    assert np.allclose(a, [0.9, 0.8, 0.7])
    assert np.allclose(tune.advantages([0.1, 0.2, 0.3], 1.0, 0.0), [0.1, 0.1, 0.7])


def test_team_average(tmp_path):
    from safetensors.torch import save_file

    class O:
        out, round, jobs, minutes = str(tmp_path), 10, 2, 40
    a, b = torch.nn.Linear(2, 1), torch.nn.Linear(2, 1)
    team = tune.Team(a, O)
    team.tick(601)
    sent = a.weight.detach().clone()
    tune.save(b, str(tmp_path / "other.safetensors"))
    with torch.no_grad():
        a.weight.add_(1.0)  # learns on while the average is on its way
    tune.mean(team.path("avg", 1), [team.path("send", 1), str(tmp_path / "other.safetensors")])
    team.tick(700)
    assert torch.allclose(a.weight, (sent + b.weight) / 2 + 1.0)
    team.tick(1201); team.tick(1801)  # two copies out: only the newer one may correct
    assert team.k == 3
    now = a.weight.detach().clone()
    save_file({k: v + 5 for k, v in team.sent[2].items()}, team.path("avg", 2))
    team.tick(1802)
    assert torch.equal(now, a.weight)
    save_file({k: v + 2 for k, v in team.sent[3].items()}, team.path("avg", 3))
    team.tick(1803)
    assert torch.allclose(a.weight, now + 2)
