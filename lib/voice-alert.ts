import { FORWARD_NUMBERS } from "@/lib/voice-prompt";
import { mailFrom, replyTo } from "@/lib/mail-from";
import { getVoiceSession, logCall } from "@/lib/voice-store";

/**
 * "Who called" alerts for the phone agent.
 *
 * Every call is worth knowing about, including the ones Big D handled on his
 * own and the ones that hung up — those were invisible before. Nothing in here
 * is allowed to throw: an alert failing must never break a live call.
 */

export type CallPath = "operator" | "bigd" | "menu";
export type CallOutcome = "connected" | "no-answer" | "handled" | "abandoned";

export interface CallAlert {
  callSid: string;
  from: string;
  lang: "en" | "es";
  path: CallPath;
  outcome: CallOutcome;
}

/** (432) 555-1234 reads better on a phone than +14325551234. */
function prettyPhone(e164: string): string {
  const d = (e164 || "").replace(/\D/g, "");
  const n = d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
  return n.length === 10
    ? `(${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6)}`
    : e164 || "unknown number";
}

function centralTime(): string {
  return new Date().toLocaleString("en-US", {
    timeZone: "America/Chicago",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const OUTCOME_LINE: Record<CallOutcome, string> = {
  connected: "Someone picked up.",
  "no-answer": "NOBODY PICKED UP — worth a call back.",
  handled: "Big D handled it; they never asked for a person.",
  abandoned: "They hung up before reaching anyone.",
};

const PATH_LINE: Record<CallPath, string> = {
  operator: "Asked for a person",
  bigd: "Chose Big D",
  menu: "Hung up at the menu",
};

/** What the caller actually wanted, pulled from their side of the transcript. */
async function askedSummary(callSid: string): Promise<string> {
  try {
    const msgs = await getVoiceSession(callSid);
    const asked = msgs
      .filter((m) => m.role === "user")
      .map((m) => m.content.trim())
      .filter(Boolean);
    return asked.slice(0, 3).join(" / ").slice(0, 300);
  } catch {
    return "";
  }
}

export function buildAlertBody(a: CallAlert, asked: string): string {
  return (
    `CADD call — ${centralTime()}\n` +
    `From ${prettyPhone(a.from)}${a.lang === "es" ? " (Spanish)" : ""}\n` +
    `${PATH_LINE[a.path]}. ${OUTCOME_LINE[a.outcome]}` +
    (asked ? `\nThey asked: ${asked}` : "")
  );
}

/** Twilio REST send. Needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, ALERT_SMS_FROM. */
async function sendSms(body: string): Promise<number> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.ALERT_SMS_FROM;
  if (!sid || !token || !from) return 0;

  const to = (process.env.ALERT_SMS_TO || FORWARD_NUMBERS.join(","))
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean);

  const auth = Buffer.from(`${sid}:${token}`).toString("base64");
  let sent = 0;
  await Promise.all(
    to.map(async (num) => {
      try {
        const res = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
          {
            method: "POST",
            headers: {
              Authorization: `Basic ${auth}`,
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: new URLSearchParams({ To: num, From: from, Body: body }),
          },
        );
        if (res.ok) sent++;
        else console.error("voice-alert sms", num, res.status, await res.text());
      } catch (e) {
        console.error("voice-alert sms threw", num, e);
      }
    }),
  );
  return sent;
}

/** Resend email, reusing the key the booking flow already uses. */
async function sendEmail(body: string, subject: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.ALERT_EMAIL || process.env.OWNER_EMAIL;
  if (!key || !to) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: mailFrom(),
        reply_to: replyTo(),
        to: to.split(",").map((e) => e.trim()),
        subject,
        text: body,
      }),
    });
    if (!res.ok) console.error("voice-alert email", res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error("voice-alert email threw", e);
    return false;
  }
}

/** Which channels can't run, and exactly what's missing, for the log. */
function missingConfig(): string[] {
  const miss: string[] = [];
  if (!process.env.TWILIO_ACCOUNT_SID) miss.push("TWILIO_ACCOUNT_SID");
  if (!process.env.TWILIO_AUTH_TOKEN) miss.push("TWILIO_AUTH_TOKEN");
  if (!process.env.ALERT_SMS_FROM) miss.push("ALERT_SMS_FROM");
  if (!process.env.RESEND_API_KEY) miss.push("RESEND_API_KEY");
  if (!process.env.ALERT_EMAIL && !process.env.OWNER_EMAIL)
    miss.push("ALERT_EMAIL|OWNER_EMAIL");
  return miss;
}

/** Fire the alert on every channel that's configured. Never throws. */
export async function sendCallAlert(a: CallAlert): Promise<void> {
  try {
    const asked = await askedSummary(a.callSid);
    const body = buildAlertBody(a, asked);

    // Write the log first: the record is what survives, alerts are best-effort.
    await logCall({
      callSid: a.callSid,
      from: a.from,
      lang: a.lang,
      path: a.path,
      outcome: a.outcome,
      asked,
      at: new Date().toISOString(),
    });
    const subject =
      a.outcome === "no-answer" || a.outcome === "abandoned"
        ? `Missed call — ${prettyPhone(a.from)}`
        : `Call — ${prettyPhone(a.from)}`;
    const [sms, email] = await Promise.all([sendSms(body), sendEmail(body, subject)]);
    // Always leave a trace in the server log, even with no channel configured,
    // and name anything unset so the gap is obvious from the logs alone.
    const miss = missingConfig();
    console.log(
      `voice-alert [sms:${sms} email:${email}` +
        (miss.length ? ` missing:${miss.join(",")}` : "") +
        `] ${body.replace(/\n/g, " | ")}`,
    );
  } catch (e) {
    console.error("voice-alert failed", e);
  }
}
