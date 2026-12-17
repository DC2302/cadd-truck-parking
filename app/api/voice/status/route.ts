import { NextRequest } from "next/server";
import { sendCallAlert } from "@/lib/voice-alert";
import { claimAlert, getVoiceSession } from "@/lib/voice-store";

export const runtime = "nodejs";

/**
 * Twilio's end-of-call hook, set as the number's "call status changes" URL.
 *
 * This is the only thing that sees the calls nobody ever hears about: the
 * caller who talked to Big D and hung up, and the one who bailed at the menu.
 * Transfers are normally claimed by /api/voice/after-dial first, so this only
 * reports what that route didn't.
 */
export async function POST(req: NextRequest) {
  let callSid = "";
  let from = "";
  let status = "";
  try {
    const form = await req.formData();
    callSid = String(form.get("CallSid") ?? "");
    from = String(form.get("From") ?? "");
    status = String(form.get("CallStatus") ?? "");
  } catch {}

  if (status !== "completed" && status !== "no-answer" && status !== "failed") {
    return new Response(null, { status: 204 }); // ringing/in-progress: nothing to report yet
  }

  if (await claimAlert(callSid)) {
    // Did they actually get as far as talking to Big D?
    let spoke = false;
    try {
      spoke = (await getVoiceSession(callSid)).length > 0;
    } catch {}
    await sendCallAlert({
      callSid,
      from,
      lang: "en",
      path: spoke ? "bigd" : "menu",
      outcome: spoke ? "handled" : "abandoned",
    });
  }

  return new Response(null, { status: 204 });
}
