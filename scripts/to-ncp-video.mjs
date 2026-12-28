// Write an inquiry story as an NCP document for the ncp-video-adaptor (the `story-video:` extension).
//
//   node scripts/to-ncp-video.mjs <storyId> <path to ncp-video-adaptor> <out folder>
//
// story-video: holds scenes joined by cuts and choices and keeps no state, so what the reader
// carries and where the days stand become which scene they are in. Unrolled freely that is over
// ten thousand scenes, so this writes the film cut of the inquiry instead:
//   - each town offers the story's `roads`: a few named lines of inquiry, played out by the same
//     rules and in the same words as the inquiry itself
//   - the search is told layer by layer; the two confessions take two questions and a verdict
//   - a wrong link in the chain is corrected and the story goes on, so nothing loops
// Scenes that read the same and lead to the same things are merged. The whole inquiry, unreduced,
// travels in the same document as a second payload, `inkfork-inquiry:`.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { filmCut } from "../lib/inquiry-cut.mjs";

const [id, adaptorDir, outDir] = process.argv.slice(2);
if (!id || !adaptorDir || !outDir) throw new Error("usage: node scripts/to-ncp-video.mjs <storyId> <ncp-video-adaptor> <out folder>");
const A = await import(pathToFileURL(path.resolve(adaptorDir, "src/index.ts")).href);
let story;
for (const dir of ["data/stories", "published/stories"]) {
  try {
    story = JSON.parse(readFileSync(`${dir}/${id}.json`, "utf8"));
    break;
  } catch {}
}
if (!story?.inquiry) throw new Error(`no inquiry story ${id}`);
const q = story.inquiry;
const CAP = 5; // options a scene may offer before they are paged

const { scenes: cut, positions } = filmCut(q);
const scenes = cut.map(({ art, where, ...s }) => s);

// ------------------------------------------------- the document
const video = A.assemble({ scenes, playback: { choice_lead_seconds: 5 } });
const problems = A.check(video);
if (problems.length) throw new Error(`the adaptor refuses the story:\n  ${problems.slice(0, 12).join("\n  ")}`);
const doc = A.wrap(video, { id: story.id, title: story.title, logline: story.logline, by: { id: "inkfork", name: "Inkfork", role: "adapter" } });
// The inquiry itself, whole, beside the film of it. story-video: readers leave it alone.
doc.extensions.push({ namespace: "inkfork-inquiry:", version: "0.1.0", schema: "urn:inkfork:inquiry:0.1.0" });
doc.payloads["inkfork-inquiry:"] = q;
mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(outDir, "story.ncp.json"), JSON.stringify(doc, null, 1));
const st = A.stats(video, 200_000);
console.log(`${story.title}: ${positions} positions unrolled, ${scenes.length} scenes after merging, ${video.edges.filter((e) => e.kind === "choice").length} choices, ${scenes.filter((s) => !s.next && !s.choices).length} endings`);
console.log(`most options in one scene: ${Math.max(...scenes.map((s) => s.choices?.length ?? 0))}; routes: ${st.routes}${st.capped ? "+" : ""}`);
console.log(`wrote ${path.join(outDir, "story.ncp.json")} (${Math.round(JSON.stringify(doc).length / 1024)} KB)`);
