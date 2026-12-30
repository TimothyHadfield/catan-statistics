"""Runner only. Plays the games written down by tools/apex/games.js (--rec) again in Longroad's own engine, move by move with the same
dice, cards and thefts, and compares at every question of an agent of Longroad what the bridge asked with what Longroad itself would
have shown that seat. Then asks the program both rows of questions and compares the answers.   python tools/apex/twin.py out [agent]"""
import collections, glob, json, os, subprocess, sys

import longroad

BIN, AGENT = os.environ["LONGROAD"], sys.argv[2] if len(sys.argv) > 2 else "apex"


def bot(questions):
    p = subprocess.run([BIN, "bot", AGENT], input="".join(json.dumps(q) + "\n" for q in questions), capture_output=True, text=True, timeout=1800)
    if p.returncode:
        print("bot stopped:", p.stderr[:300])
    return p.stdout.splitlines()


different, worst, stops, ends = collections.Counter(), {}, collections.Counter(), collections.Counter()
questions = same_answers = twin_answers = whole = hidden = forced = 0
off, off_hidden, offers = 0.0, 0.0, collections.Counter()
changed = collections.Counter()
parted = []
for name in sorted(glob.glob(sys.argv[1] + "/rec/*.jsonl")):
    twin, rows, moves, last, since = None, {}, 0, {}, {}
    for line in open(name):
        x = json.loads(line)
        # its engine also puts the forced steps of a trade (a "no" of who can't pay, taking back an offer nobody wants), ours leaves them out
        while twin and "start" not in x and not twin.over and twin.legal in (["reject"], ["cancel"]) and ("m" not in x or twin.seat != x["p"] or [x["m"]] != twin.legal):
            twin.play(twin.legal[0])
            forced += 1
        if "start" in x:
            twin = longroad.Game.from_question(x["start"], 1)
        elif "ask" in x:
            me, q = x["ask"], x["q"]
            seen = twin.position(me)
            questions += 1
            for key in set(seen) | set(q["position"]):
                a, b = q["position"].get(key), seen.get(key)
                if key == "players":
                    for i, (s, t) in enumerate(zip(a, b)):
                        for k in set(s) | set(t):
                            if k == "expected":
                                d = sum(abs(u - v) for u, v in zip(s[k], t[k]))
                                off += d
                                if i != me and any(abs(v - round(v)) > 1e-4 for v in t[k]):
                                    hidden += 1
                                    off_hidden += d
                                if d > 0.02 and i != me:
                                    different["expected by more than 0.02"] += 1
                                    if "expected" not in worst or d > worst["expected"][0]:
                                        worst["expected"] = (d, name, seen["turn"], s[k], t[k])
                            elif s.get(k) != t.get(k):
                                different["players." + k] += 1
                                worst.setdefault("players." + k, (name, seen["turn"], seen["phase"], i == me, s.get(k), t.get(k)))
                elif key == "odds":
                    if any(abs(u - v) > 1e-5 for u, v in zip(a, b)):
                        different[key] += 1
                elif a != b:
                    different[key] += 1
                    worst.setdefault(key, (name, seen["turn"], seen["phase"], a, b))
            if set(q["legal"]) != set(twin.legal):
                different["legal"] += 1
                worst.setdefault("legal", (name, seen["turn"], seen["phase"], sorted(set(q["legal"]) ^ set(twin.legal))))
            # where the counts of the others' cards first part: the count before, the moves since, both counts now
            now = [[[round(v, 4) for v in s["expected"]] for s in pos["players"]] for pos in (seen, q["position"])]
            gap = max(abs(u - v) for s, t in zip(*now) for u, v in zip(s, t))
            if gap > 0.02 and last.get(me, (9, None))[0] < 0.002 and len(parted) < 40:
                parted.append({"game": os.path.basename(name), "me": me, "before": last[me][1], "moves": since[me], "theirs": now[0], "ours": now[1], "cards": [s["cards"] for s in seen["players"]], "bank": seen["bank"]})
            last[me], since[me] = (gap, now[0]), []
            rows.setdefault(me, []).append((q, q | {"position": seen, "legal": twin.legal}, x["a"]))
        elif "m" in x:
            for l in since.values():
                l.append((x["p"], x["m"], x.get("c")))
            if twin.seat != x["p"]:
                stops[f"another seat to move: {x['m'].split()[0]} in {twin.position()['phase']}"] += 1
                worst.setdefault("seat", (name, x, twin.seat, twin.position()["phase"], twin.legal[:6]))
                break
            try:
                twin.play(x["m"], x.get("c"))
                moves += 1
                if x["m"].startswith("offer"):
                    offers["legal there too"] += 1
            except ValueError as e:
                kind = x["m"].split()[0]
                stops[f"{kind}: {e}"] += 1
                if kind == "offer":
                    offers["not legal there"] += 1
                worst.setdefault("stop " + kind, (name, x["m"], x.get("c"), str(e), twin.position()["phase"]))
                break
        else:
            whole += 1
            ends["over with the same winner" if twin.over and twin.winner == x["end"] else f"over {twin.over}, winner {twin.winner} and ours {x['end']}"] += 1
    for me, row in rows.items():
        mine, theirs = bot([r[0] for r in row]), bot([r[1] for r in row])
        same_answers += sum(a == r[2] for a, r in zip(mine, row))
        twin_answers += sum(a == b for a, b in zip(mine, theirs))
        for a, b, r in zip(mine, theirs, row):
            if a != b:
                changed[r[0]["position"]["phase"]] += 1

games = len(glob.glob(sys.argv[1] + "/rec/*.jsonl"))
text = [
    f"**Our questions next to Longroad's own: {games} games, {whole} played to the end in both engines, {questions} questions**\n",
    f"- games: {dict(ends)}; stopped early: {dict(stops)}",
    f"- fields that differ (number of questions): {dict(different)}",
    f"- expected: off by {off / max(1, questions):.5f} cards a question over all four hands; {off_hidden / max(1, hidden):.4f} a hand where something is uncertain ({hidden} hands)",
    f"- offers: {dict(offers)}; {forced} forced steps of trades played in its engine only",
    f"- asked again in a fresh program: {same_answers} of {questions} answers the same as in the game; asked with Longroad's own question instead of ours: {twin_answers} of {questions} the same, different by phase {dict(changed)}",
]
print("\n".join(text))
for k, v in worst.items():
    print("EXAMPLE", k, json.dumps(v)[:900])
if os.environ.get("GITHUB_STEP_SUMMARY"):
    open(os.environ["GITHUB_STEP_SUMMARY"], "a").write("\n".join(text) + "\n")
json.dump({"text": text, "examples": worst, "parted": parted}, open(sys.argv[1] + "/twin.json", "w"))

# which offers does its table allow?
print("may_offer |", longroad.Game.may_offer.__doc__, "| question |", longroad.Game.question.__doc__)
g = longroad.Game("classic", seed=5)
rich = {"wood": 3, "brick": 1}
import random

rnd = random.Random(1)
tried = 0
while not g.over and tried < 3:
    p = g.position()
    hand = p["players"][p["me"]]["hand"] if p.get("me") is not None else p["players"][p["to_move"]]["hand"]
    if p["phase"] == "main" and hand[0] >= 2 and p["offers_left"] == 3:
        tried += 1
        most = max(x["cards"] for x in p["players"])
        for o in ("offer 1wood for 1wood", "offer 2wood for 1wood", "offer 1wood for 9ore", "offer 1wood for 1ore", "offer 2wood for 1ore", "offer 9wood for 1ore", "offer 1wood for 2ore+1brick"):
            t = g.copy()
            try:
                t.play(o)
                print(o, "| allowed, then", t.position()["phase"], "offers_left", t.position()["offers_left"])
            except ValueError as e:
                print(o, "| refused:", e)
        t = g.copy()
        for i in range(4):
            try:
                t.play("offer 1wood for 19ore")
                print("again", i, t.position()["phase"], t.position()["offers_left"])
            except ValueError as e:
                print("again", i, "refused:", e)
    g.play(rnd.choice(g.legal))
