"""Good Settler side of tools/match (docs/outside-match-plan.md). Runs on GitHub Actions only.

Drives the installed `goodsettler` package through its public classes: one mirrored game and the agents of its seats.
Reads one JSON command a line on stdin and answers with one JSON line on stdout. No game rules live here: node owns the
referee, compares the state bytes this sends back and says what to patch.
"""
import base64
import json
import os
import sys
import time

import numpy as np
import torch

import goodsettler
from goodsettler import Agent, Game, load_model
from goodsettler import topology as T

DECK_AT = 1037  # 5 observation floats: the remaining dev deck by type, / 25
START_DECK = np.array([14, 5, 2, 2, 2])
FORCE_TRIES = 200000


class Server:
    def __init__(self):
        torch.set_num_threads(1)
        self.net = load_model(os.environ["GOODSETTLER_MODEL"])
        self.agents = {}
        self.rng = np.random.default_rng(1)
        self.g = Game(0)
        self.fresh = bytes(self.g._state)
        self.seats = {}
        self.shadow = set()  # seats that share their moves with another player: Good Settler looks at every position all the same
        self.acted = None  # the seat whose memory already took in the present position
        self.looks = 0
        self.fair = True
        self.removed = None
        self.bit = False

    def agent(self, mode):
        if mode not in self.agents:
            kind, _, name = mode.partition("@")  # online@x = the weights in $GOODSETTLER_MODEL_x (step F, docs/gs-tune-plan.md)
            a = Agent(load_model(os.environ["GOODSETTLER_MODEL_" + name]) if name else self.net, rules="online" if kind == "online" else None)
            plain = a.choose

            def choose(logits, legal, a=a, plain=plain):
                pick = plain(logits, legal)
                if self.removed is not None:  # would the policy have taken a move the bridge took away?
                    gone = self.removed if a.rules is None else a.rules.filter(self.g, self.g.actor, self.removed)
                    if gone.any():
                        self.bit = self.bit or bool(gone[plain(logits, legal | gone)])
                return pick

            a.choose = choose
            self.agents[mode] = a
        return self.agents[mode]

    # ---- state access
    def field(self, name, n):
        o = self.g.O[name]
        return self.g._state[o:o + n]

    def remask(self):
        self.g.compute_mask()
        self.field("action_mask", 40)[:] = self.g._words.view(np.uint8)

    def reply(self, **kw):
        kw["s"] = base64.b64encode(self.g._state.tobytes()).decode()
        return kw

    def observation(self, pov=None):
        seat = self.g.actor if pov is None else int(pov)
        obs = Game.observation(self.g, seat)
        if self.fair:
            held = (self.field("player_dev", 20).astype(int) + self.field("player_dev_bought_this_turn", 20)).reshape(4, 5)
            deck = self.field("dev_deck", 5).astype(int)
            unseen = deck + held.sum(0) - held[seat]  # what this seat has not seen: public plays and own cards are out
            total = unseen.sum()
            obs[DECK_AT:DECK_AT + 5] = unseen * (deck.sum() / total) / 25.0 if total else 0.0
        return obs

    # ---- commands
    def hello(self, c):
        return {"offsets": self.g.O, "edges": [list(e) for e in T.EDGE_TO_NODE], "ports": [list(p) for p in T.PORT_TO_NODE],
                "hexes": [list(h) for h in T.HEX_TO_NODE], "version": getattr(goodsettler, "__version__", "?"), "torch": torch.__version__}

    def new(self, c):
        g = self.g = Game(int(c["seed"]))
        g._board[:] = np.array(c["res"] + c["num"] + c["ports"], dtype=np.uint8)
        self.field("robber_hex", 1)[0] = c["res"].index(5)
        self.field("start_player", 1)[0] = self.field("current_player", 1)[0] = c["start"]
        self.remask()
        g.observation = self.observation
        self.seats = {int(k): v for k, v in c["seats"].items()}
        self.shadow, self.acted, self.looks = set(c.get("shadow", [])), None, 0
        self.fair = bool(c["fair"])
        self.rng = np.random.default_rng(int(c["seed"]))
        for m in set(self.seats.values()) - {"random"}:
            self.agent(m).reset()
        return self.reply()

    def act(self, c):
        g, seat = self.g, int(c["seat"])
        if g.actor != seat:
            raise RuntimeError(f"seat {seat} asked, {g.actor} to act")
        native = g.legal_mask()
        legal = native.copy()
        legal[c.get("deny", [])] = False
        if not legal.any():
            raise RuntimeError("no move left for " + str(seat))
        if self.seats[seat] == "random":
            return {"a": int(self.rng.choice(np.flatnonzero(legal))), "us": 0, "bit": 0}
        self.removed, self.bit = native & ~legal, False
        if not self.removed.any():
            self.removed = None
        mask = self.field("action_mask", 40)
        keep = mask.copy()
        mask[:] = np.packbits(np.concatenate([legal, np.zeros(320 - len(legal), bool)]), bitorder="little")
        t = time.perf_counter()
        if self.acted == seat:
            raise RuntimeError(f"seat {seat} asked twice in one position")
        a = int(self.agent(self.seats[seat]).act(g, seat))
        self.acted = seat
        us = (time.perf_counter() - t) * 1e6
        mask[:] = keep
        if not legal[a]:
            raise RuntimeError(f"picked a barred move {a}")
        return {"a": a, "us": round(us), "bit": int(self.bit)}

    def outcome(self, c, want):
        """Did the step on copy `c` give the referee's outcome? want = {dice} | {seat, card} | {victim, res}"""
        def at(g, name, row, col):
            return int(g._state[g.O[name] + row * 5 + col])
        if "dice" in want:
            return c.dice_roll == want["dice"]
        if "card" in want:
            n = lambda g: at(g, "player_dev", want["seat"], want["card"]) + at(g, "player_dev_bought_this_turn", want["seat"], want["card"])
            return n(c) == n(self.g) + 1
        return at(c, "player_resources", want["victim"], want["res"]) == at(self.g, "player_resources", want["victim"], want["res"]) - 1

    def look(self, a):
        """The seat to move is about to make move `a`, picked by the other player: take the position into its memory first."""
        seat = self.g.actor
        if seat in self.shadow and self.acted != seat:
            agent = self.agent(self.seats[seat])
            agent.policy(self.g.observation(seat), seat)
            if agent.rules is not None:
                agent.rules.observe(self.g, seat, a)
            self.looks += 1
        self.acted = None

    def step(self, c):
        for a, want in c["m"]:
            self.look(a)
            if not want:
                self.g.step(a)
                continue
            for _ in range(FORCE_TRIES):
                k = self.g.copy()
                o = k.O["rng"]
                k._state[o:o + 16] = self.rng.integers(0, 256, 16, dtype=np.uint8)
                k.step(a)
                if self.outcome(k, want):
                    self.g._state[:] = k._state
                    break
            else:
                raise RuntimeError(f"could not force {want} on move {a}")
        return self.reply()

    def patch(self, c):
        self.acted = None
        for at, data in c["w"]:
            self.g._state[at:at + len(data)] = np.array(data, dtype=np.uint8)
        if c.get("mask", True):
            self.remask()
        else:  # test only: a mirror whose list of legal moves has lost its last entry (trade building steps aside)
            m = self.g.legal_mask()
            m[np.flatnonzero(m[:268])[-1]] = False
            self.field("action_mask", 40)[:] = np.packbits(np.concatenate([m, np.zeros(34, bool)]), bitorder="little")
        return self.reply()


def main():
    out = os.fdopen(os.dup(1), "w", buffering=1)
    os.dup2(2, 1)  # anything a library prints goes to stderr, never into the protocol
    srv = Server()
    for line in sys.stdin:
        c = json.loads(line)
        try:
            r = getattr(srv, {"hello": "hello", "new": "new", "act": "act", "step": "step", "patch": "patch"}[c["c"]])(c)
        except Exception as e:  # node counts the game as an error and starts the next one
            r = {"err": f"{type(e).__name__}: {e}"}
        out.write(json.dumps(r) + "\n")


if __name__ == "__main__":
    main()
