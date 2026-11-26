import { hasDefaultModel, parseConnection, withLlm, type LlmConnection } from "@/lib/llm";
import { refuseWrite } from "@/lib/readonly";
import { randomBytes } from "node:crypto";
import { after } from "next/server";
import { buildStory, MAX_SOURCE_CHARS } from "@/lib/engine";
import { fetchSource, tidy } from "@/lib/scrape";
import { createStory, listStories, writeSource } from "@/lib/store";
import { STYLES, type Story, type StyleId } from "@/lib/types";

export const maxDuration = 300;

export async function GET() {
  return Response.json(await listStories());
}

export async function POST(request: Request) {
  const refused = refuseWrite(request);
  if (refused) return refused;
  const body = (await request.json().catch(() => ({}))) as {
    url?: string;
    text?: string;
    title?: string;
    style?: string;
    weave?: boolean;
    format?: string;
    narration?: string;
    llm?: unknown;
  };
  const style: StyleId = body.style && body.style in STYLES ? (body.style as StyleId) : "manga";

  let llm: LlmConnection | undefined;
  let title: string;
  let text: string;
  let url: string | undefined;
  try {
    llm = parseConnection(body.llm);
    if (!llm && !hasDefaultModel()) throw new Error("Connect a story model first: a Claude API key or a model endpoint.");
    if (body.url?.trim()) {
      url = body.url.trim();
      ({ title, text } = await fetchSource(url));
    } else {
      text = tidy(body.text ?? "");
      title = body.title?.trim() || "Untitled story";
    }
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
  if (text.length < 600) {
    return Response.json(
      { error: "That is too little text to branch. Give at least a few paragraphs of story." },
      { status: 400 },
    );
  }

  const now = new Date().toISOString();
  const story: Story = {
    id: `s-${randomBytes(6).toString("hex")}`,
    status: "working",
    progress: "Queued",
    title,
    logline: "",
    style,
    source: {
      url,
      title,
      chars: text.length,
      truncated: text.length > MAX_SOURCE_CHARS,
    },
    createdAt: now,
    updatedAt: now,
    nodes: {},
  };
  if (body.weave) story.weave = true;
  // Captions over wide pictures are the house format; "book" asks for the page-turning book instead.
  if (body.format !== "book") story.format = "documentary";
  if (body.narration === "history") story.narration = "history";
  await writeSource(story.id, text.slice(0, MAX_SOURCE_CHARS));
  await createStory(story);
  after(() => withLlm(llm, () => buildStory(story.id)));
  return Response.json({ id: story.id }, { status: 201 });
}
