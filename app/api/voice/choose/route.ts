import { NextRequest } from "next/server";
import {
  xml,
  say,
  gatherTurn,
  gatherChoice,
  transferTwiml,
  PHRASES,
  VoiceLang,
} from "@/lib/voice-twiml";

export const runtime = "nodejs";

/** Spoken ways of picking each branch, so callers needn't use the keypad. */
const PICKS = {
  en: {
    human: /\b(one|1|person|human|someone|somebody|anyone|anybody|representative|rep|operator|agent|manager|owner|office|staff|live)\b|\btalk to\b|\bspeak (to|with)\b/i,
    bot: /\b(two|2|big ?d|assistant|robot|questions?|rates?|price|book)\b/i,
  },
  es: {
    human: /\b(uno|1|persona|humano|alguien|representante|operador[a]?|encargad[oa]|gerente|dueñ[oa]|oficina)\b|\bhablar con\b/i,
    bot: /\b(dos|2|big ?d|asistente|robot|pregunta[sr]?|tarifas?|precio|reserva[r]?)\b/i,
  },
} as const;

/**
 * The caller has picked a language; now they pick who handles the call.
 * A person is always one keypress away, and silence lands on a person too —
 * nobody should get stuck talking to the bot because they didn't know better.
 */
export async function POST(req: NextRequest) {
  const lang: VoiceLang =
    req.nextUrl.searchParams.get("lang") === "es" ? "es" : "en";
  const attempt = parseInt(req.nextUrl.searchParams.get("attempt") ?? "0") || 0;
  const p = PHRASES[lang];

  let digits = "";
  let speech = "";
  try {
    const form = await req.formData();
    digits = String(form.get("Digits") ?? "").trim();
    speech = String(form.get("SpeechResult") ?? "").trim();
  } catch {}

  // A live person.
  if (digits === "1" || digits === "0" || (speech && PICKS[lang].human.test(speech))) {
    return xml(transferTwiml(lang, p.connecting));
  }

  // Big D.
  if (digits === "2" || (speech && PICKS[lang].bot.test(speech))) {
    return xml(gatherTurn(lang, say(lang, p.firstGather)));
  }

  // Unclear: ask once more, then send them to a person rather than the bot.
  if (attempt >= 1) return xml(transferTwiml(lang, p.connecting));
  return xml(gatherChoice(lang, say(lang, p.menuRepeat), attempt));
}
