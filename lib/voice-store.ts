import { promises as fs } from "fs";
import path from "path";

/** Per-call conversation memory for the phone agent, keyed by Twilio
 *  CallSid. Neon when DATABASE_URL is set, else a local JSON file. */

export interface VoiceMsg {
  role: "user" | "assistant";
  content: string;
}

const FILE_PATH = process.env.VERCEL
  ? path.join("/tmp", "voice-sessions.json")
  : path.join(process.cwd(), "data", "voice-sessions.json");

function useDb(): boolean {
  return !!process.env.DATABASE_URL;
}

async function dbSql() {
  const { neon } = await import("@neondatabase/serverless");
  return neon(process.env.DATABASE_URL!);
}

let ready = false;
async function ensureTable() {
  if (ready) return;
  const sql = await dbSql();
  await sql`
    CREATE TABLE IF NOT EXISTS voice_sessions (
      call_sid TEXT PRIMARY KEY,
      messages JSONB NOT NULL DEFAULT '[]',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS voice_calls (
      call_sid TEXT PRIMARY KEY,
      from_number TEXT NOT NULL DEFAULT '',
      lang TEXT NOT NULL DEFAULT 'en',
      path TEXT NOT NULL DEFAULT '',
      outcome TEXT NOT NULL DEFAULT '',
      asked TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await sql`
    CREATE TABLE IF NOT EXISTS voice_alerts (
      call_sid TEXT PRIMARY KEY,
      alerted_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  ready = true;
}

const ALERT_FILE = process.env.VERCEL
  ? path.join("/tmp", "voice-alerts.json")
  : path.join(process.cwd(), "data", "voice-alerts.json");

/**
 * Claim the single alert for a call. Returns true only for the first caller,
 * so the dial hook and the end-of-call hook can both fire without the owners
 * getting the same call texted to them twice.
 */
export async function claimAlert(callSid: string): Promise<boolean> {
  if (!callSid) return true;
  if (useDb()) {
    await ensureTable();
    const sql = await dbSql();
    const rows = await sql`INSERT INTO voice_alerts (call_sid) VALUES (${callSid})
      ON CONFLICT (call_sid) DO NOTHING RETURNING call_sid`;
    return rows.length > 0;
  }
  let data: Record<string, number> = {};
  try {
    data = JSON.parse(await fs.readFile(ALERT_FILE, "utf8"));
  } catch {}
  if (data[callSid]) return false;
  data[callSid] = Date.now();
  await fs.mkdir(path.dirname(ALERT_FILE), { recursive: true });
  await fs.writeFile(ALERT_FILE, JSON.stringify(data));
  return true;
}

export async function getVoiceSession(callSid: string): Promise<VoiceMsg[]> {
  if (useDb()) {
    await ensureTable();
    const sql = await dbSql();
    const rows = await sql`SELECT messages FROM voice_sessions WHERE call_sid = ${callSid}`;
    return (rows[0]?.messages as VoiceMsg[]) ?? [];
  }
  try {
    const data = JSON.parse(await fs.readFile(FILE_PATH, "utf8"));
    return data[callSid] ?? [];
  } catch {
    return [];
  }
}

export async function saveVoiceSession(
  callSid: string,
  messages: VoiceMsg[],
): Promise<void> {
  const trimmed = messages.slice(-16); // keep calls cheap
  if (useDb()) {
    await ensureTable();
    const sql = await dbSql();
    await sql`INSERT INTO voice_sessions (call_sid, messages, updated_at)
      VALUES (${callSid}, ${JSON.stringify(trimmed)}, now())
      ON CONFLICT (call_sid) DO UPDATE SET messages = ${JSON.stringify(trimmed)}, updated_at = now()`;
    return;
  }
  let data: Record<string, VoiceMsg[]> = {};
  try {
    data = JSON.parse(await fs.readFile(FILE_PATH, "utf8"));
  } catch {}
  data[callSid] = trimmed;
  await fs.mkdir(path.dirname(FILE_PATH), { recursive: true });
  await fs.writeFile(FILE_PATH, JSON.stringify(data));
}

export interface CallLogEntry {
  callSid: string;
  from: string;
  lang: string;
  path: string;
  outcome: string;
  asked: string;
  at: string;
}

const CALLS_FILE = process.env.VERCEL
  ? path.join("/tmp", "voice-calls.json")
  : path.join(process.cwd(), "data", "voice-calls.json");

/** Record a finished call. Never throws: logging must not break a call. */
export async function logCall(e: CallLogEntry): Promise<void> {
  try {
    if (useDb()) {
      await ensureTable();
      const sql = await dbSql();
      await sql`INSERT INTO voice_calls (call_sid, from_number, lang, path, outcome, asked)
        VALUES (${e.callSid}, ${e.from}, ${e.lang}, ${e.path}, ${e.outcome}, ${e.asked})
        ON CONFLICT (call_sid) DO UPDATE SET outcome = ${e.outcome}, asked = ${e.asked}`;
      return;
    }
    let data: CallLogEntry[] = [];
    try {
      data = JSON.parse(await fs.readFile(CALLS_FILE, "utf8"));
    } catch {}
    data.unshift(e);
    await fs.mkdir(path.dirname(CALLS_FILE), { recursive: true });
    await fs.writeFile(CALLS_FILE, JSON.stringify(data.slice(0, 500)));
  } catch (err) {
    console.error("logCall failed", err);
  }
}

/** Most recent calls first. */
export async function listCalls(limit = 200): Promise<CallLogEntry[]> {
  if (useDb()) {
    await ensureTable();
    const sql = await dbSql();
    const rows = await sql`SELECT call_sid, from_number, lang, path, outcome, asked, created_at
      FROM voice_calls ORDER BY created_at DESC LIMIT ${limit}`;
    return rows.map((r: Record<string, unknown>) => ({
      callSid: String(r.call_sid),
      from: String(r.from_number ?? ""),
      lang: String(r.lang ?? "en"),
      path: String(r.path ?? ""),
      outcome: String(r.outcome ?? ""),
      asked: String(r.asked ?? ""),
      at: new Date(String(r.created_at)).toISOString(),
    }));
  }
  try {
    const data = JSON.parse(await fs.readFile(CALLS_FILE, "utf8"));
    return (data as CallLogEntry[]).slice(0, limit);
  } catch {
    return [];
  }
}
