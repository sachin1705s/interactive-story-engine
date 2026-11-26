import { refuseWrite } from "@/lib/readonly";
import { clearImages, deleteStory, readStory, updateStory } from "@/lib/store";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Ctx) {
  const story = await readStory((await params).id).catch(() => null);
  if (!story) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(story);
}

/**
 * Change how a story is drawn. `period` replaces the words that place every
 * picture in its time; `redraw` throws the pictures away so they are drawn again.
 */
export async function PATCH(request: Request, { params }: Ctx) {
  const refused = refuseWrite(request);
  if (refused) return refused;
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as { period?: string; redraw?: boolean; narration?: string; format?: string };
  if (!(await readStory(id).catch(() => null))) return Response.json({ error: "not found" }, { status: 404 });
  if (body.redraw) await clearImages(id);
  const story = await updateStory(id, (s) => {
    if (typeof body.period === "string" && s.bible) s.bible.period = body.period.trim().slice(0, 160) || undefined;
    if (body.redraw) s.art = (s.art ?? 0) + 1;
    if (body.narration === "history") s.narration = "history";
    // Only how the story is shown changes: its text and pictures stay as they are.
    if (body.format === "documentary") s.format = "documentary";
    if (body.format === "book") delete s.format;
  });
  return Response.json({ period: story.bible?.period ?? null, art: story.art ?? 0 });
}

export async function DELETE(request: Request, { params }: Ctx) {
  const refused = refuseWrite(request);
  if (refused) return refused;
  await deleteStory((await params).id);
  return new Response(null, { status: 204 });
}
