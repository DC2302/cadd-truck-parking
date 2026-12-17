import { NextResponse } from "next/server";
import { FORWARD_NUMBERS } from "@/lib/voice-prompt";
import { BUSINESS } from "@/lib/pricing";

/** Shared TwiML helpers for the phone agent. */

export type VoiceLang = "en" | "es";

/** Neural voices + speech-recognition locales per language. */
export const VOICE = {
  en: { tts: "Polly.Matthew-Neural", stt: "en-US" },
  es: { tts: "Polly.Lupe-Neural", stt: "es-MX" },
} as const;

export function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function say(lang: VoiceLang, text: string): string {
  return `<Say voice="${VOICE[lang].tts}">${esc(text)}</Say>`;
}

export function xml(body: string): NextResponse {
  return new NextResponse(
    `<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`,
    { headers: { "Content-Type": "text/xml" } },
  );
}

/** Wrap spoken content in a speech <Gather> that posts to the turn loop. */
export function gatherTurn(
  lang: VoiceLang,
  inner: string,
  attempt = 0,
): string {
  return (
    `<Gather input="speech dtmf" numDigits="1" language="${VOICE[lang].stt}" speechTimeout="auto" ` +
    `action="/api/voice/turn?lang=${lang}&amp;attempt=${attempt}" method="POST">${inner}</Gather>` +
    // caller stayed silent → re-enter the turn route to reprompt/escalate
    `<Redirect method="POST">/api/voice/turn?lang=${lang}&amp;attempt=${attempt + 1}</Redirect>`
  );
}

export const PHRASES = {
  en: {
    firstGather:
      "Alright! This is Big D, the virtual facilities officer. Ask me about rates, showers, directions, or booking a space — or say the word any time and I'll put you through to one of our folks at the lot. You can also just press zero. How can I help?",
    reprompt: "Sorry, I didn't catch that. What can I help you with? You can also press zero and I'll get you a person.",
    connecting: "You got it — connecting you to one of our folks now. Hang tight.",
    noAnswer:
      "Looks like nobody could pick up right now. Please try again in a bit, or book any time at CAD truck parking dot com. Take care!",
    menu:
      "Would you like to talk to a person, or to Big D, our virtual yard hand? For a person, press 1. For Big D — rates, showers, directions, booking — press 2.",
    menuRepeat:
      "Sorry, I didn't get that. Press 1 to talk to a person, or press 2 for Big D.",
    goodbye: "Thanks for calling CAD Truck Parking. Drive safe out there!",
    trouble:
      "I'm having a little trouble hearing you, so let me get you to a person.",
  },
  es: {
    firstGather:
      "¡Perfecto! Habla Big D, el encargado virtual del patio. Pregúntame por tarifas, regaderas, cómo llegar o cómo reservar tu espacio — o dime cuando quieras y te comunico con una persona del patio. También puedes marcar cero. ¿En qué te ayudo?",
    reprompt: "Perdón, no te escuché bien. ¿En qué te puedo ayudar? También puedes marcar cero para hablar con una persona.",
    connecting: "Claro que sí — te comunico con una persona ahora mismo. No cuelgues.",
    noAnswer:
      "Parece que nadie pudo contestar en este momento. Inténtalo de nuevo en un rato, o reserva a cualquier hora en CAD truck parking punto com. ¡Cuídate!",
    menu:
      "¿Prefieres hablar con una persona, o con Big D, el encargado virtual? Para una persona, marca uno. Para Big D — tarifas, regaderas, cómo llegar, reservaciones — marca dos.",
    menuRepeat:
      "Perdón, no entendí. Marca uno para hablar con una persona, o marca dos para Big D.",
    goodbye: "Gracias por llamar a CAD Truck Parking. ¡Buen camino!",
    trouble:
      "Me está costando escucharte, así que mejor te comunico con una persona.",
  },
} as const;

/**
 * Ring Daniel and Claudia at the same time; first to answer takes the call.
 *
 * callerId is pinned to the toll-free line so a forwarded call shows up as the
 * CADD number rather than the caller's own (Twilio passes the inbound caller ID
 * through by default, which looks like spam on our phones). The 18s timeout is
 * deliberately shorter than a typical carrier voicemail pickup, so a mailbox
 * can't "answer" the call ahead of a person.
 */
export function transferTwiml(
  lang: VoiceLang,
  line: string,
  path: "operator" | "bigd" = "operator",
): string {
  // The action hook is what tells us whether anyone actually picked up, so the
  // owners get a "nobody answered" text instead of the call vanishing. Twilio
  // skips any TwiML after <Dial> once action is set, so the no-answer apology
  // lives in that route now.
  return (
    say(lang, line) +
    `<Dial timeout="18" callerId="+${BUSINESS.phoneTollFreeDial}" ` +
    `action="/api/voice/after-dial?lang=${lang}&amp;path=${path}" method="POST">` +
    FORWARD_NUMBERS.map((n) => `<Number>${n}</Number>`).join("") +
    `</Dial>`
  );
}

/** Routing menu: a live person, or Big D. Posts to /api/voice/choose. */
export function gatherChoice(lang: VoiceLang, inner: string, attempt = 0): string {
  return (
    `<Gather input="speech dtmf" numDigits="1" language="${VOICE[lang].stt}" speechTimeout="auto" ` +
    `action="/api/voice/choose?lang=${lang}&amp;attempt=${attempt}" method="POST">${inner}</Gather>` +
    `<Redirect method="POST">/api/voice/choose?lang=${lang}&amp;attempt=${attempt + 1}</Redirect>`
  );
}
