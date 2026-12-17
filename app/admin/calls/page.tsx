import { isAdminKey } from "@/lib/admin-auth";
import { listCalls } from "@/lib/voice-store";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Call Log — CADD Truck Parking",
  robots: { index: false, follow: false },
};

const OUTCOME: Record<string, { label: string; missed: boolean }> = {
  connected: { label: "Answered", missed: false },
  "no-answer": { label: "Missed — nobody picked up", missed: true },
  handled: { label: "Big D handled it", missed: false },
  abandoned: { label: "Hung up before reaching anyone", missed: true },
};

const PATH: Record<string, string> = {
  operator: "Asked for a person",
  bigd: "Chose Big D",
  menu: "Left at the menu",
};

function pretty(e164: string): string {
  const d = (e164 || "").replace(/\D/g, "");
  const n = d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
  return n.length === 10 ? `(${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6)}` : e164 || "unknown";
}

function when(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-US", {
      timeZone: "America/Chicago",
      month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default async function CallsPage({
  searchParams,
}: {
  searchParams: Promise<{ key?: string }>;
}) {
  const { key } = await searchParams;
  if (!isAdminKey(key)) {
    return (
      <main className="mx-auto max-w-md px-6 py-24">
        <h1 className="text-2xl font-black uppercase text-ink">Call Log</h1>
        <p className="mt-2 text-sm text-muted">
          Open this from the admin page, or add your admin password to the URL.
        </p>
      </main>
    );
  }

  const calls = await listCalls(200);
  const missed = calls.filter((c) => OUTCOME[c.outcome]?.missed).length;
  const k = encodeURIComponent(key!);

  return (
    <main className="mx-auto max-w-7xl px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl font-black uppercase text-ink" style={{ fontFamily: "var(--font-display)" }}>
            Call Log
          </h1>
          <p className="mt-2 text-sm text-muted">
            Last {calls.length} call{calls.length === 1 ? "" : "s"} to 1-877-607-CADD
            {missed ? `, ${missed} of them missed` : ""}. Logged from the moment the
            caller hangs up, including the ones Big D handled on his own.
          </p>
        </div>
        <a href={`/admin?key=${k}`} className="rounded-lg border-2 border-line px-5 py-3 text-sm font-bold uppercase tracking-widest text-ink hover:border-red hover:text-red">
          Records
        </a>
      </div>

      <div className="mt-8 overflow-x-auto border border-line">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-surface1 text-xs uppercase tracking-wider text-muted">
              <th className="px-3 py-2">When</th>
              <th className="px-3 py-2">From</th>
              <th className="px-3 py-2">Lang</th>
              <th className="px-3 py-2">Chose</th>
              <th className="px-3 py-2">Outcome</th>
              <th className="px-3 py-2">They asked</th>
            </tr>
          </thead>
          <tbody>
            {calls.map((c) => {
              const o = OUTCOME[c.outcome] ?? { label: c.outcome, missed: false };
              return (
                <tr key={c.callSid} className="border-b border-line/50 text-ink">
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted">{when(c.at)}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-bold">
                    <a className="hover:text-red" href={`tel:${c.from}`}>{pretty(c.from)}</a>
                  </td>
                  <td className="px-3 py-2 text-xs">{c.lang === "es" ? "Spanish" : "English"}</td>
                  <td className="px-3 py-2 text-xs">{PATH[c.path] ?? c.path}</td>
                  <td className={`px-3 py-2 text-xs font-bold ${o.missed ? "text-red" : ""}`}>{o.label}</td>
                  <td className="px-3 py-2 text-xs text-muted">{c.asked || "—"}</td>
                </tr>
              );
            })}
            {!calls.length ? (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-muted">
                  No calls logged yet. Calls are recorded from the next one onward.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </main>
  );
}
