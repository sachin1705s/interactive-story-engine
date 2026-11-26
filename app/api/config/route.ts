import { hasDefaultModel } from "@/lib/llm";
import { WRITABLE } from "@/lib/store";

export const dynamic = "force-dynamic";

/** What this copy of Inkfork can do, so the page shows the right form. */
export function GET() {
  return Response.json({
    canCreate: WRITABLE && !!process.env.INKFORK_IMAGE_URL,
    needsCode: !!process.env.INKFORK_STUDIO_CODE,
    needsModel: !hasDefaultModel(),
  });
}
