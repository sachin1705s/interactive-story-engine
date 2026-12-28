// Check an inquiry story: every reference resolves, every scene can be reached, captions keep
// their length, and a few thousand random readers all arrive at an ending.
//   node scripts/check-inquiry.mjs <storyId> [readers]
import { readFileSync } from "node:fs";
import * as I from "../lib/inquiry.ts";

const id = process.argv[2];
const readers = Number(process.argv[3]) || 4000;
if (!id) throw new Error("usage: node scripts/check-inquiry.mjs <storyId> [readers]");
let story;
for (const dir of ["data/stories", "published/stories"]) {
  try {
    story = JSON.parse(readFileSync(`${dir}/${id}.json`, "utf8"));
    break;
  } catch {}
}
if (!story?.inquiry) throw new Error(`no inquiry story ${id}`);
const q = story.inquiry;
const problems = [];
const words = (t) => t.trim().split(/\s+/).length;

// Keys that are marks, not things: given by the story or made by the rules.
const given = new Set();
const note = (keys) => (keys ?? []).forEach((k) => given.add(k));
for (const p of Object.values(q.places)) note(p.gives);
for (const r of q.replies) note(r.gives);
for (const s of Object.values(q.scenes)) {
  if (s.kind === "frames") {
    s.frames.forEach((f) => note(f.gives));
    (s.options ?? []).forEach((o) => note(o.gives));
  }
  if (s.kind === "search") s.spots.forEach((x) => note(x.gives));
}
const marks = new Set(["found", "hasty", "fooled", "tale", "confessed", "scaffold", ...(q.marks ?? [])]);
const known = (k) => given.has(k) || /^(at|named|weighed):/.test(k);
const cond = (c, where) => {
  for (const k of [...(c?.has ?? []), ...(c?.not ?? []), ...(c?.any ?? [])]) if (!known(k)) problems.push(`${where}: nothing ever gives "${k}"`);
};
const scene = (to, where) => {
  for (const t of typeof to === "string" ? [to] : (to ?? []).map((n) => (cond(n.when, where), n.to))) if (!q.scenes[t]) problems.push(`${where}: no scene "${t}"`);
};

for (const [pid, p] of Object.entries(q.places)) {
  cond(p.when, `place ${pid}`);
  for (const x of p.people) {
    if (!q.people[x.who]) problems.push(`place ${pid}: no person "${x.who}"`);
    cond(x.when, `place ${pid}`);
  }
  if (!p.arrive.some((l) => !l.when)) problems.push(`place ${pid}: no arrival line without a condition`);
  for (const l of p.arrive) if (words(l.text) > 40) problems.push(`place ${pid}: arrival is ${words(l.text)} words`);
  if (p.court) scene(p.court.to, `place ${pid}`);
}
for (const [i, r] of q.replies.entries()) {
  const where = `reply ${i} (${r.who})`;
  if (!q.people[r.who]) problems.push(`${where}: no such person`);
  for (const t of [r.show].flat()) if (!q.things[t]) problems.push(`${where}: no thing "${t}"`);
  cond(r.when, where);
  if (r.to) scene(r.to, where);
  if (words(r.say) > 60) problems.push(`${where}: ${words(r.say)} words`);
}
for (const k of given) if (!q.things[k] && !marks.has(k) && !/^(named|saw):/.test(k)) problems.push(`"${k}" is given but is not a thing`);
for (const [sid, s] of Object.entries(q.scenes)) {
  const where = `scene ${sid}`;
  if (s.kind === "frames") {
    s.frames.forEach((f, i) => {
      cond(f.when, where);
      if (words(f.text) > 40) problems.push(`${where} frame ${i + 1}: ${words(f.text)} words`);
    });
    if (!s.end && !s.next && !s.options) problems.push(`${where}: no way on`);
    scene(s.next, where);
    (s.options ?? []).forEach((o) => scene(o.to, where));
    if (s.options && (s.options.length < 2 || s.options.length > 3)) problems.push(`${where}: ${s.options.length} options`);
    const last = s.frames.filter((f) => !f.when).at(-1);
    if (s.options && last && words(last.text) > 32) problems.push(`${where}: the frame that asks is ${words(last.text)} words`);
  } else if (s.kind === "search") {
    scene(s.next, where);
    scene(s.out, where);
    for (const x of s.spots) {
      cond(x.when, where);
      scene(x.to, where);
      if (x.after && !s.spots.some((y) => y.id === x.after)) problems.push(`${where}: spot ${x.id} waits for "${x.after}"`);
      if (words(x.say) > 40) problems.push(`${where} spot ${x.id}: ${words(x.say)} words`);
    }
    if (!s.next && !s.spots.some((x) => x.to)) problems.push(`${where}: no way on`);
  } else if (s.kind === "town") {
    s.places.forEach((p) => q.places[p] || problems.push(`${where}: no place "${p}"`));
    scene(s.out, where);
  } else if (s.kind === "test") {
    Object.keys(s.answers).forEach((t) => q.things[t] || problems.push(`${where}: no thing "${t}"`));
    s.believe.forEach((b) => scene(b, where));
  } else if (s.kind === "weigh") {
    s.plates.forEach((p) => scene(p.to, where));
    scene(s.even, where);
  } else scene(s.next, where);
}

// Reachability over the scene graph.
const seen = new Set([q.start]);
for (const stack = [q.start]; stack.length; ) for (const t of I.waysOut(q, stack.pop())) if (q.scenes[t] && !seen.has(t)) (seen.add(t), stack.push(t));
for (const sid of Object.keys(q.scenes)) if (!seen.has(sid)) problems.push(`scene ${sid} cannot be reached`);

// Random readers. `wit` is how often a reader shows something that gets a real answer.
let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0), seed / 4294967296);
const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
const endings = {};
const visited = new Set();
const usedReplies = new Set();
let longest = 0;
let shortest = Infinity;
function play(wit, court) {
  let run = I.begin(q);
  let steps = 0;
  for (; steps < 3000; steps++) {
    visited.add(run.scene);
    const s = q.scenes[run.scene];
    if (s.kind === "frames") {
      const frames = I.framesOf(q, run);
      if (!frames.length) throw new Error(`${run.scene}: no frame to show`);
      I.fill(q, run, frames[run.frame].text);
      if (run.frame < frames.length - 1) run = I.onward(q, run);
      else if (s.end) return (endings[run.scene] = (endings[run.scene] ?? 0) + 1), steps;
      else if (s.options) run = I.choose(q, run, pick(s.options));
      else run = I.onward(q, run);
    } else if (s.kind === "search") {
      const open = I.spotsOpen(q, run);
      if (!open.length && !s.next) throw new Error(`${run.scene}: nothing left to touch and no way on`);
      run = open.length ? I.find(q, run, pick(open).id) : I.enter(q, run, I.resolve(run, s.next));
    } else if (s.kind === "town") {
      if (!run.place) {
        run = I.visit(q, run, pick(I.placesOpen(q, run))).run;
        continue;
      }
      const place = q.places[run.place];
      const things = run.has.filter((k) => q.things[k]);
      if (place.court) {
        const names = I.nameable(q, run);
        run = names.length && rnd() < court ? I.accuse(q, run, pick(names), pick(things)) : I.leave(q, run);
        continue;
      }
      const people = I.peopleAt(q, run);
      if (!people.length || I.asksLeft(q, run) <= 0) {
        run = I.leave(q, run);
        continue;
      }
      const who = pick(people);
      const good = q.replies.filter((r) => r.who === who && I.holds(run, r.when)).flatMap((r) => [r.show].flat()).filter((t) => things.includes(t));
      const thing = good.length && rnd() < wit ? pick(good) : pick(things);
      const out = I.show(q, run, who, thing);
      const hit = q.replies.findIndex((r) => r.say === out.said);
      if (hit >= 0) usedReplies.add(hit);
      run = out.to ? I.enter(q, out.run, out.to) : out.run;
    } else if (s.kind === "test") {
      if (run.tried.length < s.need) run = I.probe(q, run, pick(run.has.filter((k) => q.things[k] && !run.tried.includes(k)))).run;
      else run = I.believe(q, run, rnd() < 0.7 ? 0 : 1);
    } else if (s.kind === "chain") {
      run = I.link(q, run, pick(s.links.filter((l) => !run.tried.includes(l)))).run;
    } else if (s.kind === "weigh") {
      const counts = {};
      for (let i = 0; i < s.tokens; i++) {
        const p = pick(s.plates).id;
        counts[p] = (counts[p] ?? 0) + 1;
      }
      run = I.weigh(q, run, counts);
    }
  }
  throw new Error(`a reader was still going after ${steps} steps in ${run.scene}`);
}
try {
  for (let i = 0; i < readers; i++) {
    const n = play(pick([0, 0.3, 0.7, 1]), pick([0, 0.15, 0.6]));
    longest = Math.max(longest, n);
    shortest = Math.min(shortest, n);
  }
} catch (e) {
  problems.push(`while playing: ${e.message}`);
}
for (const sid of Object.keys(q.scenes)) if (!visited.has(sid)) problems.push(`no reader ever saw scene ${sid}`);
q.replies.forEach((r, i) => usedReplies.has(i) || problems.push(`no reader ever heard reply ${i} (${r.who} shown ${[r.show].flat().join("/")})`));

const n = Object.values(q.scenes);
console.log(`${story.title}: ${n.length} scenes, ${n.filter((s) => s.kind !== "frames").length} that are not plain frames, ${Object.keys(q.places).length} places, ${Object.keys(q.people).length} people, ${Object.keys(q.things).length} things, ${q.replies.length} replies`);
console.log(`${readers} readers, ${shortest}-${longest} steps each. Endings reached:`);
for (const [k, v] of Object.entries(endings).sort((a, b) => b[1] - a[1])) console.log(`  ${String(v).padStart(5)}  ${k}  (${q.scenes[k].end})`);
if (problems.length) {
  console.log(`\n${problems.length} problem${problems.length === 1 ? "" : "s"}:`);
  for (const p of [...new Set(problems)]) console.log(`  - ${p}`);
  process.exit(1);
}
console.log("\nNo problems.");
