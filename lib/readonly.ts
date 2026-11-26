import { timingSafeEqual } from "node:crypto";
import { WRITABLE } from "./store";

/**
 * Gate for anything that creates or changes a story.
 *
 * A build with nowhere to write (Vercel with no Blob store) only reads. A
 * build that sets INKFORK_STUDIO_CODE also asks for that code, so strangers
 * cannot spend the studio's GPU.
 */
export function refuseWrite(request: Request): Response | null {
  if (!WRITABLE) {
    return Response.json({ error: "This copy is read-only." }, { status: 403 });
  }
  const code = process.env.INKFORK_STUDIO_CODE;
  if (code) {
    const given = Buffer.from(request.headers.get("x-inkfork-code") ?? "");
    const want = Buffer.from(code);
    if (given.length !== want.length || !timingSafeEqual(given, want)) {
      return Response.json({ error: "The studio code is missing or wrong." }, { status: 401 });
    }
  }
  return null;
}
