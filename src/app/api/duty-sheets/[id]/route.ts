import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db } from "@/db";
import { agents, assignments, assignmentAudits, dutySheetAgents, dutySheets } from "@/db/schema";
import { getCurrentSession, isAdministrator } from "@/lib/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
const updateSchema = z.object({ agentIds: z.array(z.string().uuid()).max(300) });

export async function GET(_request: Request, context: Context) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const { id } = await context.params;
  const [sheet] = await db.select().from(dutySheets).where(eq(dutySheets.id, id)).limit(1);
  if (!sheet) return NextResponse.json({ error: "Feuille de garde introuvable." }, { status: 404 });

  const present = await db.select({
    id: agents.id, matricule: agents.matricule, firstName: agents.firstName,
    lastName: agents.lastName, grade: agents.grade, regime: agents.regime
  }).from(dutySheetAgents)
    .innerJoin(agents, eq(agents.id, dutySheetAgents.agentId))
    .where(eq(dutySheetAgents.dutySheetId, id))
    .orderBy(agents.lastName, agents.firstName);
  const assigned = await db.select({
    id: assignments.id, agentId: assignments.agentId, family: assignments.family,
    vehicle: assignments.vehicle, functionName: assignments.functionName,
    competencyCode: assignments.competencyCode, locked: assignments.locked,
    manual: assignments.manual, generationExplanation: assignments.generationExplanation, firstName: agents.firstName, lastName: agents.lastName,
    grade: agents.grade
  }).from(assignments).innerJoin(agents, eq(agents.id, assignments.agentId))
    .where(eq(assignments.dutySheetId, id));
  const previousAgent = alias(agents, "audit_previous_agent");
  const newAgent = alias(agents, "audit_new_agent");
  const audit = await db.select({
    id: assignmentAudits.id,
    action: assignmentAudits.action,
    actorEmail: assignmentAudits.actorEmail,
    changedAt: assignmentAudits.changedAt,
    previousLocked: assignmentAudits.previousLocked,
    newLocked: assignmentAudits.newLocked,
    previousFirstName: previousAgent.firstName,
    previousLastName: previousAgent.lastName,
    newFirstName: newAgent.firstName,
    newLastName: newAgent.lastName
  }).from(assignmentAudits)
    .leftJoin(previousAgent, eq(previousAgent.id, assignmentAudits.previousAgentId))
    .leftJoin(newAgent, eq(newAgent.id, assignmentAudits.newAgentId))
    .where(eq(assignmentAudits.dutySheetId, id))
    .orderBy(assignmentAudits.changedAt);
  return NextResponse.json({ data: { ...sheet, agents: present, assignments: assigned, audit } });
}

export async function PUT(request: Request, context: Context) {
  if (!(await isAdministrator())) return NextResponse.json({ error: "Droits administrateur requis." }, { status: 403 });
  const { id } = await context.params;
  const parsed = updateSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Liste des présents invalide." }, { status: 400 });
  const agentIds = [...new Set(parsed.data.agentIds)];
  if (agentIds.length !== parsed.data.agentIds.length) return NextResponse.json({ error: "Un agent ne peut apparaître qu’une seule fois." }, { status: 400 });

  const [sheet] = await db.select().from(dutySheets).where(eq(dutySheets.id, id)).limit(1);
  if (!sheet) return NextResponse.json({ error: "Feuille de garde introuvable." }, { status: 404 });
  if (sheet.status !== "draft") return NextResponse.json({ error: "Cette feuille n’est plus modifiable." }, { status: 409 });

  if (agentIds.length) {
    const active = await db.select({ id: agents.id }).from(agents)
      .where(and(eq(agents.active, true), inArray(agents.id, agentIds)));
    if (active.length !== agentIds.length) return NextResponse.json({ error: "Un agent est inconnu ou archivé. Actualisez le personnel." }, { status: 400 });
  }

  const currentAssignments = await db.select({ agentId: assignments.agentId }).from(assignments)
    .where(eq(assignments.dutySheetId, id));
  const removedAssignedAgent = currentAssignments.some(item => !agentIds.includes(item.agentId));
  if (removedAssignedAgent) {
    return NextResponse.json({ error: "Un agent que vous retirez est encore affecté à un piquet. Modifiez ou supprimez d’abord son affectation." }, { status: 409 });
  }

  const previousPresence = await db.select().from(dutySheetAgents)
    .where(eq(dutySheetAgents.dutySheetId, id));
  await db.delete(dutySheetAgents).where(eq(dutySheetAgents.dutySheetId, id));
  try {
    if (agentIds.length) await db.insert(dutySheetAgents).values(agentIds.map(agentId => ({ dutySheetId: id, agentId })));
  } catch (saveError) {
    // Restore the previous presence list if the replacement insert fails.
    try {
      await db.delete(dutySheetAgents).where(eq(dutySheetAgents.dutySheetId, id));
      if (previousPresence.length) await db.insert(dutySheetAgents).values(previousPresence);
    } catch (restoreError) {
      console.error("Presence update and rollback both failed:", restoreError);
      return NextResponse.json({ error: "La modification des présents a échoué et la liste précédente n’a pas pu être restaurée. Vérifiez cette feuille." }, { status: 500 });
    }
    console.error("Presence update failed; previous list restored:", saveError);
    return NextResponse.json({ error: "La liste des présents n’a pas pu être modifiée. La liste précédente a été restaurée." }, { status: 500 });
  }
  return NextResponse.json({ data: { id, presentCount: agentIds.length } });
}
