import { panel } from "@/lib/images";

export const maxDuration = 300;

export async function GET(_: Request, { params }: { params: Promise<{ id: string; nodeId: string }> }) {
  const { id, nodeId } = await params;
  try {
    // A "~<n>" tail only tells browsers the pictures were redrawn; it is not part of the key.
    const png = await panel(id, nodeId.replace(/~\d+$/, ""));
    return new Response(new Uint8Array(png), {
      headers: { "content-type": "image/png", "cache-control": "private, max-age=31536000, immutable" },
    });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
