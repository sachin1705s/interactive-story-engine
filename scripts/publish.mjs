#!/usr/bin/env node
// Copy sealed stories into the build so the hosted, read-only copy can serve
// them without a model, a GPU or a writable disk.
//
//   node scripts/publish.mjs <storyId> [<storyId> ...]
//
// Writes published/stories/<id>.json and WebP panels (full size and a small
// one for the branch canvas) under public/panels/<id>/. Needs `cwebp`.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const ids = process.argv.slice(2);
if (!ids.length) {
  console.error("usage: node scripts/publish.mjs <storyId> [<storyId> ...]");
  process.exit(1);
}

for (const id of ids) {
  const story = JSON.parse(readFileSync(path.join("data", "stories", `${id}.json`), "utf8"));
  const open = Object.values(story.nodes).some((n) => n.choices.some((c) => !c.childId));
  if (story.status !== "ready" || open) {
    console.error(`${id} (${story.title}) is not finished; run scripts/close.mjs first`);
    process.exit(1);
  }

  const out = path.join("public", "panels", id);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(path.join(out, "t"), { recursive: true });
  // Every page has a picture: the scene's own (also used small on the branch
  // canvas) and one per earlier page, named <sceneId>-p<n>.
  let count = 0;
  for (const node of Object.values(story.nodes)) {
    const keys = [node.id, ...(node.pages ?? []).slice(0, -1).map((_, i) => `${node.id}-p${i}`)];
    for (const key of keys) {
      const png = path.join("data", "images", id, `${key}.png`);
      if (!existsSync(png)) {
        console.error(`missing picture ${key}; run scripts/expand.mjs ${id} <base> --draw`);
        process.exit(1);
      }
      execFileSync("cwebp", ["-quiet", "-q", "82", png, "-o", path.join(out, `${key}.webp`)]);
      if (key === node.id) {
        execFileSync("cwebp", ["-quiet", "-q", "72", "-resize", "384", "0", png, "-o", path.join(out, "t", `${key}.webp`)]);
      }
      count++;
    }
  }

  mkdirSync(path.join("published", "stories"), { recursive: true });
  writeFileSync(path.join("published", "stories", `${id}.json`), JSON.stringify({ ...story, published: true }));
  console.log(`${story.title}: ${Object.keys(story.nodes).length} scenes, ${count} pictures published`);
}
