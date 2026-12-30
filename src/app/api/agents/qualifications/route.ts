import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { agentCompetencies, competencies } from "@/db/schema";
import { getCurrentSession } from "@/lib/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const rows = await db.select({
    agentId: agentCompetencies.agentId,
    code: competencies.code,
    requiresChiefGrade: competencies.requiresChiefGrade
  }).from(agentCompetencies)
    .innerJoin(competencies, eq(competencies.id, agentCompetencies.competencyId))
    .where(eq(competencies.active, true));
  return NextResponse.json({ data: rows });
}
