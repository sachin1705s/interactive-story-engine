#!/usr/bin/env node
// Structural checks on a story's branch graph.
//
//   node scripts/check.mjs <storyId> [base=http://localhost:3000]
//
// Reports: scenes no path reaches, choices that lead nowhere, scenes that
// stall (not an ending, nothing to pick), endings by kind, and the
// longest and shortest reading.

const [storyId, base = "http://localhost:3000"] = process.argv.slice(2);
if (!storyId) {
  console.error("usage: node scripts/check.mjs <storyId> [base]");
  process.exit(1);
}
const story = await (await fetch(`${base}/api/stories/${storyId}`)).json();
const nodes = story.nodes ?? {};
const problems = [];

// Branches may merge, so a scene is checked once and readings are counted
// from its ways on: [shortest, longest, how many] readings from here to an end.
const reached = new Set();
const runs = new Map();
const walk = (id) => {
  if (runs.has(id)) return runs.get(id);
  const n = nodes[id];
  reached.add(id);
  let run = n.ending ? [1, 1, 1] : null;
  if (!n.ending && !n.choices.length) problems.push(`stalls (no choices, not an ending): ${id}`);
  const labels = new Set();
  const targets = new Set();
  for (const c of n.choices) {
    if (labels.has(c.label.toLowerCase())) problems.push(`duplicate choice "${c.label}" in ${id}`);
    labels.add(c.label.toLowerCase());
    if (!c.childId) problems.push(`open choice "${c.label}" in ${id}`);
    else if (!nodes[c.childId]) problems.push(`choice "${c.label}" in ${id} leads to a missing scene`);
    else {
      if (targets.has(c.childId)) problems.push(`two choices in ${id} lead to the same scene`);
      targets.add(c.childId);
      const sub = walk(c.childId);
      if (sub) run = run ? [Math.min(run[0], sub[0] + 1), Math.max(run[1], sub[1] + 1), run[2] + sub[2]] : [sub[0] + 1, sub[1] + 1, sub[2]];
    }
  }
  runs.set(id, run);
  return run;
};
const whole = story.rootId && nodes[story.rootId] ? walk(story.rootId) : null;

for (const id of Object.keys(nodes)) if (!reached.has(id)) problems.push(`unreachable scene: ${id}`);

const all = Object.values(nodes);
const endings = all.filter((n) => n.ending);
console.log(`${story.title}: ${all.length} scenes, ${endings.length} endings`);
console.log(`  original ending reached on ${endings.filter((n) => n.beat !== null).length} paths, new endings ${endings.filter((n) => n.beat === null).length}`);
if (whole) console.log(`  ${whole[2]} different readings, running ${whole[0]} to ${whole[1]} scenes`);
const ways = {};
for (const n of all) for (const c of n.choices) if (c.childId) ways[c.childId] = (ways[c.childId] ?? 0) + 1;
const merged = Object.values(ways).filter((w) => w > 1).length;
if (merged) console.log(`  scenes where branches meet: ${merged} (up to ${Math.max(...Object.values(ways))} ways in)`);
console.log(`  scenes that ask a real question: ${all.filter((n) => n.choices.length > 1).length} of ${all.length - endings.length}`);
console.log(`  scenes with one way forward: ${all.filter((n) => !n.ending && n.choices.length === 1).length}`);
if (problems.length) {
  console.log(`  ${problems.length} problem(s):`);
  for (const p of problems.slice(0, 40)) console.log(`   - ${p}`);
  process.exit(1);
}
console.log("  no structural problems");
