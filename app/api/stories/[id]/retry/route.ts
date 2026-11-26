import { parseConnection, withLlm, type LlmConnection } from "@/lib/llm";
import { refuseWrite } from "@/lib/readonly";
import { after } from "next/server";
import { buildStory } from "@/lib/engine";
import { readStory, updateStory } from "@/lib/store";

export const maxDuration = 300;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const refused = refuseWrite(request);
  if (refused) return refused;
  const body = (await request.json().catch(() => ({}))) as { llm?: unknown };
  let llm: LlmConnection | undefined;
  try {
    llm = parseConnection(body.llm);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
  const { id } = await params;
  const story = await readStory(id).catch(() => null);
  if (!story) return Response.json({ error: "not found" }, { status: 404 });
  if (story.status === "ready") return Response.json({ id });
  await updateStory(id, (s) => {
    s.status = "working";
    s.progress = "Queued";
    delete s.error;
  });
  after(() => withLlm(llm, () => buildStory(id)));
  return Response.json({ id });
}
