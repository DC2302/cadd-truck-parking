import { promises as fs } from "fs";
import path from "path";

/** Which tenants have already had the arrival packet, so nobody gets it twice
 *  and the admin table can show what's gone out. Neon when DATABASE_URL is
 *  set, else a local JSON file. Never throws. */

const FILE_PATH = process.env.VERCEL
  ? path.join("/tmp", "welcome-sent.json")
  : path.join(process.cwd(), "data", "welcome-sent.json");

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
    CREATE TABLE IF NOT EXISTS welcome_sent (
      code TEXT PRIMARY KEY,
      sent_at TEXT NOT NULL,
      sent_to TEXT NOT NULL DEFAULT ''
    )
  `;
  ready = true;
}

async function readFileMap(): Promise<Record<string, string>> {
  try {
    return JSON.parse(await fs.readFile(FILE_PATH, "utf8"));
  } catch {
    return {};
  }
}

/** Records that the packet went out. Returns false only on a storage error. */
export async function markWelcomeSent(code: string, to: string): Promise<boolean> {
  const at = new Date().toISOString();
  try {
    if (useDb()) {
      await ensureTable();
      const sql = await dbSql();
      await sql`
        INSERT INTO welcome_sent (code, sent_at, sent_to)
        VALUES (${code}, ${at}, ${to})
        ON CONFLICT (code) DO UPDATE SET sent_at = ${at}, sent_to = ${to}
      `;
      return true;
    }
    const map = await readFileMap();
    map[code] = at;
    await fs.mkdir(path.dirname(FILE_PATH), { recursive: true });
    await fs.writeFile(FILE_PATH, JSON.stringify(map), "utf8");
    return true;
  } catch (e) {
    console.error("markWelcomeSent failed:", e);
    return false;
  }
}

/** code -> ISO timestamp, for the admin table. */
export async function welcomeSentMap(): Promise<Record<string, string>> {
  try {
    if (useDb()) {
      await ensureTable();
      const sql = await dbSql();
      const rows = (await sql`SELECT code, sent_at FROM welcome_sent`) as {
        code: string;
        sent_at: string;
      }[];
      return Object.fromEntries(rows.map((r) => [r.code, r.sent_at]));
    }
    return await readFileMap();
  } catch (e) {
    console.error("welcomeSentMap failed:", e);
    return {};
  }
}
