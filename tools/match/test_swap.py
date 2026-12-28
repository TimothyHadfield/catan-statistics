"""Swap code check for docs/outside-match-plan.md, "Diagnosis": a shared seat's memory must not depend on who picks its moves.

Good Settler plays itself. The same moves are then given to a second server that is never asked for seat 0's moves, only told them:
its memory and its offer notes for seat 0 must be bit for bit the same after every move. Without the look it must differ.
"""
import os
import sys

import torch

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gs_server as S  # noqa: E402

BOARD = {"res": [0, 1, 2, 3, 4, 0, 1, 2, 3, 5, 1, 2, 3, 4, 0, 1, 2, 3, 4], "num": [5, 2, 6, 3, 8, 10, 9, 12, 11, 0, 4, 8, 10, 9, 4, 5, 6, 3, 11],
         "ports": [5, 5, 5, 5, 0, 1, 2, 3, 4], "start": 0, "seats": {str(s): "online" for s in range(4)}, "fair": True}


def replay(seed, shadow):
    a, b = S.Server(), S.Server()
    a.new({**BOARD, "seed": seed})
    b.new({**BOARD, "seed": seed, "shadow": shadow})
    same = moves = own = 0
    while not a.g.done and moves < 3000:
        seat = a.g.actor
        pick = a.act({"seat": seat})["a"]
        if seat != 0:
            assert b.act({"seat": seat})["a"] == pick
        a.step({"m": [[pick, None]]})
        b.step({"m": [[pick, None]]})
        b.g._state[:] = a.g._state
        moves += 1
        own += seat == 0
        x, y = a.agents["online"], b.agents["online"]
        if 0 in x.hidden:
            same += 0 in y.hidden and torch.equal(x.hidden[0], y.hidden[0])
            if shadow:
                assert x.rules.offers == y.rules.offers and x.rules.signatures == y.rules.signatures
        else:
            same += 0 not in y.hidden
    return same, moves, own, b.looks


def test_memory_follows_overridden_moves():
    for seed in (1, 2, 3):
        same, moves, own, looks = replay(seed, [0])
        print("moves", moves, "of seat 0", own, "looks", looks, "same memory", same)
        assert same == moves and looks == own > 50
    same, moves, own, looks = replay(1, [])
    print("without looks: same memory", same, "of", moves)
    assert looks == 0 and same < moves / 4
