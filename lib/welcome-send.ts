import type { AcceptanceRecord } from "@/lib/store";
import { mailFrom, replyTo } from "@/lib/mail-from";
import { markWelcomeSent } from "@/lib/welcome-store";
import {
  packetMissing,
  welcomeHtml,
  welcomeSms,
  welcomeSubject,
  welcomeText,
} from "@/lib/welcome-packet";

/** One place both the admin button and the Square webhook send through, so a
 *  card payer and a cash payer get exactly the same packet. Never throws:
 *  a failed channel is reported, not raised. */

export interface SendResult {
  email: "sent" | "skipped" | string;
  sms: "sent" | "skipped" | string;
  missing: string[];
  delivered: boolean;
}

function toE164(raw: string): string {
  const d = (raw || "").replace(/\D/g, "");
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d.startsWith("1")) return `+${d}`;
  return "";
}

async function viaEmail(rec: AcceptanceRecord): Promise<string> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return "skipped: RESEND_API_KEY not set";
  if (!rec.email) return "skipped: no email on file";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: mailFrom(),
        reply_to: replyTo(),
        to: [rec.email],
        subject: welcomeSubject(rec),
        html: welcomeHtml(rec),
        text: welcomeText(rec),
      }),
    });
    if (!res.ok) return `failed ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`;
    return "sent";
  } catch (e) {
    return `failed: ${(e as Error).message}`;
  }
}

async function viaSms(rec: AcceptanceRecord): Promise<string> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.ALERT_SMS_FROM;
  if (!sid || !token || !from) return "skipped: Twilio not configured";
  const to = toE164(rec.phone);
  if (!to) return `skipped: no usable phone (${rec.phone || "blank"})`;
  try {
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ To: to, From: from, Body: welcomeSms(rec) }),
      },
    );
    if (!res.ok) return `failed ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`;
    return "sent";
  } catch (e) {
    return `failed: ${(e as Error).message}`;
  }
}

export async function sendWelcomePacket(rec: AcceptanceRecord): Promise<SendResult> {
  const [email, sms] = await Promise.all([viaEmail(rec), viaSms(rec)]);
  const delivered = email === "sent" || sms === "sent";
  if (delivered) await markWelcomeSent(rec.id, rec.email || rec.phone);
  const missing = packetMissing();
  console.log(
    `welcome ${rec.id} [email:${email}] [sms:${sms}]` +
      (missing.length ? ` [unset:${missing.join(",")}]` : ""),
  );
  return { email, sms, missing, delivered };
}
