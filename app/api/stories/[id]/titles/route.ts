import { refuseWrite } from "@/lib/readonly";
import { titleScenes } from "@/lib/engine";

export const maxDuration = 300;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const refused = refuseWrite(request);
  if (refused) return refused;
  try {
    return Response.json({ titled: await titleScenes((await params).id) });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
