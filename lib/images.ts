import { readImage, readStory, singleFlight, writeImage } from "./store";
import { pagesOf } from "./panel";
import { STYLES } from "./types";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function seedFor(text: string) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Denoising steps per picture. The endpoint's own default applies if this is not sent. */
const STEPS = Number(process.env.INKFORK_IMAGE_STEPS) || 12;

async function render(prompt: string, seed: number, width: number, height: number): Promise<Buffer> {
  const url = process.env.INKFORK_IMAGE_URL;
  if (!url) throw new Error("INKFORK_IMAGE_URL is not set (see .env.example)");

  let lastError = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          token: process.env.INKFORK_TOKEN,
          prompt,
          seed,
          width,
          height,
          steps: STEPS,
        }),
        signal: AbortSignal.timeout(5 * 60_000),
      });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      lastError = `image endpoint answered ${res.status}`;
      if (res.status < 500) break;
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    }
    await sleep(3000);
  }
  throw new Error(lastError);
}

/**
 * Return a picture, drawing and caching it on first request. `key` is a node
 * id (the scene's own wide picture) or `<nodeId>-p<n>` for an earlier page of
 * that scene, which is drawn tall to fill a book page.
 */
export function panel(storyId: string, key: string): Promise<Buffer> {
  return singleFlight(`image:${storyId}:${key}`, async () => {
    const cached = await readImage(storyId, key);
    if (cached) return cached;

    const story = await readStory(storyId);
    const page = key.match(/^(.+)-p(\d+)$/);
    const node = story?.nodes[page ? page[1] : key];
    if (!story || !node) throw new Error("no such node");
    const pages = pagesOf(node);
    const subject = page ? pages[Number(page[2])]?.imagePrompt : node.imagePrompt;
    if (!subject || (page && Number(page[2]) >= pages.length - 1)) throw new Error("no such page");

    // A documentary frame is always widescreen; in a book the earlier pages are tall plates.
    const [width, height] = story.format === "documentary" ? [896, 504] : page ? [512, 768] : [768, 512];
    // The model reads only the start of a long prompt, so the style and the period come first and stay short.
    const prompt = [STYLES[story.style].prompt, story.bible?.period, subject].filter(Boolean).join(", ");
    // A book keeps one seed so its plates match. Wide frames get a seed each: with one seed
    // the model composed every frame the same way, whatever the caption said.
    const seed = seedFor(story.format === "documentary" ? `${storyId}:${key}` : storyId);
    const png = await render(prompt, seed, width, height);
    await writeImage(storyId, key, png);
    return png;
  });
}
