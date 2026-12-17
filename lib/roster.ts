import type { AcceptanceRecord } from "@/lib/store";

/**
 * Who is actually in the lot right now, derived from the acceptance log.
 *
 * Acceptances are append-only: one person renewing monthly leaves a trail of
 * records, and a space changes hands over time. For a contact list we want the
 * person currently holding each space, so the newest acceptance per space wins
 * and everything older is history.
 */

export interface Tenant {
  space: string;
  name: string;
  company: string;
  phone: string;
  email: string;
  vehicle: string;
  plan: string;
  term: string;
  lang: string;
  since: string;
}

/** Digits only, so (432) 555-1234 and 4325551234 are one person. */
export function phoneKey(raw: string): string {
  const d = (raw || "").replace(/\D/g, "");
  return d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
}

/** +14325551234, or null when it isn't a usable 10-digit US number. */
export function toE164(raw: string): string | null {
  const k = phoneKey(raw);
  return k.length === 10 ? `+1${k}` : null;
}

/** "A12" sorts after "A2", not before. */
function spaceOrder(a: string, b: string): number {
  const na = parseInt(a.replace(/\D/g, ""), 10);
  const nb = parseInt(b.replace(/\D/g, ""), 10);
  if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
  return a.localeCompare(b, undefined, { numeric: true });
}

function toTenant(r: AcceptanceRecord): Tenant {
  return {
    space: (r.space || "").trim(),
    name: r.name || "",
    company: r.company || "",
    phone: r.phone || "",
    email: r.email || "",
    vehicle: r.vehicle || "",
    plan: r.plan || "",
    term: r.term || "",
    lang: r.lang || "en",
    since: r.createdAt || "",
  };
}

function newestFirst(records: AcceptanceRecord[]): AcceptanceRecord[] {
  return [...records].sort((a, b) =>
    (b.createdAt || "").localeCompare(a.createdAt || ""),
  );
}

/** One tenant per occupied space, newest acceptance wins. */
export function currentTenants(records: AcceptanceRecord[]): Tenant[] {
  const bySpace = new Map<string, Tenant>();
  for (const r of newestFirst(records)) {
    const space = (r.space || "").trim();
    if (!space || bySpace.has(space)) continue;
    bySpace.set(space, toTenant(r));
  }
  return [...bySpace.values()].sort((a, b) => spaceOrder(a.space, b.space));
}

/**
 * Booked but never assigned a space. Worth reaching too — they're customers,
 * they just aren't on the map. Deduped per person, since one person may have
 * tried several times.
 */
export function unassignedTenants(records: AcceptanceRecord[]): Tenant[] {
  const seen = new Set<string>();
  const out: Tenant[] = [];
  for (const r of newestFirst(records)) {
    if ((r.space || "").trim()) continue;
    const id = phoneKey(r.phone) || (r.email || "").toLowerCase();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(toTenant(r));
  }
  return out;
}

/**
 * Contact lists for a group text or a BCC, deduped per person — somebody
 * holding three spaces should be messaged once, not three times.
 */
export function contactLists(tenants: Tenant[]): {
  phones: string[];
  emails: string[];
  spanishPhones: string[];
  noPhone: Tenant[];
} {
  const phones = new Map<string, string>();
  const spanish = new Map<string, string>();
  const emails = new Map<string, string>();
  const noPhone: Tenant[] = [];

  for (const t of tenants) {
    const e164 = toE164(t.phone);
    if (e164) {
      phones.set(e164, e164);
      if (t.lang === "es") spanish.set(e164, e164);
    } else {
      noPhone.push(t);
    }
    const em = (t.email || "").trim().toLowerCase();
    if (em.includes("@")) emails.set(em, em);
  }
  return {
    phones: [...phones.values()],
    emails: [...emails.values()],
    spanishPhones: [...spanish.values()],
    noPhone,
  };
}
