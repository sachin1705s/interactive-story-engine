import { expandNode } from "@/lib/engine";
import { parseConnection, withLlm } from "@/lib/llm";
import { refuseWrite } from "@/lib/readonly";

export const maxDuration = 300;

/** Retell one scene over several pages. Used by scripts/expand.mjs on stories written before pages existed. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const refused = refuseWrite(request);
  if (refused) return refused;
  const { id } = await params;
  const { nodeId, llm } = (await request.json().catch(() => ({}))) as { nodeId?: string; llm?: unknown };
  if (!nodeId) return Response.json({ error: "nodeId is required" }, { status: 400 });
  try {
    return Response.json(await withLlm(parseConnection(llm), () => expandNode(id, nodeId)));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
