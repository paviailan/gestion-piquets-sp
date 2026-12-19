import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { agentCompetencies, competencies } from "@/db/schema";
import { getCurrentSession, isAdministrator } from "@/lib/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const inputSchema = z.object({
  competencyCodes: z.array(z.string().trim().min(2).max(60)).max(30)
});

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const { id } = await context.params;
  try {
    const rows = await db.select({
      id: competencies.id,
      code: competencies.code,
      label: competencies.label,
      family: competencies.family,
      functionName: competencies.functionName,
      requiresChiefGrade: competencies.requiresChiefGrade
    }).from(agentCompetencies)
      .innerJoin(competencies, eq(agentCompetencies.competencyId, competencies.id))
      .where(and(eq(agentCompetencies.agentId, id), eq(competencies.active, true)));
    return NextResponse.json({ data: rows });
  } catch (error) {
    console.error("Agent competencies error:", error);
    return NextResponse.json({ error: "Impossible de charger les compétences de cet agent." }, { status: 503 });
  }
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isAdministrator())) return NextResponse.json({ error: "Droits administrateur requis." }, { status: 403 });
  const { id } = await context.params;
  const parsed = inputSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Liste de compétences invalide." }, { status: 400 });

  try {
    const requestedCodes = [...new Set(parsed.data.competencyCodes)];
    const validRows = requestedCodes.length
      ? await db.select({ id: competencies.id, code: competencies.code })
          .from(competencies)
          .where(and(inArray(competencies.code, requestedCodes), eq(competencies.active, true)))
      : [];
    if (validRows.length !== requestedCodes.length) {
      return NextResponse.json({ error: "Une ou plusieurs compétences sont inconnues ou inactives." }, { status: 400 });
    }

    await db.delete(agentCompetencies).where(eq(agentCompetencies.agentId, id));
    if (validRows.length) {
      await db.insert(agentCompetencies).values(validRows.map(row => ({
        agentId: id,
        competencyId: row.id
      }))).onConflictDoNothing();
    }
    const saved = await db.select({
      code: competencies.code,
      label: competencies.label,
      family: competencies.family,
      functionName: competencies.functionName
    }).from(agentCompetencies)
      .innerJoin(competencies, eq(agentCompetencies.competencyId, competencies.id))
      .where(eq(agentCompetencies.agentId, id));
    return NextResponse.json({ data: saved });
  } catch (error) {
    console.error("Save agent competencies error:", error);
    return NextResponse.json({ error: "Enregistrement des compétences impossible." }, { status: 500 });
  }
}
