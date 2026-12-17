import { NextRequest, NextResponse } from "next/server";
import { isAdminKey } from "@/lib/admin-auth";
import { listAcceptances } from "@/lib/store";
import { currentTenants, unassignedTenants, contactLists, Tenant } from "@/lib/roster";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(v: string): string {
  const s = v ?? "";
  // Leading =, +, - or @ can be executed as a formula by Excel on open.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function toCsv(rows: Tenant[]): string {
  const head = ["Space", "Name", "Company", "Phone", "Email", "Vehicle", "Plan", "Term", "Language", "Since"];
  const body = rows.map((t) =>
    [t.space, t.name, t.company, t.phone, t.email, t.vehicle, t.plan, t.term,
     t.lang === "es" ? "Spanish" : "English", (t.since || "").slice(0, 10)]
      .map(csvCell).join(","),
  );
  return [head.join(","), ...body].join("\r\n");
}

/**
 * The lot's contact list. GET /api/admin/roster?key=<ADMIN_PASSWORD>
 * Add &format=csv for a file to import into a phone or mail client,
 * or &include=all to append customers who never got a space.
 */
export async function GET(req: NextRequest) {
  if (!isAdminKey(req.nextUrl.searchParams.get("key") || "")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const records = await listAcceptances();
  const tenants = currentTenants(records);
  const unassigned = unassignedTenants(records);
  const includeAll = req.nextUrl.searchParams.get("include") === "all";
  const rows = includeAll ? [...tenants, ...unassigned] : tenants;

  if (req.nextUrl.searchParams.get("format") === "csv") {
    return new NextResponse(toCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="cadd-roster-${new Date().toISOString().slice(0, 10)}.csv"`,
        "cache-control": "no-store",
      },
    });
  }

  return NextResponse.json(
    { tenants, unassigned, contacts: contactLists(rows) },
    { headers: { "cache-control": "no-store" } },
  );
}
