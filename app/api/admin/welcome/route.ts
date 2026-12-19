import { NextRequest, NextResponse } from "next/server";
import { isAdminKey } from "@/lib/admin-auth";
import { listAcceptances } from "@/lib/store";
import { welcomeSentMap } from "@/lib/welcome-store";
import { sendWelcomePacket } from "@/lib/welcome-send";

export const dynamic = "force-dynamic";

/**
 * Sends the arrival packet for one reservation by hand. Square card payers are
 * handled automatically by /api/square/webhook; this covers Zelle, Cash App,
 * cash and check, which never touch this app, and re-sends for anyone who
 * lost the first one.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}) as Record<string, unknown>);
  const key = typeof body.key === "string" ? body.key : "";
  const code = typeof body.code === "string" ? body.code.trim() : "";

  if (!isAdminKey(key)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }
  if (!code) {
    return NextResponse.json({ error: "No confirmation code given." }, { status: 400 });
  }

  const rec = (await listAcceptances()).find((r) => r.id === code);
  if (!rec) {
    return NextResponse.json({ error: `No reservation ${code}.` }, { status: 404 });
  }

  const already = (await welcomeSentMap())[code];
  const out = await sendWelcomePacket(rec);

  if (!out.delivered) {
    return NextResponse.json(
      { error: `Nothing went out. Email: ${out.email}. Text: ${out.sms}.`, ...out },
      { status: 502 },
    );
  }

  return NextResponse.json({ ok: true, resent: !!already, ...out });
}
