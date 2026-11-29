import { joinRoom } from "@/lib/rooms";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const res = joinRoom(body.code, body.name, body.role);
  if (!res) return Response.json({ ok: false, error: "full" }, { status: 409 });
  return Response.json({ ok: true, ...res });
}
