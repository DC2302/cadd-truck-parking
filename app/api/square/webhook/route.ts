import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { listAcceptances } from "@/lib/store";
import { welcomeSentMap } from "@/lib/welcome-store";
import { sendWelcomePacket } from "@/lib/welcome-send";

export const dynamic = "force-dynamic";

/**
 * Square tells us a card payment actually completed, and the payer gets the
 * arrival packet without anyone pressing anything.
 *
 * Only Square card payments reach here. Zelle, Cash App, cash and check never
 * touch Square, so those still go out from the button in /admin.
 */

/** Square signs the notification URL concatenated with the raw body. */
function signatureOk(rawBody: string, header: string | null): boolean {
  const key = process.env.SQUARE_WEBHOOK_SIGNATURE_KEY;
  if (!key || !header) return false;
  const url =
    process.env.SQUARE_WEBHOOK_URL ||
    `${process.env.NEXT_PUBLIC_SITE_URL || ""}/api/square/webhook`;
  const expected = crypto
    .createHmac("sha256", key)
    .update(url + rawBody)
    .digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(header);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * The confirmation code is written into the payment link's name and note, but
 * which field carries it back depends on the event shape, so scan the whole
 * payload rather than betting on one path.
 */
function findCode(raw: string): string | null {
  const m = raw.match(/CADD-[A-HJ-NP-Z2-9]{6}/);
  return m ? m[0] : null;
}

export async function POST(req: NextRequest) {
  const raw = await req.text();

  if (!signatureOk(raw, req.headers.get("x-square-hmacsha256-signature"))) {
    console.warn("square webhook: bad or missing signature");
    // 403, not 401: Square retries on 5xx, and a wrong key would retry forever.
    return NextResponse.json({ error: "Bad signature." }, { status: 403 });
  }

  let evt: { type?: string; data?: { object?: { payment?: { status?: string } } } };
  try {
    evt = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad JSON." }, { status: 400 });
  }

  const status = evt.data?.object?.payment?.status;
  if (status !== "COMPLETED") {
    // Pending, failed and every other event: acknowledge so Square stops.
    return NextResponse.json({ ok: true, ignored: `${evt.type}/${status}` });
  }

  const code = findCode(raw);
  if (!code) {
    console.warn("square webhook: completed payment with no CADD code in payload");
    return NextResponse.json({ ok: true, ignored: "no confirmation code" });
  }

  const rec = (await listAcceptances()).find((r) => r.id === code);
  if (!rec) {
    console.warn(`square webhook: payment for unknown reservation ${code}`);
    return NextResponse.json({ ok: true, ignored: `unknown ${code}` });
  }

  // Square retries, and a payer should not get the packet twice.
  if ((await welcomeSentMap())[code]) {
    return NextResponse.json({ ok: true, ignored: `${code} already sent` });
  }

  const out = await sendWelcomePacket(rec);
  console.log(`square webhook: paid ${code} -> packet ${out.delivered ? "sent" : "FAILED"}`);
  // Always 200: a mail failure is ours to fix, not something to make Square retry.
  return NextResponse.json({ ok: true, code, ...out });
}
