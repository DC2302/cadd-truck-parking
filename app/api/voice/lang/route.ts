import { NextRequest } from "next/server";
import { xml, say, gatherChoice, PHRASES, VoiceLang } from "@/lib/voice-twiml";

export const runtime = "nodejs";

/** Reads the language choice, then asks who should take the call. */
export async function POST(req: NextRequest) {
  let digits = "";
  let speech = "";
  try {
    const form = await req.formData();
    digits = String(form.get("Digits") ?? "");
    speech = String(form.get("SpeechResult") ?? "").toLowerCase();
  } catch {}

  const lang: VoiceLang =
    digits === "2" || /espa|spanish/.test(speech) ? "es" : "en";

  return xml(gatherChoice(lang, say(lang, PHRASES[lang].menu)));
}
