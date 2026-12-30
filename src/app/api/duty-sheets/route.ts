import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { agents, dutySheetAgents, dutySheets } from "@/db/schema";
import { getCurrentSession } from "@/lib/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });

  const rows = await db.select({
    id: dutySheets.id,
    serviceDate: dutySheets.serviceDate,
    shift: dutySheets.shift,
    status: dutySheets.status,
    sourceFileName: dutySheets.sourceFileName,
    createdAt: dutySheets.createdAt,
    agentId: dutySheetAgents.agentId,
    firstName: agents.firstName,
    lastName: agents.lastName,
    grade: agents.grade
  }).from(dutySheets)
    .leftJoin(dutySheetAgents, eq(dutySheetAgents.dutySheetId, dutySheets.id))
    .leftJoin(agents, eq(agents.id, dutySheetAgents.agentId))
    .orderBy(desc(dutySheets.serviceDate), desc(dutySheets.createdAt));

  const grouped = new Map<string, {
    id: string; serviceDate: string; shift: string; status: string;
    sourceFileName: string | null; createdAt: Date; presentCount: number;
  }>();
  for (const row of rows) {
    if (!grouped.has(row.id)) grouped.set(row.id, {
      id: row.id, serviceDate: row.serviceDate, shift: row.shift, status: row.status,
      sourceFileName: row.sourceFileName, createdAt: row.createdAt, presentCount: 0
    });
    if (row.agentId) grouped.get(row.id)!.presentCount++;
  }
  return NextResponse.json({ data: Array.from(grouped.values()).slice(0, 100) });
}
