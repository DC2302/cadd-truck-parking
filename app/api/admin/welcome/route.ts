import { NextRequest, NextResponse } from "next/server";
import { isAdminKey } from "@/lib/admin-auth";
import { listAcceptances } from "@/lib/store";
import { mailFrom } from "@/lib/mail-from";
import { markWelcomeSent, welcomeSentMap } from "@/lib/welcome-store";
import {
  packetMissing,
  welcomeHtml,
  welcomeSubject,
  welcomeText,
} from "@/lib/welcome-packet";

export const dynamic = "force-dynamic";

/**
 * Sends the arrival packet for one reservation. Called from the admin table
 * once the money is actually in hand -- the system has no way to know that by
 * itself, since Zelle, Cash App and cash never touch this app, and a Square
 * payment link only records that the link was sent.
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
  if (!rec.email) {
    return NextResponse.json(
      { error: `${rec.name} has no email address on file — text them instead.` },
      { status: 422 },
    );
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Email is switched off: RESEND_API_KEY is not set in Vercel." },
      { status: 503 },
    );
  }

  // Re-sending is allowed (people lose emails), but say so plainly.
  const already = (await welcomeSentMap())[code];

  let res: Response;
  try {
    res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: mailFrom(),
        to: [rec.email],
        subject: welcomeSubject(rec),
        html: welcomeHtml(rec),
        text: welcomeText(rec),
      }),
    });
  } catch (e) {
    return NextResponse.json(
      { error: `Could not reach Resend: ${(e as Error).message}` },
      { status: 502 },
    );
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    return NextResponse.json(
      { error: `Resend refused it (${res.status}). ${detail.slice(0, 300)}` },
      { status: 502 },
    );
  }

  await markWelcomeSent(code, rec.email);

  return NextResponse.json({
    ok: true,
    sentTo: rec.email,
    resent: !!already,
    // Surfaced so a half-configured packet is obvious rather than silent.
    missing: packetMissing(),
  });
}
