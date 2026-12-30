"""First look at Longroad's program on a runner: its places, real questions, how it treats bad ones. Prints, plays no match."""
import collections, glob, json, os, random, subprocess, sys

BIN = os.environ["LONGROAD"]


def bot(lines, agent="apex"):
    p = subprocess.run([BIN, "bot", agent], input="".join(json.dumps(q) + "\n" for q in lines), capture_output=True, text=True, timeout=600)
    return p.stdout.splitlines(), p.stderr.strip()[:400], p.returncode


rows = [json.loads(line) for f in sorted(glob.glob(sys.argv[1] + "/q-*.jsonl")) for line in open(f)]
print("questions", len(rows), collections.Counter(r["q"]["position"]["phase"] for r in rows))
print("kinds of answer", collections.Counter(r["a"].split()[0] for r in rows))
print("only one legal move", sum(len(r["q"]["legal"]) == 1 for r in rows))
print("harbours", json.dumps(rows[0]["q"]["board"]["harbours"]))
print("setup", json.dumps(rows[0]["q"]["setup"]), "game", rows[0]["q"]["game"])
seen = set()
for r in rows:
    p = r["q"]["position"]
    if p["phase"] not in seen:
        seen.add(p["phase"])
        print("\nSAMPLE", p["phase"], "->", r["a"], "\n", json.dumps(p), "\n legal", r["q"]["legal"][:40])
print("\nplenty", {m for r in rows for m in r["q"]["legal"] if m.startswith("plenty")})
print("offers", collections.Counter(r["a"] for r in rows if r["a"].startswith("offer")).most_common(25))
print("offers_left when offering", collections.Counter(r["q"]["position"]["offers_left"] for r in rows if r["a"].startswith("offer")))
print("offers_left by phase", collections.Counter((r["q"]["position"]["phase"], r["q"]["position"]["offers_left"]) for r in rows))

# the same questions in another order, asked in a fresh program: does it remember anything?
some = rows[:400]
order = list(range(len(some)))
random.Random(1).shuffle(order)
got, err, code = bot([some[i]["q"] for i in order])
print("\nshuffled and fresh:", sum(a == some[i]["a"] for a, i in zip(got, order)), "of", len(some), "the same;", err, code)


def variant(name, change):
    qs = []
    for r in some:
        q = json.loads(json.dumps(r["q"]))
        change(q)
        qs.append(q)
    got, err, code = bot(qs)
    print(f"{name}: {len(got)} answers, {sum(a == r['a'] for a, r in zip(got, some))} the same; {err} {code}", [a for a in got if a.startswith(("{", "error"))][:2])


OPTIONAL = ["last_roll", "winner", "over", "free_roads", "unseen", "odds", "dice"]
variant("without " + ", ".join(OPTIONAL), lambda q: [q["position"].pop(k) for k in OPTIONAL])
variant("without points, road_length, rates", lambda q: [p.pop(k) for p in q["position"]["players"] for k in ("points", "road_length", "rates", "playable")])
variant("without legal", lambda q: q.pop("legal"))
variant("another game name", lambda q: q.update(game="x"))
variant("without expected", lambda q: [p.pop("expected") for p in q["position"]["players"]])
variant("without offers_left", lambda q: q["position"].pop("offers_left"))
variant("offers_left 0", lambda q: q["position"].update(offers_left=0))
variant("no player trades", lambda q: (q["position"].update(offers_left=0), q["setup"]["rules"].update(max_proposals=0)))
variant("harbours moved", lambda q: [h.update(vertices=v) for h, v in zip(q["board"]["harbours"], ([24, 25], [27, 28], [30, 31], [33, 34], [36, 37], [39, 41], [44, 43], [45, 46], [49, 50]))])
for name, change in {"bank wrong": lambda q: q["position"]["bank"].__setitem__(0, 1), "not JSON": None}.items():
    q = json.loads(json.dumps(some[20]["q"]))
    if change:
        change(q)
    p = subprocess.run([BIN, "bot", "apex"], input=(json.dumps(q) if change else "{oops") + "\n" + json.dumps(some[20]["q"]) + "\n", capture_output=True, text=True, timeout=60)
    print("BAD", name, "| out:", p.stdout[:500], "| err:", p.stderr[:500], "| code", p.returncode)

import longroad

q = some[60]["q"]
twin = longroad.Game.from_question(q)
print("\ntwin seat", twin.seat, "legal same", twin.legal == q["legal"])
seen = twin.position(q["position"]["me"])
print("twin differs in", [k for k in seen if seen[k] != q["position"].get(k)])
for f in (longroad.Game.play, longroad.Game.position, longroad.Game.from_question, longroad.Game.outcomes, longroad.Agent.answer):
    print(f.__name__, "|", f.__doc__)
g = longroad.Game("classic", seed=5)
print([n for n in dir(g) if not n.startswith("_")])
