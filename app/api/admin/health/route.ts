import { NextRequest, NextResponse } from "next/server";
import { isAdminKey } from "@/lib/admin-auth";
import { listAcceptances } from "@/lib/store";
import { mailFrom } from "@/lib/mail-from";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Admin diagnostic: is anything quietly dropping reservations or notifications?
 *
 * Two questions this answers that nothing else does. Whether bookings are
 * landing somewhere durable -- without DATABASE_URL the store falls back to
 * /tmp, which Vercel wipes between deployments, so reservations would be
 * vanishing rather than merely un-emailed. And whether the notification keys
 * are present at all, since every send path returns silently when they aren't.
 *
 * Config state is open, like /api/admin/check: it names no secret and no
 * customer. Reservation figures are business data, so those need
 * ?key=<ADMIN_PASSWORD>.
 */
export async function GET(req: NextRequest) {
  const durable = !!process.env.DATABASE_URL;
  const resend = !!process.env.RESEND_API_KEY;
  const ownerEmail = !!(process.env.OWNER_EMAIL || process.env.ALERT_EMAIL);
  const twilio = !!(
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.ALERT_SMS_FROM
  );

  const sandbox = mailFrom().includes("resend.dev");

  const body: Record<string, unknown> = {
    storage: {
      backend: durable ? "neon" : "ephemeral-tmp-file",
      durable,
      warning: durable
        ? null
        : "DATABASE_URL is not set. Reservations are being written to /tmp, which is wiped on every deployment and is not shared between instances. Bookings are being LOST, not just un-emailed.",
    },
    notifications: {
      // "on" only means the key exists. Resend still refuses every recipient
      // except the account owner while the sender is the shared sandbox.
      sendingAs: mailFrom(),
      senderWarning: sandbox
        ? "Sending as Resend's shared sandbox address, so Resend will REJECT (403) any recipient except the Resend account owner. Customers will not get booking confirmations. Verify caddtruckparking.com at resend.com/domains, then set MAIL_FROM to an address on it."
        : null,
      customerBookingEmail: resend ? "on" : "OFF (RESEND_API_KEY not set)",
      ownerBookingEmail:
        resend && ownerEmail
          ? "on"
          : `OFF (${!resend ? "RESEND_API_KEY" : "OWNER_EMAIL"} not set)`,
      callAlertEmail:
        resend && ownerEmail ? "on" : "OFF (needs RESEND_API_KEY + OWNER_EMAIL)",
      callAlertSms: twilio
        ? "on"
        : "OFF (needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, ALERT_SMS_FROM)",
    },
  };

  if (!isAdminKey(req.nextUrl.searchParams.get("key") || "")) {
    body.reservations = "Add ?key=<ADMIN_PASSWORD> to include reservation figures.";
    return NextResponse.json(body, { headers: { "cache-control": "no-store" } });
  }

  try {
    const all = await listAcceptances();
    const dates = all
      .map((r) => r.createdAt)
      .filter(Boolean)
      .sort();
    const withEmail = all.filter((r) => r.email).length;
    body.reservations = {
      total: all.length,
      gaveAnEmailAddress: withEmail,
      // Nothing has been emailed while RESEND_API_KEY is unset.
      neverReceivedConfirmation: resend ? 0 : withEmail,
      earliest: dates[0] ?? null,
      latest: dates[dates.length - 1] ?? null,
      note: durable
        ? null
        : "This count comes from the current /tmp file only. Anything booked before the last deployment is already gone.",
    };
  } catch (e) {
    body.reservations = { error: String(e) };
  }

  return NextResponse.json(body, { headers: { "cache-control": "no-store" } });
}
