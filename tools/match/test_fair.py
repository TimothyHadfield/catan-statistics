"""Good Settler's input must not depend on cards its seat can't see (runs on the Actions runner with pytest).

In many positions of random games, hidden cards are swapped (an opponent's unplayed dev card with another type from the
deck, one resource card between two opponents). The seat's input must stay the same; with the native dev-deck numbers
it must change, or this test proves nothing.
"""
import numpy as np

from gs_server import Server


def row(g, name, seat, n=5):
    o = g.O[name] + n * seat
    return g._state[o:o + n]


def test_input_ignores_hidden_cards():
    srv, rng, swaps, leaks, res_swaps = Server(), np.random.default_rng(3), 0, 0, 0
    for seed in range(12):
        board = type(srv.g)(seed).board
        srv.new({"seed": seed, "res": board["hex_resource"], "num": board["hex_number"], "ports": board["port_type"], "start": 0, "seats": {}, "fair": True})
        g = srv.g
        for _ in range(4000):
            if g.done:
                break
            g.step(int(rng.choice(np.flatnonzero(g.legal_mask()))))
            if rng.random() > 0.05 or g.done:
                continue
            me, a, b = (int(x) for x in rng.permutation(4)[:3])
            keep = g._state.copy()
            srv.fair = True
            before = srv.observation(me)
            srv.fair = False
            native = srv.observation(me)
            did = False
            ra, rb = row(g, "player_resources", a), row(g, "player_resources", b)
            ia, ib = np.flatnonzero(ra), np.flatnonzero(rb)
            if len(ia) and len(ib) and ia[0] != ib[-1]:
                x, y = ia[0], ib[-1]
                ra[x] -= 1; ra[y] += 1; rb[y] -= 1; rb[x] += 1
                res_swaps += 1
            held, deck = row(g, "player_dev", a), g._state[g.O["dev_deck"]:g.O["dev_deck"] + 5]
            for x in np.flatnonzero(held):
                other = [t for t in np.flatnonzero(deck) if t != x]
                if other:
                    y = other[0]
                    held[x] -= 1; held[y] += 1; deck[x] += 1; deck[y] -= 1
                    at = g.O["player_vp"] + a
                    g._state[at] = int(g._state[at]) + int(y == 1) - int(x == 1)
                    did = True
                    break
            srv.fair = True
            assert np.array_equal(before, srv.observation(me))
            if did:
                swaps += 1
                srv.fair = False
                leaks += not np.array_equal(native, srv.observation(me))
            g._state[:] = keep
    assert swaps > 50 and res_swaps > 50
    assert leaks == swaps  # the native input does give the swapped card away
    print("swaps", swaps, res_swaps)
