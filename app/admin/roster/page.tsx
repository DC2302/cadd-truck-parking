import { listAcceptances } from "@/lib/store";
import { isAdminKey } from "@/lib/admin-auth";
import { currentTenants, unassignedTenants, contactLists, Tenant } from "@/lib/roster";
import CopyButton from "@/components/CopyButton";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Lot Roster — CADD Truck Parking",
  robots: { index: false, follow: false },
};

function Row({ t }: { t: Tenant }) {
  return (
    <tr className="border-b border-line/50 text-ink">
      <td className="px-3 py-2 font-bold">{t.space || "—"}</td>
      <td className="px-3 py-2">
        {t.name || "—"}
        {t.company ? <span className="block text-xs text-muted">{t.company}</span> : null}
      </td>
      <td className="px-3 py-2">
        {t.phone ? <a className="hover:text-red" href={`tel:${t.phone}`}>{t.phone}</a> : <span className="text-muted">no phone</span>}
      </td>
      <td className="px-3 py-2">
        {t.email ? <a className="hover:text-red" href={`mailto:${t.email}`}>{t.email}</a> : <span className="text-muted">no email</span>}
      </td>
      <td className="px-3 py-2 text-xs text-muted">{t.vehicle || "—"}</td>
      <td className="px-3 py-2 text-xs">{t.plan} {t.term}</td>
      <td className="px-3 py-2 text-xs">{t.lang === "es" ? "Spanish" : "English"}</td>
      <td className="px-3 py-2 text-xs text-muted">{(t.since || "").slice(0, 10)}</td>
    </tr>
  );
}

export default async function RosterPage({
  searchParams,
}: {
  searchParams: Promise<{ key?: string }>;
}) {
  const { key } = await searchParams;
  if (!isAdminKey(key)) {
    return (
      <main className="mx-auto max-w-md px-6 py-24">
        <h1 className="text-2xl font-black uppercase text-ink">Lot Roster</h1>
        <p className="mt-2 text-sm text-muted">
          Open this from the admin page, or add your admin password to the URL.
        </p>
      </main>
    );
  }

  const records = await listAcceptances();
  const tenants = currentTenants(records);
  const unassigned = unassignedTenants(records);
  const all = [...tenants, ...unassigned];
  const c = contactLists(all);
  const occupied = contactLists(tenants);
  const k = encodeURIComponent(key!);

  return (
    <main className="mx-auto max-w-7xl px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl font-black uppercase text-ink" style={{ fontFamily: "var(--font-display)" }}>
            Lot Roster
          </h1>
          <p className="mt-2 text-sm text-muted">
            {tenants.length} space{tenants.length === 1 ? "" : "s"} occupied
            {unassigned.length ? `, plus ${unassigned.length} customer${unassigned.length === 1 ? "" : "s"} with no space assigned` : ""}.
            One person per space, newest acceptance wins.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={`/admin?key=${k}`} className="rounded-lg border-2 border-line px-5 py-3 text-sm font-bold uppercase tracking-widest text-ink hover:border-red hover:text-red">
            Records
          </a>
          <a href={`/api/admin/roster?key=${k}&format=csv&include=all`} className="bg-redsolid px-5 py-3 text-sm font-bold uppercase tracking-widest text-white hover:bg-reddeep">
            Download CSV
          </a>
        </div>
      </div>

      <section className="mt-8 border border-line bg-surface1 p-5">
        <h2 className="text-xs font-bold uppercase tracking-widest text-muted">
          Copy a list — paste into a group text or the BCC line
        </h2>
        <div className="mt-3 flex flex-wrap gap-3">
          <CopyButton label="Phones, in the lot" count={occupied.phones.length} value={occupied.phones.join(", ")} />
          <CopyButton label="Phones, everyone" count={c.phones.length} value={c.phones.join(", ")} />
          <CopyButton label="Spanish phones" count={c.spanishPhones.length} value={c.spanishPhones.join(", ")} />
          <CopyButton label="Emails, in the lot" count={occupied.emails.length} value={occupied.emails.join(", ")} />
          <CopyButton label="Emails, everyone" count={c.emails.length} value={c.emails.join(", ")} />
        </div>
        {c.noPhone.length ? (
          <p className="mt-3 text-xs text-muted">
            No usable phone number for {c.noPhone.map((t) => t.name || t.space).join(", ")} — reach them by email.
          </p>
        ) : null}
        <p className="mt-4 border-t border-line/60 pt-3 text-xs text-muted">
          Notices about the lot — a pad repair, a gate outage, a rate change — are fine to send to
          customers. Promotional texts are a different thing legally and need prior written consent,
          so keep marketing to email unless someone opted in. Use BCC for email so addresses stay private.
        </p>
      </section>

      <div className="mt-8 overflow-x-auto border border-line">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-surface1 text-xs uppercase tracking-wider text-muted">
              <th className="px-3 py-2">Space</th>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Phone</th>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Vehicle</th>
              <th className="px-3 py-2">Plan</th>
              <th className="px-3 py-2">Lang</th>
              <th className="px-3 py-2">Since</th>
            </tr>
          </thead>
          <tbody>
            {tenants.map((t) => <Row key={`s-${t.space}`} t={t} />)}
            {unassigned.length ? (
              <tr className="bg-surface1">
                <td colSpan={8} className="px-3 py-2 text-xs font-bold uppercase tracking-widest text-muted">
                  No space assigned
                </td>
              </tr>
            ) : null}
            {unassigned.map((t, i) => <Row key={`u-${i}`} t={t} />)}
            {!all.length ? (
              <tr><td colSpan={8} className="px-3 py-8 text-center text-muted">No reservations on file yet.</td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </main>
  );
}
