import { refuseWrite } from "@/lib/readonly";
import { readStory, updateStory } from "@/lib/store";

type Body = { title?: string; pages?: string[]; choices?: { id: string; label: string }[] };

/**
 * Edit one scene by hand from the canvas: its title, the words of each page and
 * the labels of its choices. Pictures and their prompts are left as they are,
 * and so is the shape of the story: no page, choice or scene is added or removed.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; nodeId: string }> }) {
  const refused = refuseWrite(request);
  if (refused) return refused;
  const { id, nodeId } = await params;
  const body = (await request.json().catch(() => ({}))) as Body;
  const story = await readStory(id).catch(() => null);
  const node = story?.nodes[nodeId];
  if (!story || !node) return Response.json({ error: "not found" }, { status: 404 });
  // Editing a published story would turn it into a working copy whose pictures are drawn on request.
  if (story.published || story.format === "inquiry") return Response.json({ error: "This story cannot be edited here." }, { status: 409 });
  const count = node.pages?.length ?? 1;
  const pages = body.pages?.map((t) => String(t).trim());
  if (pages && (pages.length !== count || pages.some((t) => !t))) {
    return Response.json({ error: `This scene has ${count} page(s); send that many, none empty.` }, { status: 400 });
  }
  const labels = new Map((body.choices ?? []).map((c) => [c.id, String(c.label).trim().slice(0, 120)]));
  const saved = await updateStory(id, (s) => {
    const n = s.nodes[nodeId];
    if (typeof body.title === "string" && body.title.trim()) n.title = body.title.trim().slice(0, 80);
    if (pages) {
      if (n.pages?.length) n.pages = n.pages.map((p, i) => ({ ...p, text: pages[i] }));
      n.text = pages.join("\n\n");
    }
    for (const c of n.choices) {
      const label = labels.get(c.id);
      if (!label) continue;
      c.label = label;
      // A scene shows the choice that led to it; keep that in step where this scene is the one it names.
      const child = c.childId ? s.nodes[c.childId] : undefined;
      if (child && child.parentId === n.id) child.via = label;
    }
  });
  return Response.json(saved.nodes[nodeId]);
}
