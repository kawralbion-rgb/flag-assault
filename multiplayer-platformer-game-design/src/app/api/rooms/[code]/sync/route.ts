import { syncRoom } from "@/lib/rooms";
import type { SyncRequest } from "@/game/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const { code } = await ctx.params;
  const body = (await req.json().catch(() => null)) as SyncRequest | null;
  if (!body || typeof body.pid !== "string") return Response.json({ ok: false }, { status: 400 });
  const res = syncRoom(code, body);
  if (!res) return Response.json({ ok: false }, { status: 404 });
  return Response.json(res);
}
