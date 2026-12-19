import type { AcceptanceRecord } from "@/lib/store";

/**
 * The arrival packet a tenant gets once their space is paid for.
 *
 * SECRETS LIVE IN THE ENVIRONMENT, NOT HERE. This repository is public, so the
 * gate code and the wifi password are read from env vars; a section whose
 * value is unset is simply left out of the packet rather than shipped blank.
 */

const MAPS = "https://maps.google.com/?q=4500+East+County+Road+130,+Midland,+TX+79706";
// Coordinates, not the address: half the characters in a text message, and it
// drops the pin on the yard instead of letting Google guess at a county road.
const MAPS_PIN = "https://maps.google.com/?q=31.959558,-101.989633";
const ADDRESS = "4500 East County Road 130, Midland, TX 79706";
const PAYRANGE_APP = "https://payrange.com/consumers/payrange-app/";
const PAYRANGE_PLAY =
  "https://play.google.com/store/apps/details?id=com.payrange.payrange";
const PAYRANGE_SETUP = "https://payrange.com/consumers/app-faq/";

export interface PacketConfig {
  gateCode: string;
  cell: string;
  wifiSsid: string;
  wifiPassword: string;
}

export function packetConfig(): PacketConfig {
  return {
    gateCode: process.env.GATE_CODE || "",
    cell: process.env.CONTACT_CELL || "",
    wifiSsid: process.env.WIFI_SSID || "CADD Truck Parking",
    wifiPassword: process.env.WIFI_PASSWORD || "",
  };
}

/** Names the env vars that would leave a hole in the packet. */
export function packetMissing(): string[] {
  const c = packetConfig();
  const missing: string[] = [];
  if (!c.gateCode) missing.push("GATE_CODE");
  if (!c.cell) missing.push("CONTACT_CELL");
  if (!c.wifiPassword) missing.push("WIFI_PASSWORD");
  return missing;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const T = {
  en: {
    subject: (s: string) => (s ? `You're all set at CADD — space ${s}` : "You're all set at CADD Truck Parking"),
    hi: (n: string) => `${n},`,
    thanks:
      "Thank you for your business. Your space is paid and ready — here's everything you need to get in and get settled.",
    spaceLabel: "Your space",
    noSpace: "We'll assign your space when you arrive — call or text and we'll get you placed.",
    gettingHere: "Getting here",
    addressNote: "Southeast side of Midland, straight off I-20. Easy in and out with a full-length rig.",
    openMap: "Open in Google Maps",
    gate: "Gate code",
    gateNote: "Please keep this to yourself and your drivers — it's what keeps the yard secure.",
    questions: "Questions",
    cellNote: (c: string) =>
      `Call or text me directly at ${c} if anything comes up. You can also reach the lot at 1-877-607-CADD (1-877-607-2233).`,
    laundry: "Laundry & showers",
    laundryNote:
      "Our laundry and showers run on PayRange — you pay from your phone, no quarters needed.",
    steps: [
      "Install the free PayRange app on your iPhone or Android.",
      "Sign up and load money into your balance — Apple Pay, Google Pay, a card, or a bank account.",
      "Turn on Bluetooth, and make sure you have cell service or Wi-Fi. The app needs both to talk to the machine.",
      "Stand at the machine, pick its number in the app (or scan its QR code), and swipe up to pay.",
    ],
    getApp: "Get the app (iPhone or Android)",
    playStore: "Android — Google Play",
    setupSteps: "PayRange help & FAQ",
    wifi: "Wi-Fi",
    network: "Network",
    password: "Password",
    safe: "Drive safe — glad to have you with us.",
    sig: "Daniel\nCADD Truck Parking",
  },
  es: {
    subject: (s: string) => (s ? `Todo listo en CADD — espacio ${s}` : "Todo listo en CADD Truck Parking"),
    hi: (n: string) => `${n},`,
    thanks:
      "Gracias por su preferencia. Su espacio está pagado y listo — aquí tiene todo lo que necesita para entrar e instalarse.",
    spaceLabel: "Su espacio",
    noSpace: "Le asignamos su espacio al llegar — llame o mande mensaje y lo acomodamos.",
    gettingHere: "Cómo llegar",
    addressNote: "Lado sureste de Midland, derecho por la I-20. Fácil de entrar y salir con un tráiler completo.",
    openMap: "Abrir en Google Maps",
    gate: "Código del portón",
    gateNote: "Por favor guárdelo para usted y sus choferes — es lo que mantiene segura la yarda.",
    questions: "Preguntas",
    cellNote: (c: string) =>
      `Llámeme o mándeme mensaje directo al ${c} si se ofrece algo. También puede llamar al lote al 1-877-607-CADD (1-877-607-2233).`,
    laundry: "Lavandería y regaderas",
    laundryNote:
      "La lavandería y las regaderas funcionan con PayRange — usted paga desde su teléfono, sin monedas.",
    steps: [
      "Instale la aplicación gratuita PayRange en su iPhone o Android.",
      "Regístrese y cargue dinero a su saldo — Apple Pay, Google Pay, tarjeta o cuenta de banco.",
      "Active el Bluetooth y asegúrese de tener señal o Wi-Fi. La aplicación necesita ambos para comunicarse con la máquina.",
      "Párese junto a la máquina, elija su número en la aplicación (o escanee el código QR) y deslice hacia arriba para pagar.",
    ],
    getApp: "Descargar la aplicación (iPhone o Android)",
    playStore: "Android — Google Play",
    setupSteps: "Ayuda y preguntas de PayRange",
    wifi: "Wi-Fi",
    network: "Red",
    password: "Contraseña",
    safe: "Maneje con cuidado — nos da gusto tenerlo con nosotros.",
    sig: "Daniel\nCADD Truck Parking",
  },
};

export function welcomeSubject(rec: AcceptanceRecord): string {
  const t = T[rec.lang === "es" ? "es" : "en"];
  return t.subject(rec.space);
}

export function welcomeHtml(rec: AcceptanceRecord): string {
  const t = T[rec.lang === "es" ? "es" : "en"];
  const c = packetConfig();
  const first = (rec.name || "").trim().split(/\s+/)[0] || rec.name;

  const block = (title: string, body: string) =>
    `<tr><td style="padding:18px 0;border-top:1px solid #e4e4e7">
       <div style="font:700 12px/1 Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#71717a">${esc(title)}</div>
       <div style="margin-top:8px;font:400 15px/1.6 Arial,sans-serif;color:#18181b">${body}</div>
     </td></tr>`;

  const big = (v: string) =>
    `<div style="font:700 30px/1.2 Arial,sans-serif;letter-spacing:.06em;color:#b91c1c">${esc(v)}</div>`;

  const rows: string[] = [];

  rows.push(
    block(
      t.spaceLabel,
      rec.space ? big(rec.space) : `<span style="color:#71717a">${esc(t.noSpace)}</span>`,
    ),
  );

  rows.push(
    block(
      t.gettingHere,
      `<strong>${esc(ADDRESS)}</strong><br>${esc(t.addressNote)}<br>
       <a href="${MAPS}" style="display:inline-block;margin-top:10px;color:#b91c1c;font-weight:700">${esc(t.openMap)} →</a>`,
    ),
  );

  if (c.gateCode) {
    rows.push(block(t.gate, `${big(c.gateCode)}<div style="margin-top:6px;color:#71717a;font-size:13px">${esc(t.gateNote)}</div>`));
  }

  if (c.cell) {
    rows.push(block(t.questions, esc(t.cellNote(c.cell))));
  }

  rows.push(
    block(
      t.laundry,
      `${esc(t.laundryNote)}
       <ol style="margin:12px 0 0;padding-left:20px;color:#3f3f46">
         ${t.steps.map((x) => `<li style="margin:4px 0">${esc(x)}</li>`).join("")}
       </ol>
       <a href="${PAYRANGE_APP}" style="display:inline-block;margin-top:12px;margin-right:16px;color:#b91c1c;font-weight:700">${esc(t.getApp)} →</a>
       <a href="${PAYRANGE_PLAY}" style="display:inline-block;margin-top:12px;margin-right:16px;color:#b91c1c;font-weight:700">${esc(t.playStore)} →</a>
       <a href="${PAYRANGE_SETUP}" style="display:inline-block;margin-top:12px;color:#b91c1c;font-weight:700">${esc(t.setupSteps)} →</a>`,
    ),
  );

  if (c.wifiPassword) {
    rows.push(
      block(
        t.wifi,
        `${esc(t.network)}: <strong>${esc(c.wifiSsid)}</strong><br>${esc(t.password)}: <strong>${esc(c.wifiPassword)}</strong>`,
      ),
    );
  }

  // Without the charset meta, every em-dash, arrow and Spanish accent arrives
  // as mojibake in the recipient's mail client.
  return `<!doctype html><html lang="${rec.lang === "es" ? "es" : "en"}"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(welcomeSubject(rec))}</title>
</head><body style="margin:0;background:#fafafa;padding:24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e4e4e7">
  <tr><td style="padding:28px 28px 0">
    <div style="font:900 22px/1.2 Arial,sans-serif;text-transform:uppercase;color:#18181b">CADD Truck Parking</div>
    <p style="margin:20px 0 0;font:700 17px/1.5 Arial,sans-serif;color:#18181b">${esc(t.hi(first))}</p>
    <p style="margin:10px 0 0;font:400 15px/1.6 Arial,sans-serif;color:#3f3f46">${esc(t.thanks)}</p>
  </td></tr>
  <tr><td style="padding:12px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.join("")}</table></td></tr>
  <tr><td style="padding:8px 28px 28px;border-top:1px solid #e4e4e7">
    <p style="margin:18px 0 0;font:400 15px/1.6 Arial,sans-serif;color:#3f3f46">${esc(t.safe)}</p>
    <p style="margin:14px 0 0;font:700 15px/1.5 Arial,sans-serif;color:#18181b">${esc(t.sig).replace(/\n/g, "<br>")}</p>
    <p style="margin:18px 0 0;font:400 12px/1.5 Arial,sans-serif;color:#a1a1aa">
      Confirmation ${esc(rec.id)} · ${esc(ADDRESS)}
    </p>
  </td></tr>
</table></body></html>`;
}

/** The same packet squeezed into a text message. Runs a few segments; that is
 *  fine, and drivers read a text far sooner than an email. */
export function welcomeSms(rec: AcceptanceRecord): string {
  const c = packetConfig();
  const es = rec.lang === "es";
  const L: string[] = [];

  L.push(
    es
      ? `CADD Truck Parking — todo listo${rec.space ? `, espacio ${rec.space}` : ""}. ¡Gracias por su preferencia!`
      : `CADD Truck Parking — you're all set${rec.space ? `, space ${rec.space}` : ""}. Thanks for your business!`,
  );
  if (c.gateCode) L.push(es ? `Portón: ${c.gateCode}` : `Gate code: ${c.gateCode}`);
  L.push(`${ADDRESS} ${MAPS_PIN}`);
  L.push(
    es
      ? `Lavandería y regaderas con la app PayRange: ${PAYRANGE_APP}`
      : `Laundry & showers use the PayRange app: ${PAYRANGE_APP}`,
  );
  if (c.wifiPassword) {
    L.push(es ? `WiFi "${c.wifiSsid}" / ${c.wifiPassword}` : `WiFi "${c.wifiSsid}" / ${c.wifiPassword}`);
  }
  if (c.cell) {
    L.push(es ? `¿Preguntas? Llame o escriba a Daniel: ${c.cell}` : `Questions? Call or text Daniel: ${c.cell}`);
  }
  return L.join("\n");
}

export function welcomeText(rec: AcceptanceRecord): string {
  const t = T[rec.lang === "es" ? "es" : "en"];
  const c = packetConfig();
  const first = (rec.name || "").trim().split(/\s+/)[0] || rec.name;
  const L: string[] = [t.hi(first), "", t.thanks, ""];

  L.push(`${t.spaceLabel.toUpperCase()}: ${rec.space || t.noSpace}`, "");
  L.push(`${t.gettingHere.toUpperCase()}`, ADDRESS, t.addressNote, MAPS, "");
  if (c.gateCode) L.push(`${t.gate.toUpperCase()}: ${c.gateCode}`, t.gateNote, "");
  if (c.cell) L.push(`${t.questions.toUpperCase()}`, t.cellNote(c.cell), "");
  L.push(`${t.laundry.toUpperCase()}`, t.laundryNote);
  t.steps.forEach((x, i) => L.push(`  ${i + 1}. ${x}`));
  L.push(`${t.getApp}: ${PAYRANGE_APP}`, `${t.playStore}: ${PAYRANGE_PLAY}`, `${t.setupSteps}: ${PAYRANGE_SETUP}`, "");
  if (c.wifiPassword) L.push(`${t.wifi.toUpperCase()}`, `${t.network}: ${c.wifiSsid}`, `${t.password}: ${c.wifiPassword}`, "");
  L.push(t.safe, "", t.sig, "", `Confirmation ${rec.id}`);
  return L.join("\n");
}
