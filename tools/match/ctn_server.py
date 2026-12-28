"""Catanatron side of tools/match (docs/outside-match-plan.md, "Second"). Runs on GitHub Actions only.

Drives the installed `catanatron` package through its public classes. One JSON command a line on stdin, one JSON line back.
No game rules live here: node owns the referee, compares the plain state this sends back and says what to patch.
Seats are 0-3, tiles are numbers in the order of `hello`, corners are their node numbers, resources 0-4 in RESOURCES order.
"""
import json
import os
import random
import sys
import time

from catanatron.game import Game
from catanatron.models.actions import generate_playable_actions
from catanatron.models.enums import CITY, RESOURCES, SETTLEMENT, Action, ActionPrompt, ActionRecord, ActionType
from catanatron.models.map import BASE_MAP_TEMPLATE, CatanMap
from catanatron.models.player import Color, RandomPlayer
from catanatron.models.tiles import LandTile
from catanatron.players.minimax import AlphaBetaPlayer
from catanatron.players.value import ValueFunctionPlayer

COLORS = [Color.RED, Color.BLUE, Color.ORANGE, Color.WHITE]
CARDS = {"K": "KNIGHT", "V": "VICTORY_POINT", "R": "ROAD_BUILDING", "P": "YEAR_OF_PLENTY", "M": "MONOPOLY"}
KINDS = list(CARDS.values())
AT = ActionType
SIMPLE = {"roll": AT.ROLL, "end": AT.END_TURN, "buy": AT.BUY_DEVELOPMENT_CARD, "knight": AT.PLAY_KNIGHT_CARD, "roads": AT.PLAY_ROAD_BUILDING}
NAMES = {v: k for k, v in SIMPLE.items()}
HEXES = [c for c, t in CatanMap.from_template(BASE_MAP_TEMPLATE).tiles.items() if isinstance(t, LandTile)]


def make_player(kind, color):
    if kind == "ab2":
        return AlphaBetaPlayer(color, AlphaBetaPlayer.Params(depth=2))
    if kind == "ab3p":
        return AlphaBetaPlayer(color, AlphaBetaPlayer.Params(depth=3, prunning=True))
    if kind == "f":
        return ValueFunctionPlayer(color)
    if kind == "random":
        return RandomPlayer(color)
    raise ValueError("unknown player " + kind)


def seat_view(game, seat, hands, rng, stats=None):
    """A copy of the game with only what `seat` may know: `hands` = its count of the other hands, dev cards and deck mixed anew."""
    g = game.copy()
    s, ps = g.state, g.state.player_state
    others = [q for q in range(4) if q != seat]
    for q in others:
        for r, name in enumerate(RESOURCES):
            ps[f"P{q}_{name}_IN_HAND"] = hands[q][r]
    held = {q: sum(ps[f"P{q}_{k}_IN_HAND"] for k in KINDS) for q in others}
    pool = list(s.development_listdeck)
    for q in others:
        for k in KINDS:
            pool += [k] * ps[f"P{q}_{k}_IN_HAND"]
    pool.sort()
    for _ in range(2000):  # nobody else can hold 10 points unseen: they would have won on their own turn
        rng.shuffle(pool)
        at, deal = 0, {}
        for q in others:
            deal[q] = pool[at:at + held[q]]
            at += held[q]
        if all(ps[f"P{q}_VICTORY_POINTS"] >= g.vps_to_win or ps[f"P{q}_VICTORY_POINTS"] + deal[q].count("VICTORY_POINT") < g.vps_to_win for q in others):
            break
    else:
        if stats is not None:
            stats["hardDeal"] = 1
    for q in others:
        for k in KINDS:
            n = deal[q].count(k)
            ps[f"P{q}_{k}_IN_HAND"] = n
            if k != "VICTORY_POINT":
                ps[f"P{q}_{k}_OWNED_AT_START"] = n > 0
        ps[f"P{q}_ACTUAL_VICTORY_POINTS"] = ps[f"P{q}_VICTORY_POINTS"] + deal[q].count("VICTORY_POINT")
    s.development_listdeck = pool[at:]
    return g


class Server:
    def __init__(self):
        self.g = None
        self.seats = {}
        self.fair = True
        self.rng = random.Random(1)

    # ---- moves as short lists: [kind, ...numbers]
    def encode(self, a):
        t, v = a.action_type, a.value
        if t in NAMES:
            return [NAMES[t]]
        if t == AT.BUILD_SETTLEMENT:
            return ["settle", v]
        if t == AT.BUILD_CITY:
            return ["city", v]
        if t == AT.BUILD_ROAD:
            return ["road", min(v), max(v)]
        if t == AT.MOVE_ROBBER:
            return ["robber", HEXES.index(v[0]), -1 if v[1] is None else COLORS.index(v[1])]
        if t == AT.DISCARD_RESOURCE:
            return ["discard", RESOURCES.index(v)]
        if t == AT.PLAY_MONOPOLY:
            return ["mono", RESOURCES.index(v)]
        if t == AT.PLAY_YEAR_OF_PLENTY:
            return ["yop"] + sorted(RESOURCES.index(r) for r in v)
        if t == AT.MARITIME_TRADE:
            return ["bank", RESOURCES.index(v[0]), sum(x is not None for x in v[:4]), RESOURCES.index(v[4])]
        raise ValueError("move " + str(a))

    def find(self, move):
        for a in self.g.playable_actions:
            if self.encode(a) == move:
                return a
        raise RuntimeError(f"not playable in the mirror: {move}")

    def reply(self, **kw):
        s, ps = self.g.state, self.g.state.player_state
        b = s.board
        rows = lambda f: [f(p) for p in range(4)]
        seat = lambda c: -1 if c is None else COLORS.index(c)
        owner = lambda flag: next((p for p in range(4) if ps[f"P{p}_{flag}"]), -1)
        kw["s"] = {
            "node": sorted([n, seat(c), 2 if kind == CITY else 1] for n, (c, kind) in b.buildings.items()),
            "road": sorted([e[0], e[1], seat(c)] for e, c in b.roads.items() if e[0] < e[1]),
            "robber": HEXES.index(b.robber_coordinate),
            "res": rows(lambda p: [ps[f"P{p}_{r}_IN_HAND"] for r in RESOURCES]),
            "dev": rows(lambda p: [ps[f"P{p}_{k}_IN_HAND"] for k in KINDS]),
            "knights": rows(lambda p: ps[f"P{p}_PLAYED_KNIGHT"]),
            "left": rows(lambda p: [ps[f"P{p}_SETTLEMENTS_AVAILABLE"], ps[f"P{p}_CITIES_AVAILABLE"], ps[f"P{p}_ROADS_AVAILABLE"]]),
            "towns": rows(lambda p: [sorted(s.buildings_by_color[COLORS[p]][SETTLEMENT]), sorted(s.buildings_by_color[COLORS[p]][CITY])]),
            "vp": rows(lambda p: ps[f"P{p}_ACTUAL_VICTORY_POINTS"]),
            "pub": rows(lambda p: ps[f"P{p}_VICTORY_POINTS"]),
            "len": rows(lambda p: ps[f"P{p}_LONGEST_ROAD_LENGTH"]),
            "ports": rows(lambda p: sorted(-1 if r is None else RESOURCES.index(r) for r in b.get_player_port_resources(COLORS[p]))),
            "longest": owner("HAS_ROAD"), "boardRoad": [seat(b.road_color), b.road_length], "army": owner("HAS_ARMY"),
            "bank": list(s.resource_freqdeck), "deck": [KINDS.index(c) for c in s.development_listdeck],
            "used": bool(ps[f"P{s.current_turn_index}_HAS_PLAYED_DEVELOPMENT_CARD_IN_TURN"]), "rolled": bool(ps[f"P{s.current_turn_index}_HAS_ROLLED"]),
            "cur": s.current_player_index, "turn": s.current_turn_index, "turns": s.num_turns, "prompt": s.current_prompt.value, "setup": s.is_initial_build_phase,
            "owed": list(s.discard_counts), "building": s.is_road_building, "free": s.free_roads_available,
            "legal": [self.encode(a) for a in self.g.playable_actions],
        }
        return kw

    # ---- commands
    def hello(self, c):
        m = CatanMap.from_template(BASE_MAP_TEMPLATE)
        return {"hexes": [{"at": list(h), "nodes": {k.value: v for k, v in m.tiles[h].nodes.items()}} for h in HEXES], "python": sys.version.split()[0]}

    def new(self, c):
        tiles = CatanMap.from_template(BASE_MAP_TEMPLATE).tiles
        for h, r, n in zip(HEXES, c["res"], c["num"]):
            tiles[h].resource, tiles[h].number = (None, None) if r < 0 else (RESOURCES[r], n)
        m = CatanMap.from_tiles(tiles)
        m.port_nodes = {}
        for r, a, b in c["ports"]:
            m.port_nodes.setdefault(None if r < 0 else RESOURCES[r], set()).update((a, b))
        self.seats = {int(k): make_player(v, COLORS[int(k)]) for k, v in c["seats"].items()}
        players = [self.seats.get(p) or RandomPlayer(COLORS[p]) for p in range(4)]
        g = self.g = Game(players, seed=int(c["seed"]), catan_map=m)
        s = g.state  # their constructor draws the seating; nothing has been played yet, so just seat them 0-3
        s.players, s.colors, s.color_to_index = players, tuple(COLORS), {col: i for i, col in enumerate(COLORS)}
        s.development_listdeck = [CARDS[k] for k in c["deck"]]
        g.playable_actions = generate_playable_actions(s)
        self.fair = bool(c["fair"])
        self.rng = random.Random(int(c["seed"]))
        return self.reply()

    def act(self, c):
        g, seat = self.g, int(c["seat"])
        if g.state.current_player_index != seat:
            raise RuntimeError(f"seat {seat} asked, {g.state.current_player_index} to act")
        stats, deny = {}, c.get("deny", [])
        k = seat_view(g, seat, c["hands"], self.rng, stats) if self.fair else g.copy()
        k.playable_actions = [a for a in g.playable_actions if self.encode(a) not in deny]
        if not k.playable_actions:
            raise RuntimeError("no move left for " + str(seat))
        if any(k.state.player_state[f"P{q}_ACTUAL_VICTORY_POINTS"] >= k.vps_to_win for q in range(4) if q != seat):
            k.vps_to_win, stats["endOther"] = 99, 1
        t = time.perf_counter()
        a = self.seats[seat].decide(k, k.playable_actions)
        us = (time.perf_counter() - t) * 1e6
        if a not in k.playable_actions:
            raise RuntimeError(f"picked a barred move {a}")
        return {"a": self.encode(a), "us": round(us), "stats": stats}

    def step(self, c):
        for move, result in c["m"]:
            a = self.find(move)
            if a.action_type == AT.ROLL:
                result = tuple(result)
            elif a.action_type == AT.BUY_DEVELOPMENT_CARD:
                result = CARDS[result]
                if self.g.state.development_listdeck[-1] != result:
                    raise RuntimeError("deck order differs")
            elif a.action_type == AT.MOVE_ROBBER and result is not None:
                result = RESOURCES[result]
            self.g.execute(a, action_record=ActionRecord(action=a, result=result))
        return self.reply()

    def trade(self, c):
        """A whole offer between the other seats, played with their own trade moves."""
        g, s = self.g, self.g.state
        g.execute(Action(COLORS[c["from"]], AT.OFFER_TRADE, tuple(c["give"] + c["get"])))
        while s.current_prompt == ActionPrompt.DECIDE_TRADE:
            q = s.current_player_index
            g.execute(Action(COLORS[q], AT.ACCEPT_TRADE if c["yes"][q] else AT.REJECT_TRADE, s.current_trade))
        if s.current_prompt == ActionPrompt.DECIDE_ACCEPTEES:
            me = COLORS[c["from"]]
            g.execute(Action(me, AT.CANCEL_TRADE, None) if c["with"] < 0 else Action(me, AT.CONFIRM_TRADE, (*s.current_trade[:10], COLORS[c["with"]])))
        return self.reply()

    def patch(self, c):
        s, ps = self.g.state, self.g.state.player_state
        for k, v in c.get("ps", {}).items():
            if k not in ps:
                raise RuntimeError("no field " + k)
            ps[k] = v
        if "hands" in c:
            for p in range(4):
                for r, name in enumerate(RESOURCES):
                    ps[f"P{p}_{name}_IN_HAND"] = c["hands"][p][r]
        if "bank" in c:
            s.resource_freqdeck = list(c["bank"])
        if "roadLen" in c:
            for p, n in enumerate(c["roadLen"]):
                s.board.road_lengths[COLORS[p]] = ps[f"P{p}_LONGEST_ROAD_LENGTH"] = n
        if "title" in c:
            p, n = c["title"]
            s.board.road_color, s.board.road_length = (None if p < 0 else COLORS[p]), n
            for q in range(4):
                ps[f"P{q}_HAS_ROAD"], ps[f"P{q}_VICTORY_POINTS"], ps[f"P{q}_ACTUAL_VICTORY_POINTS"] = q == p, c["pub"][q], c["vp"][q]
        if "free" in c:
            s.free_roads_available, s.is_road_building = c["free"], c["free"] > 0
        if "robber" in c:  # the rest of these only serve the planted faults
            s.board.robber_coordinate = HEXES[c["robber"]]
        if "deck" in c:
            s.development_listdeck = [KINDS[i] for i in c["deck"]]
        if "recolor" in c:
            a, b, p = c["recolor"]
            s.board.roads[(a, b)] = s.board.roads[(b, a)] = COLORS[p]
        self.g.playable_actions = generate_playable_actions(s)
        if c.get("drop"):
            self.g.playable_actions.pop()
        return self.reply()


def main():
    out = os.fdopen(os.dup(1), "w", buffering=1)
    os.dup2(2, 1)  # anything a library prints goes to stderr, never into the protocol
    srv = Server()
    for line in sys.stdin:
        c = json.loads(line)
        try:
            if c["c"] not in ("hello", "new", "act", "step", "trade", "patch"):
                raise ValueError("unknown command")
            r = getattr(srv, c["c"])(c)
        except Exception as e:  # node counts the game as an error and starts the next one
            r = {"err": f"{type(e).__name__}: {e}"[:600]}
        out.write(json.dumps(r) + "\n")


if __name__ == "__main__":
    main()
