/**
 * The film cut of an inquiry: the same story as plain scenes joined by cuts
 * and choices, for players and file formats that keep no state. What the
 * reader carries and where the days stand become which scene they are in.
 *
 *   - each town offers the story's `roads`: a few named lines of inquiry,
 *     played out by the same rules and in the same words as the inquiry
 *   - the search is told layer by layer; two confessions take two questions
 *     and a verdict
 *   - a wrong link in a chain is corrected and the story goes on, so nothing loops
 *
 * Scenes that read the same and lead to the same things are merged. Scenes
 * that read the same but lead somewhere else stay apart: those are the repeats.
 */
import * as I from "./inquiry.ts";

/** @param {import("./inquiry.ts").Inquiry} q */
export function filmCut(q) {
const keyOf = (p) => JSON.stringify([p.run.scene, p.run.frame, p.run.place, p.run.clock, [...p.run.has].sort(), p.run.named, p.run.tried, p.road ?? "", p.i ?? 0, p.phase ?? "", p.said ?? "", p.counts ?? ""]);
  const at = (run, more = {}) => ({ run, ...more });
  const inSentence = I.inSentence;
  
  /** Carry on along a road from step i, or leave the town when the road is done. */
  function along(run, road, i) {
    const town = run.scene;
    const r = q.roads[town][road];
    if (i < r.steps.length) {
      const [place] = r.steps[i];
      if (run.place === place) return { run, road, i, phase: "show" };
      const left = run.place ? I.leave(q, run) : run;
      if (left.scene !== town) return at(left); // the days ran out on the way
      return { run: I.visit(q, left, place).run, road, i, phase: "arrive" };
    }
    if (r.accuse) {
      const left = run.place ? I.leave(q, run) : run;
      if (left.scene !== town) return at(left);
      return { run: I.visit(q, left, "palace").run, road, i, phase: "court" };
    }
    // Nothing more to ask: the days go by.
    return at(I.enter(q, { ...run, place: null }, I.resolve(run, q.scenes[town].out)));
  }
  
  /** What one position shows and where it leads. */
  function scene(p) {
    const v = sceneOf(p);
    const run = p.run;
    const s = q.scenes[run.scene];
    const f = s.kind === "frames" ? I.framesOf(q, run)[run.frame] : null;
    // A frame that names its own picture shows that one.
    const art = f ? (f.pic ?? f.art) : run.place ? q.places[run.place].art : s.art;
    return { ...v, art };
  }
  
  function sceneOf(p) {
    const run = p.run;
    const s = q.scenes[run.scene];
    if (s.kind === "frames") {
      const frames = I.framesOf(q, run);
      const text = I.fill(q, run, frames[run.frame].text);
      if (run.frame < frames.length - 1) return { title: s.title, text, cut: at(I.onward(q, run)) };
      if (s.end) return { title: s.title, text, ending: true };
      if (s.options) return { title: s.title, text, choices: s.options.map((o) => ({ label: o.label, to: at(I.choose(q, run, o)) })) };
      return { title: s.title, text, cut: at(I.onward(q, run)) };
    }
    if (s.kind === "search") {
      const open = I.spotsOpen(q, run);
      const text = p.said || s.text;
      if (!open.length) return { title: s.title, text, cut: at(I.enter(q, run, I.resolve(run, s.next))) };
      // A picture with ways out of it is a choice between what can be touched; a plain search is told layer by layer.
      const go = (x) => {
        const next = I.find(q, run, x.id);
        return next.scene === run.scene ? at(next, { said: x.say }) : at(next);
      };
      if (open.some((x) => x.to)) return { title: s.title, text, choices: open.map((x) => ({ label: x.label ?? x.id, to: go(x) })) };
      return { title: s.title, text, cut: go(open[0]) };
    }
    if (s.kind === "town") {
      if (p.road === undefined) {
        const roads = (q.roads?.[run.scene] ?? []).map((r, n) => ({ r, n })).filter(({ r }) => I.holds(run, r.when));
        return { title: s.title, text: s.text, choices: roads.map(({ r, n }) => ({ label: r.label, to: along(run, n, 0) })) };
      }
      const r = q.roads[run.scene][p.road];
      const place = q.places[run.place];
      if (p.phase === "arrive") return { title: place.name, text: I.arrival(q, run, run.place), cut: { ...p, phase: "show" } };
      if (p.phase === "court") return { title: place.name, text: I.arrival(q, run, run.place), cut: at(I.accuse(q, run, r.accuse, "chest")) };
      const [, who, thing] = r.steps[p.i];
      if (!run.has.includes(thing)) throw new Error(`road "${r.label}": ${thing} is not carried at step ${p.i + 1}`);
      if (!I.peopleAt(q, run).includes(who)) throw new Error(`road "${r.label}": ${who} is not at ${run.place}`);
      const out = I.show(q, { ...run, asked: 0 }, who, thing);
      const shown = `${q.things[thing].kind === "thing" ? "Ja'far shows" : "Ja'far speaks of"} ${inSentence(q.things[thing].name)}. `;
      return { title: q.people[who].name, text: shown + out.said, cut: out.to ? at(I.enter(q, out.run, out.to)) : along(out.run, p.road, p.i + 1) };
    }
    if (s.kind === "test") {
      if (run.tried.length >= s.need) {
        return { title: s.title, text: p.said, choices: s.claimants.map((c, i) => ({ label: `Believe ${inSentence(c)}`, to: at(I.enter(q, run, I.resolve(run, s.believe[i]))) })) };
      }
      const ask = Object.keys(s.answers)
        .filter((t) => run.has.includes(t) && !run.tried.includes(t))
        .map((t) => ({ label: `Ask about ${inSentence(q.things[t].name)}`, to: at(I.probe(q, run, t).run, { said: `${s.claimants[0]}: ${s.answers[t][0]} ${s.claimants[1]}: ${s.answers[t][1]}` }) }));
      return { title: s.title, text: p.said || s.text, choices: ask };
    }
    if (s.kind === "chain") {
      const n = run.tried.length;
      const sofar = n ? ` So far: ${run.tried.join(", then ")}.` : "";
      const right = s.links[n];
      const order = s.links.map((l, i) => [l, (i * 7 + 3) % s.links.length]).sort((a, b) => a[1] - b[1]).map(([l]) => l).filter((l) => !run.tried.includes(l));
      const decoys = order.filter((l) => l !== right).slice(0, 2);
      const offered = order.filter((l) => l === right || decoys.includes(l));
      const on = I.link(q, run, right).run;
      if (p.phase === "miss") return { title: s.title, text: `${s.miss} After ${inSentence(s.links[n - 1] ?? "the tree")} it went to ${inSentence(right)}.`, cut: at(on) };
      return { title: s.title, text: (n ? "And then?" : s.text) + sofar, choices: offered.map((l) => ({ label: l, to: l === right ? at(on) : at(run, { phase: "miss" }) })) };
    }
    // weigh: one token at a time
    const counts = p.counts ?? {};
    const laid = Object.values(counts).reduce((a, b) => a + b, 0);
    const text = laid ? `${s.plates.filter((x) => counts[x.id]).map((x) => `${counts[x.id]} on ${inSentence(x.name)}`).join(", ")}. ${s.tokens - laid} still in his hand.` : s.text;
    return {
      title: s.title,
      text,
      choices: s.plates.map((x) => {
        const more = { ...counts, [x.id]: (counts[x.id] ?? 0) + 1 };
        return { label: `${x.name}: ${inSentence(x.line)}`, to: laid + 1 < s.tokens ? at(run, { counts: more }) : at(I.weigh(q, run, more)) };
      }),
    };
  }
  
  const raw = new Map();
  const start = at(I.begin(q));
  for (const queue = [start]; queue.length; ) {
    const p = queue.pop();
    const k = keyOf(p);
    if (raw.has(k)) continue;
    const v = scene(p);
    const out = v.cut ? [{ label: null, to: v.cut }] : (v.choices ?? []);
    raw.set(k, { title: v.title, text: v.text, art: v.art, ending: !!v.ending, where: p.run.scene, frame: p.run.frame, has: [...p.run.has], out: out.map((o) => ({ label: o.label, key: keyOf(o.to) })) });
    out.forEach((o) => queue.push(o.to));
    if (raw.size > 400_000) throw new Error("the unrolled story is too large");
  }
  
  // ------------------------------------------------- merging scenes that cannot be told apart
  let cls = new Map([...raw].map(([k, n]) => [k, JSON.stringify([n.title, n.text, n.ending, n.out.map((o) => o.label)])]));
  for (let count = 0; ; ) {
    const nextCls = new Map([...raw].map(([k, n]) => [k, JSON.stringify([cls.get(k), n.out.map((o) => cls.get(o.key))])]));
    // Shorten the signatures so they do not grow each round.
    const ids = new Map();
    for (const [k, sig] of nextCls) nextCls.set(k, ids.get(sig) ?? (ids.set(sig, `c${ids.size}`), ids.get(sig)));
    cls = nextCls;
    if (ids.size === count) break;
    count = ids.size;
  }
  const names = new Map();
  const perScene = {};
  const nameOf = (k) => {
    const c = cls.get(k);
    if (!names.has(c)) {
      const where = raw.get(k).where;
      perScene[where] = (perScene[where] ?? 0) + 1;
      names.set(c, `${where}-${perScene[where]}`);
    }
    return names.get(c);
  };
  const scenes = [];
  const done = new Set();
  for (const queue = [keyOf(start)]; queue.length; ) {
    const k = queue.shift();
    const sid = nameOf(k);
    if (done.has(sid)) continue;
    done.add(sid);
    const n = raw.get(k);
    const cut = n.out.length === 1 && n.out[0].label === null;
    scenes.push({
      id: sid,
      title: n.title,
      art: n.art,
      where: n.where,
      frame: n.frame,
      has: n.has,
      summary: n.text.replace(/'/g, "\u2019").replace(/(^|[\s(])\u2019/g, "$1\u2018"),
      ...(cut ? { next: nameOf(n.out[0].key) } : n.out.length ? { choices: n.out.map((o) => ({ label: o.label, to: nameOf(o.key) })) } : {}),
    });
    n.out.forEach((o) => queue.push(o.key));
  }
  return { scenes, positions: raw.size };
}
