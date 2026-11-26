import { toNcp, validateNcp } from "@/lib/ncp";
import { readStory } from "@/lib/store";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const story = await readStory((await params).id).catch(() => null);
  if (!story || story.status !== "ready") return Response.json({ error: "not ready" }, { status: 404 });
  const doc = toNcp(story);
  const errors = validateNcp(doc);
  if (errors.length) return Response.json({ error: "export failed NCP validation", errors }, { status: 500 });
  return new Response(JSON.stringify(doc, null, 2), {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="${story.id}.ncp.json"`,
    },
  });
}
