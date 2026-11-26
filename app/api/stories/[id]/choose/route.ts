import { choose } from "@/lib/engine";
import { parseConnection, withLlm } from "@/lib/llm";
import { refuseWrite } from "@/lib/readonly";
import { readStory } from "@/lib/store";

export const maxDuration = 300;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { nodeId, choiceId, llm } = (await request.json().catch(() => ({}))) as {
    nodeId?: string;
    choiceId?: string;
    llm?: unknown;
  };
  if (!nodeId || !choiceId) return Response.json({ error: "nodeId and choiceId are required" }, { status: 400 });

  // A scene that is already written is free to read; only new writing is gated.
  const story = await readStory(id).catch(() => null);
  const childId = story?.nodes[nodeId]?.choices.find((c) => c.id === choiceId)?.childId;
  if (childId && story?.nodes[childId]) return Response.json(story.nodes[childId]);

  const refused = refuseWrite(request);
  if (refused) return refused;
  try {
    const connection = parseConnection(llm);
    return Response.json(await withLlm(connection, () => choose(id, nodeId, choiceId)));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
