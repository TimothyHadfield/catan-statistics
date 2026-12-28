"""For Catanatron's own tool: catanatron-play ... --accumulator tools/match/ctn_count.py  prints how often each seat colour does what, a game.

Used to see whether AlphaBeta buys as few dev cards in its own tool as it does in our bridge.
"""
from collections import Counter

from catanatron.cli.simulation_accumulator import SimulationAccumulator


class Count(SimulationAccumulator):
    def __init__(self, **_):
        self.games, self.did = 0, Counter()

    def after(self, game):
        self.games += 1
        for record in game.state.action_records:
            self.did[record.action.color.value, record.action.action_type.value] += 1

    def after_all(self):
        for (color, kind), n in sorted(self.did.items()):
            print(f"count {color} {kind} {n / self.games:.2f} a game")
