#!/usr/bin/env node
// Finish a story so it can be read with the image GPU switched off.
//
//   node scripts/close.mjs <storyId> [base=http://localhost:3000]
//
// Every choice that is open right now is written and followed, one choice at
// a time, to an ending. A woven story (branches merge) is written whole. Every scene gets its panel. Then the story is sealed:
// choices that were never written are removed.

const [storyId, base = "http://localhost:3000"] = process.argv.slice(2);
if (!storyId) {
  console.error("usage: node scripts/close.mjs <storyId> [base]");
  process.exit(1);
}
const api = `${base}/api/stories/${storyId}`;

async function pool(items, size, fn) {
  let i = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (i < items.length) await fn(items[i++]);
    }),
  );
}

async function choose(nodeId, choiceId) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`${api}/choose`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nodeId, choiceId }),
    });
    if (res.ok) return res.json();
    console.error(`choose ${choiceId} answered ${res.status}, attempt ${attempt + 1}`);
  }
  return null;
}

const story = await (await fetch(api)).json();
if (story.status !== "ready") throw new Error(`story is ${story.status}`);

let written = 0;
let endings = 0;
if (story.weave) {
  // A woven story is finite: write every choice of every scene until none is open.
  for (;;) {
    const now = await (await fetch(api)).json();
    const open = Object.values(now.nodes).flatMap((n) =>
      n.choices.filter((c) => !c.childId).map((c) => ({ nodeId: n.id, choiceId: c.id })),
    );
    if (!open.length) break;
    console.log(`${Object.keys(now.nodes).length} scenes, ${open.length} open choices`);
    let failed = 0;
    await pool(open, 5, async (job) => {
      if (!(await choose(job.nodeId, job.choiceId))) failed++;
    });
    if (failed === open.length) throw new Error("no open choice could be written");
  }
} else {
  const open = [];
  for (const node of Object.values(story.nodes)) {
    for (const c of node.choices) if (!c.childId) open.push({ nodeId: node.id, choiceId: c.id });
  }
  console.log(`${open.length} open choices to finish`);

  await pool(open, 5, async (job) => {
    let node = await choose(job.nodeId, job.choiceId);
    while (node) {
      written++;
      if (node.ending) {
        endings++;
        break;
      }
      node = await choose(node.id, node.choices[0].id);
    }
    process.stdout.write(`\rscenes written ${written}, lines finished ${endings}/${open.length}`);
  });
}

const full = await (await fetch(api)).json();
// One picture per page: the scene's own, and <sceneId>-p<n> for each earlier page.
const ids = Object.values(full.nodes).flatMap((n) => [
  n.id,
  ...(n.pages ?? []).slice(0, -1).map((_, i) => `${n.id}-p${i}`),
]);
console.log(`\n${Object.keys(full.nodes).length} scenes; drawing missing pictures (${ids.length} in all)`);
let drawn = 0;
const failed = [];
await pool(ids, 3, async (id) => {
  let ok = false;
  for (let attempt = 0; attempt < 3 && !ok; attempt++) ok = (await fetch(`${api}/image/${id}`)).ok;
  if (!ok) failed.push(id);
  process.stdout.write(`\rpanels ${++drawn}/${ids.length}`);
});
if (failed.length) {
  console.error(`\n${failed.length} panels failed, story NOT sealed: ${failed.join(" ")}`);
  process.exit(1);
}

const seal = await (await fetch(`${api}/seal`, { method: "POST" })).json();
console.log(`\nsealed: ${seal.scenes} scenes, ${seal.removed} unwritten choices removed`);
