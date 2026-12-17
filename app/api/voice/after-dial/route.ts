import { NextRequest } from "next/server";
import { xml, say, PHRASES, VoiceLang } from "@/lib/voice-twiml";
import { sendCallAlert } from "@/lib/voice-alert";
import { claimAlert } from "@/lib/voice-store";

export const runtime = "nodejs";

/**
 * Runs after a transfer attempt finishes. This is where we learn whether a
 * person actually picked up, so it's where the "who called" text comes from
 * for any call that asked for a human.
 */
export async function POST(req: NextRequest) {
  const lang: VoiceLang =
    req.nextUrl.searchParams.get("lang") === "es" ? "es" : "en";
  const path = req.nextUrl.searchParams.get("path") === "bigd" ? "bigd" : "operator";

  let callSid = "";
  let from = "";
  let status = "";
  try {
    const form = await req.formData();
    callSid = String(form.get("CallSid") ?? "");
    from = String(form.get("From") ?? "");
    status = String(form.get("DialCallStatus") ?? "");
  } catch {}

  const connected = status === "completed" || status === "answered";

  if (await claimAlert(callSid)) {
    await sendCallAlert({
      callSid,
      from,
      lang,
      path,
      outcome: connected ? "connected" : "no-answer",
    });
  }

  // Someone took the call: it's over, just hang up cleanly.
  if (connected) return xml("<Hangup/>");

  // Nobody could pick up — say so rather than dropping the caller in silence.
  return xml(say(lang, PHRASES[lang].noAnswer) + "<Hangup/>");
}
