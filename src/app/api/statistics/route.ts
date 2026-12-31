import { NextResponse } from "next/server";
import { and, eq, gte, isNull, lte } from "drizzle-orm";
import { db } from "@/db";
import { agents, annualTargets, assignments, dutySheetAgents, dutySheets } from "@/db/schema";
import { getCurrentSession } from "@/lib/authorization";
import { calculateIndividualObjective, type IndividualObjectiveMetrics } from "@/lib/annual-objectives";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });

  const year = Number(new URL(request.url).searchParams.get("year") || new Date().getFullYear());
  if (!Number.isInteger(year) || year < 2020 || year > 2100) {
    return NextResponse.json({ error: "Année invalide." }, { status: 400 });
  }

  try {
    const start = `${year}-01-01`;
    const end = `${year}-12-31`;
    const roster = await db.select({ agentId: agents.id, firstName: agents.firstName, lastName: agents.lastName, grade: agents.grade }).from(agents).where(eq(agents.active, true));
    const objectives = await db.select().from(annualTargets).where(and(eq(annualTargets.year, year), isNull(annualTargets.functionName), isNull(annualTargets.shift)));
    const presenceRows = await db.select({
      agentId: agents.id, firstName: agents.firstName, lastName: agents.lastName,
      grade: agents.grade, shift: dutySheets.shift, serviceDate: dutySheets.serviceDate
    }).from(dutySheetAgents)
      .innerJoin(agents, eq(agents.id, dutySheetAgents.agentId))
      .innerJoin(dutySheets, eq(dutySheets.id, dutySheetAgents.dutySheetId))
      .where(and(gte(dutySheets.serviceDate, start), lte(dutySheets.serviceDate, end), eq(dutySheets.status, "validated")));

    const assignmentRows = await db.select({
      dutySheetId: assignments.dutySheetId, agentId: assignments.agentId, firstName: agents.firstName, lastName: agents.lastName,
      grade: agents.grade, family: assignments.family, vehicle: assignments.vehicle,
      functionName: assignments.functionName, shift: dutySheets.shift,
      serviceDate: dutySheets.serviceDate
    }).from(assignments)
      .innerJoin(agents, eq(agents.id, assignments.agentId))
      .innerJoin(dutySheets, eq(dutySheets.id, assignments.dutySheetId))
      .where(and(gte(dutySheets.serviceDate, start), lte(dutySheets.serviceDate, end), eq(dutySheets.status, "validated")));

    const agentMap = new Map<string, {
      agentId: string; firstName: string; lastName: string; grade: string;
      presences: number; dayPresences: number; nightPresences: number; assignments: number;
      byFamily: Record<string, number>; byFamilyPercent: Record<string, number>; byFunction: Record<string, number>;
      objectives: IndividualObjectiveMetrics[];
    }>();
    for (const row of roster) {
      agentMap.set(row.agentId, { ...row, presences: 0, dayPresences: 0, nightPresences: 0, assignments: 0, byFamily: {}, byFamilyPercent: {}, byFunction: {}, objectives: [] });
    }
    for (const row of presenceRows) {
      const current = agentMap.get(row.agentId) || {
        agentId: row.agentId, firstName: row.firstName, lastName: row.lastName, grade: row.grade,
        presences: 0, dayPresences: 0, nightPresences: 0, assignments: 0,
        byFamily: {} as Record<string, number>, byFamilyPercent: {} as Record<string, number>, byFunction: {} as Record<string, number>, objectives: [] as IndividualObjectiveMetrics[]
      };
      current.presences += 1;
      if (row.shift === "jour") current.dayPresences += 1;
      else current.nightPresences += 1;
      agentMap.set(row.agentId, current);
    }

    const gradeMap = new Map<string, number>();
    const familyMap = new Map<string, number>();
    const functionMap = new Map<string, number>();
    const shiftMap = new Map<string, number>();
    const seenFamilyGuards = new Set<string>();
    for (const row of assignmentRows) {
      const current = agentMap.get(row.agentId) || {
        agentId: row.agentId, firstName: row.firstName, lastName: row.lastName, grade: row.grade,
        presences: 0, dayPresences: 0, nightPresences: 0, assignments: 0,
        byFamily: {} as Record<string, number>, byFamilyPercent: {} as Record<string, number>, byFunction: {} as Record<string, number>, objectives: [] as IndividualObjectiveMetrics[]
      };
      current.assignments += 1;
      const key = [row.agentId, row.dutySheetId, row.family].join("|");
      if (!seenFamilyGuards.has(key)) {
        current.byFamily[row.family] = (current.byFamily[row.family] || 0) + 1;
        seenFamilyGuards.add(key);
      }
      current.byFunction[row.functionName] = (current.byFunction[row.functionName] || 0) + 1;
      agentMap.set(row.agentId, current);
      gradeMap.set(row.grade, (gradeMap.get(row.grade) || 0) + 1);
      familyMap.set(row.family, (familyMap.get(row.family) || 0) + 1);
      functionMap.set(row.functionName, (functionMap.get(row.functionName) || 0) + 1);
      shiftMap.set(row.shift, (shiftMap.get(row.shift) || 0) + 1);
    }

    for (const agent of agentMap.values()) {
      agent.byFamilyPercent = Object.fromEntries(["VSAV", "FPT", "EPC", "VLPC"].map(family => [family, agent.presences > 0 ? Math.round(((agent.byFamily[family] || 0) / agent.presences) * 100) : 0]));
      agent.objectives = objectives.filter(o => o.grade === agent.grade && o.family).map(o => calculateIndividualObjective({ ...o, grade: agent.grade, family: o.family! }, agent.presences, agent.byFamily[o.family!] || 0));
    }

    const toRows = (map: Map<string, number>) => Array.from(map, ([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    const byAgent = Array.from(agentMap.values()).sort((a, b) => a.lastName.localeCompare(b.lastName, "fr") || a.firstName.localeCompare(b.firstName, "fr"));
    return NextResponse.json({
      year,
      summary: {
        agents: agentMap.size,
        presences: presenceRows.length,
        assignments: assignmentRows.length,
        dayPresences: presenceRows.filter(row => row.shift === "jour").length,
        nightPresences: presenceRows.filter(row => row.shift === "nuit").length
      },
      byAgent,
      byGrade: toRows(gradeMap),
      byFamily: toRows(familyMap),
      byFunction: toRows(functionMap),
      byShift: toRows(shiftMap)
    });
  } catch (error) {
    console.error("Statistics API error:", error);
    return NextResponse.json({ error: "Impossible de calculer les statistiques." }, { status: 503 });
  }
}
