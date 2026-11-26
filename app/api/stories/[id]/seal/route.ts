import { refuseWrite } from "@/lib/readonly";
import { readStory, updateStory } from "@/lib/store";

/**
 * Close a story: drop every choice that was never written, so everything a
 * reader can pick already exists and no model has to be running.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const refused = refuseWrite(request);
  if (refused) return refused;
  const { id } = await params;
  const story = await readStory(id).catch(() => null);
  if (!story || story.status !== "ready") return Response.json({ error: "not ready" }, { status: 404 });
  let removed = 0;
  const sealed = await updateStory(id, (s) => {
    for (const node of Object.values(s.nodes)) {
      const kept = node.choices.filter((c) => c.childId && s.nodes[c.childId]);
      removed += node.choices.length - kept.length;
      node.choices = kept;
      if (!kept.length) node.ending = true;
    }
    s.sealed = true;
  });
  return Response.json({ removed, scenes: Object.keys(sealed.nodes).length });
}
