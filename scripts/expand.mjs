#!/usr/bin/env node
// Retell every scene of a story over several book pages.
//
//   node scripts/expand.mjs <storyId> [base=http://localhost:3000] [--draw]
//
// Stories written before pages existed have one short passage per scene. This
// rewrites each scene as three pages (four for the opening) that set it up and
// end where it ended, so choices and the branch graph do not change. Scenes
// that already have pages are skipped, so the script can be run again after a
// failure. With --draw the pictures for the new pages are drawn as well;
// without it they are drawn the first time a reader reaches them.

const args = process.argv.slice(2);
const draw = args.includes("--draw");
const [storyId, base = "http://localhost:3000"] = args.filter((a) => !a.startsWith("--"));
if (!storyId) {
  console.error("usage: node scripts/expand.mjs <storyId> [base] [--draw]");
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

const story = await (await fetch(api)).json();
if (story.status !== "ready") throw new Error(`story is ${story.status}`);

// Shallow scenes first, so the start of the book is readable while the rest is written.
const todo = Object.values(story.nodes)
  .filter((n) => !(n.pages?.length > 1))
  .sort((a, b) => a.depth - b.depth);
console.log(`${story.title}: ${todo.length} of ${Object.keys(story.nodes).length} scenes to retell`);

let done = 0;
const failed = [];
await pool(todo, 6, async (node) => {
  let ok = false;
  for (let attempt = 0; attempt < 2 && !ok; attempt++) {
    const res = await fetch(`${api}/expand`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nodeId: node.id }),
    });
    ok = res.ok;
    if (!ok) console.error(`\n${node.id} answered ${res.status}: ${(await res.text()).slice(0, 160)}`);
  }
  if (!ok) failed.push(node.id);
  process.stdout.write(`\rscenes retold ${++done}/${todo.length}`);
});
console.log("");
if (failed.length) console.error(`${failed.length} scenes failed; run again to retry: ${failed.join(" ")}`);

if (draw) {
  const full = await (await fetch(api)).json();
  // Every page: the scene's own picture and <sceneId>-p<n> for each earlier page.
  const keys = Object.values(full.nodes).flatMap((n) => [
    n.id,
    ...(n.pages ?? []).slice(0, -1).map((_, i) => `${n.id}-p${i}`),
  ]);
  console.log(`${keys.length} pictures in the book; drawing the ones not drawn yet`);
  let drawn = 0;
  let missed = 0;
  await pool(keys, 3, async (key) => {
    let ok = false;
    for (let attempt = 0; attempt < 3 && !ok; attempt++) ok = (await fetch(`${api}/image/${key}`)).ok;
    if (!ok) missed++;
    process.stdout.write(`\rpictures ${++drawn}/${keys.length}`);
  });
  console.log(missed ? `\n${missed} pictures failed; run again with --draw` : "");
}
process.exit(failed.length ? 1 : 0);
