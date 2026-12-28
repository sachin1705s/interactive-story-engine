"""A source story in, a finished Inkfork story out. Claude writes; this file keeps the plan and the memory.

    python3 scripts/storyline/make.py <source.txt> <story-id> [plan]      # resumes from data/storyline/<story-id>; "plan" stops after the plan

plan    Claude (with the branching-adaptation skill) plans "one road that remembers": a few named VARIABLES, the stages,
        what each option sets, where each variable is shown again, and the endings as conditions on the variables.
        Code then plays every combination of choices. A plan that fails a test goes back to Claude with the failures.
build   Code only. A scene is (stage, the choice just made, the values of the variables still to be shown). Readings that
        agree on those share the scene, so the road becomes an Inkfork graph with no scene written twice.
write   One Claude call per scene, stage by stage. Each call gets the scene's MEMORY, worked out by code from every
        way in: what is certain, what differs between readers (not to be mentioned), and the details earlier scenes
        established on all of those ways.
emit    The Inkfork story file, into data/stories (the app's own working folder, not tracked by git).

The model is the local Claude command line (`claude -p`), with no tools, on whoever runs it. Set STORYLINE_MODEL to
name a model; unset, the command line's own default is used.
"""
import collections, datetime, hashlib, itertools, json, os, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor

MODEL = os.getenv("STORYLINE_MODEL")
INKFORK = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SKILL = open(os.path.join(INKFORK, ".claude", "skills", "branching-adaptation", "SKILL.md")).read()
EMPTY = tempfile.mkdtemp(prefix="storyline_")
MAX_SCENES = 64
JSON_ONLY = "\n\nYou answer with one JSON object and nothing else: no code fence, no words around it."


def ask(prompt, role):
    system = role + "\n\nYou work by this guide:\n\n" + SKILL + JSON_ONLY
    for _ in range(3):
        r = subprocess.run(["claude", "-p", *(["--model", MODEL] if MODEL else []), "--system-prompt", system, "--tools", "", "--setting-sources", "", "--output-format", "json"],
                           input=prompt, capture_output=True, text=True, cwd=EMPTY, timeout=1200)
        try:
            t = json.loads(r.stdout)["result"].strip()
            return json.loads(t[t.find("{"):t.rfind("}") + 1])
        except Exception:
            continue
    raise RuntimeError("no usable answer: " + (r.stdout or r.stderr)[-300:])


def hid(prefix, *parts):
    return prefix + hashlib.sha1(json.dumps(parts, sort_keys=True).encode()).hexdigest()[:10]


# ------------------------------------------------------------------ plan

PLAN = """Adapt the story below as "one road that remembers" (section 2 of the guide): every reader passes the same stages in the same order, and what they chose changes what is said and done inside each stage and which ending plays.

<source>
{source}
</source>

The plan is a small machine. Code will play every combination of choices through it, so be exact.

- "question": the one question under all the choices, about how the protagonist treats another person.
- "variables": 2 or 3. Each is a lasting fact with 2 values (3 at most), a starting value, and for every value one full sentence, with names, that is true while it holds. At least one variable must be settable at two different choices, so that one pick neither closes nor buys an ending. One variable may be "who or what was met", changing no outcome, if it is shown again at least twice.
- "stages": 5 to 7, following the source's own order of events. Each has what always happens there ("happens"), then one choice of 2 or 3 options. An option has a "label" (a command of at most 10 words starting with a verb, no protagonist name), "kind" ("canon" if the source's protagonist does this, else "diverge"), "does" (one past-tense sentence of what the protagonist does) and "sets" (variable: value, may be empty for at most one option per choice). The first choice comes in the opening stage. Options name different goals, not two ways to one goal. No option is marked right or wrong by the story.
- "shows", on every stage after the first and on every ending: the planned places where earlier choices come back. Each entry is {{"if": {{variable: value}}, "then": "what is said or done here because of it"}}. Give entries for each value that matters. The variable set by the first choice must be shown in stage 2 or 3.
- "rule": one sentence a reader could say afterwards that explains which ending they got.
- "endings": 3 to 5, in order; the first whose "when" (variable: value, all must hold) matches is played, and the last has an empty "when". Each is complete and earned, none is a punishment, and they answer the same question differently. The last choice must not decide the ending alone.
- "voice": person and tense for the telling, from the source.

Cost: a scene is written once for every combination of the variables that are still to be shown at or after it. A variable that is set early and shown only at the end doubles every stage between. Keep the whole under {max} scenes: show a variable soon after it is set where you can, and keep the endings' "shows" to what matters.

Answer:
{{"title": "", "logline": "one sentence", "style": "manga|anime|storybook|etching|painted", "voice": "",
 "bible": {{"setting": "", "tone": "", "period": "at most 12 words: era, dress, objects; no names", "players": [{{"name": "", "role": "", "visual": "drawable without the name: age, build, hair, clothing of the period", "summary": "what they want"}}]}},
 "question": "",
 "variables": [{{"id": "snake_case", "start": "value", "values": [{{"v": "value", "text": "sentence"}}]}}],
 "stages": [{{"title": "3 or 4 words", "beat": "what the source does at this point, one or two sentences", "happens": "", "shows": [{{"if": {{}}, "then": ""}}],
   "choice": {{"ask": "the dilemma in a few words", "options": [{{"label": "", "kind": "canon", "does": "", "sets": {{}}}}]}}}}],
 "rule": "",
 "endings": [{{"id": "snake_case", "title": "3 or 4 words", "when": {{}}, "happens": "two or three sentences", "shows": [{{"if": {{}}, "then": ""}}]}}]}}"""


class Road:
    """The plan as a machine: states, scenes and the memory of each scene."""

    def __init__(self, plan):
        self.p = plan
        self.vars = {v["id"]: v for v in plan["variables"]}
        self.stages = plan["stages"]
        self.S = len(self.stages)
        self.start = {k: v["start"] for k, v in self.vars.items()}

    def state(self, route):
        s = dict(self.start)
        for i, o in enumerate(route):
            s.update(self.stages[i]["choice"]["options"][o].get("sets") or {})
        return s

    def routes(self, n):
        return list(itertools.product(*[range(len(st["choice"]["options"])) for st in self.stages[:n]]))

    def ending(self, state):
        for i, e in enumerate(self.p["endings"]):
            if all(state.get(k) == v for k, v in (e.get("when") or {}).items()):
                return i
        return None

    @staticmethod
    def read_by(thing):
        return {k for sh in thing.get("shows") or [] for k in (sh.get("if") or {})}

    def build(self):
        """Scenes and the lines between them. Returns nodes keyed by id, in stage order."""
        ends_read = set().union(*[self.read_by(e) for e in self.p["endings"]])
        later = [set().union(*[self.read_by(st) for st in self.stages[s:]]) | ends_read for s in range(self.S)]
        self.alive = []
        for s in range(self.S):
            states = [self.state(r) for r in self.routes(s)]
            varying = {k for k in self.vars if len({st[k] for st in states}) > 1}
            self.alive.append(sorted(varying & later[s]))
        full = [self.state(r) for r in self.routes(self.S)]
        self.end_varying = {k for k in self.vars if len({st[k] for st in full}) > 1}

        def key(route):
            s, st = len(route), self.state(route)
            last = route[-1] if route else None
            if s < self.S:
                return ("stage", s, last, tuple((k, st[k]) for k in self.alive[s]))
            e = self.ending(st)
            keep = sorted(self.end_varying & self.read_by(self.p["endings"][e]))
            return ("end", e, last, tuple((k, st[k]) for k in keep))

        nodes = collections.OrderedDict()
        for s in range(self.S + 1):
            for r in self.routes(s):
                k = key(r)
                n = nodes.setdefault(k, {"id": hid("n-", self.p["title"], k), "key": k, "stage": s, "routes": [], "kids": {}, "parents": []})
                n["routes"].append(r)
                if s:
                    par = nodes[key(r[:-1])]
                    par["kids"][r[-1]] = n["id"]
                    if par["id"] not in n["parents"]:
                        n["parents"].append(par["id"])
        return collections.OrderedDict((n["id"], n) for n in nodes.values())

    def problems(self):
        out = []
        P = self.p
        if not 5 <= self.S <= 7: out.append(f"{self.S} stages; 5 to 7 are wanted")
        if not 2 <= len(self.vars) <= 3: out.append(f"{len(self.vars)} variables; 2 or 3 are wanted")
        for k, v in self.vars.items():
            vals = [x["v"] for x in v["values"]]
            if v["start"] not in vals: out.append(f"variable {k}: start value '{v['start']}' is not one of its values")
        def bad(cond, where):
            for k, v in (cond or {}).items():
                if k not in self.vars: out.append(f"{where}: unknown variable '{k}'")
                elif v not in [x["v"] for x in self.vars[k]["values"]]: out.append(f"{where}: '{v}' is not a value of {k}")
        setters = collections.defaultdict(set)
        for i, st in enumerate(self.stages):
            opts = st["choice"]["options"]
            if not 2 <= len(opts) <= 3: out.append(f"stage {i+1}: {len(opts)} options")
            if sum(1 for o in opts if not o.get("sets")) > 1: out.append(f"stage {i+1}: more than one option sets nothing")
            for o in opts:
                bad(o.get("sets"), f"stage {i+1} option '{o['label']}'")
                for k, v in (o.get("sets") or {}).items():
                    if k in self.vars and v != self.vars[k]["start"]: setters[k].add(i)
            for sh in st.get("shows") or []: bad(sh.get("if"), f"stage {i+1} shows")
        for e in P["endings"]:
            bad(e.get("when"), f"ending {e['id']}")
            for sh in e.get("shows") or []: bad(sh.get("if"), f"ending {e['id']} shows")
        if out: return out
        if P["endings"][-1].get("when"): out.append("the last ending must have an empty 'when'")
        if not any(len(s) > 1 for s in setters.values()): out.append("no variable can be set at two different choices")
        for k in self.vars:
            if not setters[k]: out.append(f"variable {k} is never changed from its start value"); continue
            first = min(setters[k])
            shown = [i for i, st in enumerate(self.stages) if k in self.read_by(st) and i > first]
            used = any(k in (e.get("when") or {}) or k in self.read_by(e) for e in P["endings"])
            if not shown and not used: out.append(f"variable {k} is set at stage {first+1} and never shown or used after it")
            if not shown and first < self.S - 1: out.append(f"variable {k} is not shown in any stage after stage {first+1}; the reader must see it come back before the ending")
        first_vars = {k for o in self.stages[0]["choice"]["options"] for k in (o.get("sets") or {})}
        if not any(first_vars & self.read_by(st) for st in self.stages[1:3]): out.append("what the first choice set is not shown in stage 2 or 3")
        full = self.routes(self.S)
        ends = [self.ending(self.state(r)) for r in full]
        share = collections.Counter(ends)
        for i, e in enumerate(P["endings"]):
            pct = 100 * share.get(i, 0) / len(full)
            if pct == 0: out.append(f"ending {e['id']} can never be reached")
            elif pct < 8: out.append(f"ending {e['id']} is reached by only {pct:.0f}% of the combinations of choices")
            elif pct > 55: out.append(f"ending {e['id']} is reached by {pct:.0f}% of the combinations; spread the endings more evenly")
        by_last = collections.defaultdict(set)
        for r, e in zip(full, ends): by_last[r[-1]].add(e)
        if all(len(v) == 1 for v in by_last.values()): out.append("the last choice alone decides the ending")
        for i in range(self.S - 1):
            n = len(self.stages[i]["choice"]["options"])
            matters = any(self.ending(self.state(r[:i] + (o,) + r[i+1:])) != e for r, e in zip(full, ends) for o in range(n))
            if not matters: out.append(f"the choice at stage {i+1} never changes which ending plays; let it move a variable an ending reads (one choice of this kind is allowed if its variable is shown at least twice)")
        # one choice may leave the endings alone if it is paid back in people
        soft = [x for x in out if "never changes which ending" in x]
        if len(soft) == 1:
            i = int(re.search(r"stage (\d+)", soft[0]).group(1)) - 1
            ks = {k for o in self.stages[i]["choice"]["options"] for k in (o.get("sets") or {})}
            times = sum(1 for st in self.stages[i+1:] if ks & self.read_by(st)) + (1 if any(ks & self.read_by(e) for e in P["endings"]) else 0)
            if times >= 2: out.remove(soft[0])
        count = len(self.build())
        if count > MAX_SCENES:
            per = [f"stage {s+1}: {', '.join(self.alive[s]) or 'none'}" for s in range(self.S)]
            out.append(f"the plan needs {count} scenes; the limit is {MAX_SCENES}. Variables still carried at each stage: " + "; ".join(per) + ". Show a variable sooner and drop it from later 'shows', or trim the endings' 'shows'.")
        return out


def plan(source, work):
    path = os.path.join(work, "plan.json")
    if os.path.exists(path): return json.load(open(path))
    role = "You plan branching stories for the Inkfork engine."
    prompt = PLAN.format(source=source, max=MAX_SCENES)
    draft, log = None, []
    for attempt in range(4):
        draft = ask(prompt if draft is None else prompt + "\n\nYour last plan:\n" + json.dumps(draft, ensure_ascii=False) +
                    "\n\nCode played every combination of its choices and found:\n- " + "\n- ".join(found) + "\n\nGive the whole plan again with these fixed.", role)
        try: found = Road(draft).problems()
        except Exception as e: found = [f"the plan could not be read: {e!r}"]
        log.append({"attempt": attempt + 1, "problems": found})
        print(f"plan, attempt {attempt+1}: {len(found)} problem(s)", *found, sep="\n  ", flush=True)
        json.dump(draft, open(os.path.join(work, f"plan_attempt{attempt+1}.json"), "w"), indent=1, ensure_ascii=False)
        if not found: break
    json.dump(log, open(os.path.join(work, "plan_log.json"), "w"), indent=1)
    if found: raise SystemExit("the plan still fails its tests; see plan_log.json")
    json.dump(draft, open(path, "w"), indent=1, ensure_ascii=False)
    return draft


# ------------------------------------------------------------------ memory and writing

def memory(road, nodes, n, written):
    """What the writer of scene n may rely on, from every way a reader can arrive."""
    P, s = road.p, n["stage"]
    st = road.state(n["routes"][0])
    certain_vars = [k for k in road.vars if len({road.state(r)[k] for r in n["routes"]}) == 1]
    text = lambda k, v: next(x["text"] for x in road.vars[k]["values"] if x["v"] == v)
    certain = [text(k, st[k]) for k in certain_vars]
    acts, open_ = [], []
    for j in range(s):
        taken = sorted({r[j] for r in n["routes"]})
        opts = road.stages[j]["choice"]["options"]
        if len(taken) == 1: acts.append(f"At \"{road.stages[j]['title']}\": {opts[taken[0]]['does']}")
        else: open_.append(f"At \"{road.stages[j]['title']}\" some readers chose \"" + "\", others \"".join(opts[t]["label"] for t in taken) + "\".")
    for k in road.vars:
        if k not in certain_vars:
            open_.append("Either of these may be the case: " + " / ".join(x["text"] for x in road.vars[k]["values"] if x["v"] in {road.state(r)[k] for r in n["routes"]}))
    known = None
    for pid in n["parents"]:
        got = set(written[pid]["known"]) | set(written[pid]["establishes"])
        known = got if known is None else known & got
    thing = road.stages[s] if s < road.S else P["endings"][n["key"][1]]
    shows = [sh["then"] for sh in thing.get("shows") or [] if all(st.get(k) == v and k in certain_vars for k, v in (sh.get("if") or {}).items())]
    return {"certain": certain, "acts": acts, "open": open_, "known": sorted(known or []), "shows": shows, "state": {k: st[k] for k in certain_vars}}


WRITE = """Write one scene of "{title}", an adaptation of the story below told as captioned frames: one wide picture a frame, with a short caption over it.

<source>
{source}
</source>

Telling: {voice}. Keep the source's own diction and its small concrete things; do not modernise.
Setting: {setting} Tone: {tone}
People:
{players}
The question under every choice: {question}

This scene is stage {n} of {total}: "{stage_title}".
What happens here on every reading: {happens}
{just}
MEMORY (worked out from every way a reader can reach this scene)
Certain here:
{certain}
Details earlier scenes established on every way here (use them where natural; you need not use all):
{known}
Not the same for every reader who arrives here. Do not state, assume or hint at any of it:
{open}
{shows}
{parent}
{task}

Frames:
- {frames} frames. A caption is 20 to 38 words, one or two sentences, one paragraph. Each frame carries one step: one action, one exchange, one thing seen. A spoken line now and then, in quotation marks.
- No frame repeats what an earlier scene already told; begin where the last one stopped.
- Each frame's "image_prompt" is one sentence describing one moment: who is visible by appearance and dress (never by name), what they are doing, where, the time of day, the framing. Vary the framing between frames. No text in the picture.

Answer:
{{"title": "3 or 4 words naming what happens", "pages": [{{"text": "", "image_prompt": ""}}], "summary": "one sentence of what happened in this scene",
 "establishes": ["at most 3 lasting details this scene introduced that a later scene could return to: an object and where it now is, a promise, a phrase someone used. Full sentences with names. Only what stays true."]}}"""


def write_scene(road, nodes, n, written, source, work):
    path = os.path.join(work, "scenes", n["id"] + ".json")
    if os.path.exists(path): return json.load(open(path))
    P, s = road.p, n["stage"]
    m = memory(road, nodes, n, written)
    last = n["key"][2]
    bullets = lambda xs: "\n".join("- " + x for x in xs) or "- (nothing)"
    just = ""
    if s:
        o = road.stages[s - 1]["choice"]["options"][last]
        just = f"The reader has just chosen \"{o['label']}\": {o['does']} Open the first frame with that being done, and within two frames show what came of it.\n"
    parent = ""
    if n["parents"]:
        tails = [written[p]["pages"][-1]["text"] for p in n["parents"][:4]]
        parent = "The scene before this one ended (one version per way in):\n" + "\n".join("- " + t for t in tails) + "\n"
    if s < road.S:
        st = road.stages[s]
        ch = st["choice"]
        task = (f"The scene ends at this decision: {ch['ask']}\nThe options the reader will be given (do not write them into the text, and do not show any of them being done):\n" +
                "\n".join(f"- {o['label']}" for o in ch["options"]) +
                "\nBy the last frame the reader must have seen enough to guess what each option would mean, and the last frame stops at the moment before the decision, under 30 words.")
        title, happens, frames = st["title"], st["happens"], "5 or 6" if s == 0 else "4 or 5"
        if s == 0: task += "\nThis is the opening. Use the first frames to bring the reader into the place and the people before anything is asked."
    else:
        e = P["endings"][n["key"][1]]
        task = "This scene ends the story. Nothing is asked. Close on a thing seen or done, not on a lesson, and do not sum up."
        title, happens, frames = e["title"], e["happens"], "4 or 5"
    shows = ("Because of what this reader chose, this scene must also show, in its own words:\n" + bullets(m["shows"]) + "\n") if m["shows"] else ""
    prompt = WRITE.format(title=P["title"], source=source, voice=P["voice"], setting=P["bible"]["setting"], tone=P["bible"]["tone"],
                          players="\n".join(f"- {p['name']} ({p['role']}). Looks: {p['visual']}. Wants: {p['summary']}" for p in P["bible"]["players"]),
                          question=P["question"], n=min(s + 1, road.S), total=road.S, stage_title=title, happens=happens, just=just,
                          certain=bullets(m["acts"] + m["certain"]), known=bullets(m["known"]), open=bullets(m["open"]), shows=shows, parent=parent, task=task, frames=frames)
    d = ask(prompt, "You write scenes for the Inkfork engine.")
    pages = [{"text": p["text"].strip(), "imagePrompt": p["image_prompt"].strip()} for p in d["pages"] if p.get("text", "").strip()]
    out = {"id": n["id"], "title": d["title"].strip(), "pages": pages, "summary": d["summary"].strip(),
           "establishes": [x.strip() for x in d.get("establishes") or []][:3], "known": m["known"], "memory": m}
    json.dump(out, open(path, "w"), indent=1, ensure_ascii=False)
    return out


def write(road, nodes, source, work):
    os.makedirs(os.path.join(work, "scenes"), exist_ok=True)
    written = {}
    for s in range(road.S + 1):
        batch = [n for n in nodes.values() if n["stage"] == s]
        with ThreadPoolExecutor(8) as ex:
            for n, w in zip(batch, ex.map(lambda n: write_scene(road, nodes, n, written, source, work), batch)):
                written[n["id"]] = w
        print(f"stage {s+1}: {len(batch)} scene(s) written", flush=True)
    return written


# ------------------------------------------------------------------ emit

def emit(road, nodes, written, story_id, source, source_meta, work):
    P = road.p
    now = datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z")
    canon = tuple(next(i for i, o in enumerate(st["choice"]["options"]) if o["kind"] == "canon") if any(o["kind"] == "canon" for o in st["choice"]["options"]) else 0 for st in road.stages)
    text_of = lambda k, v: next(x["text"] for x in road.vars[k]["values"] if x["v"] == v)
    out = {}
    for n in nodes.values():
        w, s = written[n["id"]], n["stage"]
        on_canon = canon[:s] in n["routes"]
        last = n["key"][2]
        via = road.stages[s - 1]["choice"]["options"][last]["label"] if s else None
        choices = []
        if s < road.S:
            for i, o in enumerate(road.stages[s]["choice"]["options"]):
                choices.append({"id": hid("c-", n["id"], i), "label": o["label"], "kind": "canon" if o["kind"] == "canon" and on_canon else "diverge", "childId": n["kids"][i]})
        out[n["id"]] = {"id": n["id"], "parentId": n["parents"][0] if n["parents"] else None, "via": via, "depth": s,
                        "beat": min(s, road.S - 1) if on_canon else None, "nextBeat": s + 1 if on_canon and s + 1 < road.S else None, "drift": 0,
                        "stage": s, "strand": "a", "role": "shared" if on_canon else ("end" if s == road.S else "turn"),
                        "title": w["title"], "text": "\n\n".join(p["text"] for p in w["pages"]), "pages": w["pages"], "summary": w["summary"],
                        "changes": [text_of(k, v) for k, v in w["memory"]["state"].items() if v != road.start[k]],
                        "imagePrompt": w["pages"][-1]["imagePrompt"], "choices": choices, "ending": s == road.S, "createdAt": now}
    root = next(iter(nodes))
    story = {"id": story_id, "status": "ready", "progress": "", "title": P["title"], "logline": P["logline"], "style": P["style"],
             "source": {**source_meta, "chars": len(source), "truncated": False}, "createdAt": now, "updatedAt": now,
             "bible": {"setting": P["bible"]["setting"], "tone": P["bible"]["tone"], "period": P["bible"]["period"], "players": P["bible"]["players"],
                       "beats": [{"id": f"b{i}", "summary": st["beat"]} for i, st in enumerate(road.stages)],
                       "strands": [{"id": "a", "name": "The road", "premise": P["rule"], "start": 0, "beats": [st["happens"] for st in road.stages]}]},
             "rootId": root, "sealed": True, "weave": True, "format": "documentary", "nodes": out}
    json.dump(story, open(os.path.join(work, story_id + ".json"), "w"), indent=1, ensure_ascii=False)
    dest = os.path.join(INKFORK, "data", "stories")
    os.makedirs(dest, exist_ok=True)
    json.dump(story, open(os.path.join(dest, story_id + ".json"), "w"), ensure_ascii=False)
    print(f"{len(out)} scenes -> {os.path.join(dest, story_id + '.json')}")
    return story


if __name__ == "__main__":
    src_path, story_id = sys.argv[1], sys.argv[2]
    step = sys.argv[3] if len(sys.argv) > 3 else "all"
    if not re.fullmatch(r"[a-z0-9-]{4,64}", story_id): raise SystemExit("story id: 4 to 64 of a-z, 0-9 and -")
    work = os.path.join(INKFORK, "data", "storyline", story_id)
    os.makedirs(work, exist_ok=True)
    source = open(src_path).read()
    meta = json.load(open(src_path + ".meta.json")) if os.path.exists(src_path + ".meta.json") else {"title": os.path.basename(src_path)}
    p = plan(source, work)
    road = Road(p)
    nodes = road.build()
    full = road.routes(road.S)
    share = collections.Counter(road.ending(road.state(r)) for r in full)
    print(f"{road.S} stages, {len(full)} combinations of choices, {len(nodes)} scenes; endings: " +
          ", ".join(f"{e['id']} {100*share[i]/len(full):.0f}%" for i, e in enumerate(p["endings"])))
    if step == "plan": sys.exit()
    written = write(road, nodes, source, work)
    emit(road, nodes, written, story_id, source, meta, work)
