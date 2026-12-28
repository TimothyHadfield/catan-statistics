"""Check 4 of the Catanatron part of docs/outside-match-plan.md: what a seat is given must not change when cards it can't see change.

Plays games of their own quick player; now and then the hidden cards of two other seats (and the deck) are swapped behind the acting
seat's back. The seat-fair game must stay identical; the plain copy must differ, or this test would prove nothing.
"""
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ctn_server as C  # noqa: E402

from catanatron.game import Game  # noqa: E402


def dump(g):
    s = g.state
    return [sorted(s.player_state.items()), list(s.development_listdeck), list(s.resource_freqdeck), sorted(map(str, g.playable_actions))]


def swap(g, seat, rng):
    """Another truth that looks the same from `seat`: one card traded between two hands, dev cards and deck dealt anew."""
    k = g.copy()
    ps, s = k.state.player_state, k.state
    a, b = rng.sample([q for q in range(4) if q != seat], 2)
    done = [0, 0]
    x = [r for r in C.RESOURCES if ps[f"P{a}_{r}_IN_HAND"]]
    y = [r for r in C.RESOURCES if ps[f"P{b}_{r}_IN_HAND"]]
    pairs = [(r, t) for r in x for t in y if r != t]
    if pairs:
        r, t = rng.choice(pairs)
        for q, less, more in ((a, r, t), (b, t, r)):
            ps[f"P{q}_{less}_IN_HAND"] -= 1
            ps[f"P{q}_{more}_IN_HAND"] += 1
        done[0] = 1
    held = [c for c in C.KINDS if ps[f"P{a}_{c}_IN_HAND"]]
    spots = [(c, i) for c in held for i, d in enumerate(s.development_listdeck) if d != c]
    if spots:
        c, i = rng.choice(spots)
        d = s.development_listdeck[i]
        s.development_listdeck[i] = c
        ps[f"P{a}_{c}_IN_HAND"] -= 1
        ps[f"P{a}_{d}_IN_HAND"] += 1
        ps[f"P{a}_ACTUAL_VICTORY_POINTS"] += (d == "VICTORY_POINT") - (c == "VICTORY_POINT")
        for kind in C.KINDS:
            if kind != "VICTORY_POINT":
                ps[f"P{a}_{kind}_OWNED_AT_START"] = ps[f"P{a}_{kind}_IN_HAND"] > 0
        done[1] = 1
    return k, done


def test_hidden_cards_stay_hidden():
    rng, swaps = random.Random(5), [0, 0]
    for seed in range(40):  # two quick players and two random ones: the random ones buy the dev cards
        g = Game([C.make_player("f" if i % 2 else "random", c) for i, c in enumerate(C.COLORS)], seed=seed)
        while g.winning_color() is None and g.state.num_turns < 400:
            seat = g.state.current_player_index
            if rng.random() < 0.15 and not g.state.is_initial_build_phase and seat == g.state.current_turn_index:
                other, done = swap(g, seat, rng)
                if any(done) and other.winning_color() is None:
                    hands = [[g.state.player_state[f"P{q}_{r}_IN_HAND"] for r in C.RESOURCES] for q in range(4)]  # the count comes from node, the same for both
                    fair = [dump(C.seat_view(x, seat, hands, random.Random(seed))) for x in (g, other)]
                    assert fair[0] == fair[1]
                    assert dump(g) != dump(other)
                    mine = [(k, v) for k, v in fair[0][0] if k.startswith(f"P{seat}_")]
                    assert mine == [(k, v) for k, v in sorted(g.state.player_state.items()) if k.startswith(f"P{seat}_")]
                    swaps = [a + b for a, b in zip(swaps, done)]
            g.play_tick()
    print("hand swaps, dev swaps:", swaps)
    assert min(swaps) > 100
