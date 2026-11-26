#!/usr/bin/env node
// Pre-write branches and panels for a story through the running app.
//
//   node scripts/explore.mjs <storyId> [fullDepth=2] [base=http://localhost:3000]
//
// Every choice is followed down to `fullDepth`. Below that, each line follows
// one choice at a time until it reaches an ending, so no explored branch is
// left hanging. Choices not taken stay open and are written when clicked.

const [storyId, depthArg = "2", base = "http://localhost:3000"] = process.argv.slice(2);
if (!storyId) {
  console.error("usage: node scripts/explore.mjs <storyId> [fullDepth] [base]");
  process.exit(1);
}
const fullDepth = Number(depthArg);
const api = `${base}/api/stories/${storyId}`;

async function pool(items, size, fn) {
  let i = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (i < items.length) await fn(items[i++]);
    }),
  );
}

async function choose(node, choice) {
  const res = await fetch(`${api}/choose`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ nodeId: node.id, choiceId: choice.id }),
  });
  if (!res.ok) throw new Error(`choose failed: ${res.status} ${await res.text()}`);
  return res.json();
}

const story = await (await fetch(api)).json();
if (story.status !== "ready") throw new Error(`story is ${story.status}`);

let frontier = [story.nodes[story.rootId]];
while (frontier.length) {
  const next = [];
  const jobs = [];
  for (const node of frontier) {
    if (node.ending) continue;
    // Above fullDepth take every choice; below it, prefer one already taken.
    const picks =
      node.depth < fullDepth ? node.choices : [node.choices.find((c) => c.childId) ?? node.choices[0]];
    for (const choice of picks) jobs.push({ node, choice });
  }
  await pool(jobs, 4, async ({ node, choice }) => {
    const child = await choose(node, choice);
    console.log(`depth ${child.depth}${child.ending ? " (ending)" : ""}: ${choice.label}`);
    next.push(child);
  });
  frontier = next;
}

const full = await (await fetch(api)).json();
// One picture per page: the scene's own, and <sceneId>-p<n> for each earlier page.
const ids = Object.values(full.nodes).flatMap((n) => [
  n.id,
  ...(n.pages ?? []).slice(0, -1).map((_, i) => `${n.id}-p${i}`),
]);
console.log(`${Object.keys(full.nodes).length} scenes in the tree; drawing ${ids.length} pictures`);
let drawn = 0;
await pool(ids, 3, async (id) => {
  const res = await fetch(`${api}/image/${id}`);
  if (!res.ok) console.error(`panel ${id} failed: ${res.status}`);
  else process.stdout.write(`\rpanels ${++drawn}/${ids.length}`);
});
console.log(`\ndone: ${base}/story/${storyId}/tree`);
