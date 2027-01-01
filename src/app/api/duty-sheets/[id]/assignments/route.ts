import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { agents, agentCompetencies, assignments, assignmentAudits, competencies, dutySheetAgents, dutySheets } from "@/db/schema";
import { getCurrentSession } from "@/lib/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
const inputSchema = z.object({
  assignmentId: z.string().uuid(),
  agentId: z.string().uuid().optional(),
  locked: z.boolean().optional()
}).refine(value => value.agentId !== undefined || value.locked !== undefined, {
  message: "Aucune modification demandée."
});
const chiefGrades = new Set(["sergent", "sergent_chef", "adjudant", "adjudant_chef"]);

export async function PATCH(request: Request, context: Context) {
  const session = await getCurrentSession();
  if (!session || (session.user as { role?: string }).role !== "admin") return NextResponse.json({ error: "Droits administrateur requis." }, { status: 403 });
  const { id } = await context.params;
  const parsed = inputSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Modification invalide." }, { status: 400 });

  const [sheet] = await db.select().from(dutySheets).where(eq(dutySheets.id, id)).limit(1);
  if (!sheet) return NextResponse.json({ error: "Feuille de garde introuvable." }, { status: 404 });
  if (sheet.status !== "draft") return NextResponse.json({ error: "Cette feuille n’est plus modifiable." }, { status: 409 });

  const [current] = await db.select().from(assignments)
    .where(and(eq(assignments.id, parsed.data.assignmentId), eq(assignments.dutySheetId, id))).limit(1);
  if (!current) return NextResponse.json({ error: "Affectation introuvable." }, { status: 404 });
  if (current.locked && parsed.data.agentId !== undefined && parsed.data.agentId !== current.agentId) {
    return NextResponse.json({ error: "Cette affectation est verrouillée. Déverrouillez-la avant de changer l’agent." }, { status: 409 });
  }

  const updates: { agentId?: string; manual?: boolean; locked?: boolean; generationExplanation?: null } = {};
  if (parsed.data.agentId && parsed.data.agentId !== current.agentId) {
    const [agent] = await db.select({ id: agents.id, grade: agents.grade, active: agents.active })
      .from(agents).where(eq(agents.id, parsed.data.agentId)).limit(1);
    if (!agent || !agent.active) return NextResponse.json({ error: "Cet agent est inconnu ou archivé." }, { status: 400 });

    const [presence] = await db.select({ id: dutySheetAgents.id }).from(dutySheetAgents)
      .where(and(eq(dutySheetAgents.dutySheetId, id), eq(dutySheetAgents.agentId, agent.id))).limit(1);
    if (!presence) return NextResponse.json({ error: "Cet agent ne figure pas parmi les présents de cette garde." }, { status: 400 });

    const [qualification] = await db.select({ code: competencies.code, requiresChiefGrade: competencies.requiresChiefGrade })
      .from(agentCompetencies)
      .innerJoin(competencies, eq(competencies.id, agentCompetencies.competencyId))
      .where(and(eq(agentCompetencies.agentId, agent.id), eq(competencies.code, current.competencyCode), eq(competencies.active, true)))
      .limit(1);
    if (!qualification) return NextResponse.json({ error: "Cet agent ne possède pas la compétence requise pour ce poste." }, { status: 400 });
    if (qualification.requiresChiefGrade && !chiefGrades.has(agent.grade)) {
      return NextResponse.json({ error: "Le grade de cet agent ne permet pas d’occuper ce poste de chef." }, { status: 400 });
    }

    const [duplicate] = await db.select({ id: assignments.id }).from(assignments)
      .where(and(eq(assignments.dutySheetId, id), eq(assignments.agentId, agent.id), ne(assignments.id, current.id))).limit(1);
    if (duplicate) return NextResponse.json({ error: "Cet agent est déjà affecté à un autre poste de cette garde." }, { status: 409 });
    updates.agentId = agent.id;
    updates.manual = true;
    updates.generationExplanation = null;
  }
  if (parsed.data.locked !== undefined) updates.locked = parsed.data.locked;

  const changedAgent = updates.agentId !== undefined && updates.agentId !== current.agentId;
  const changedLock = updates.locked !== undefined && updates.locked !== current.locked;
  if (changedAgent) updates.manual = true;
  else if (changedLock && updates.locked === false) updates.manual = false;
  if (changedAgent || changedLock) {
    await db.update(assignments).set(updates).where(eq(assignments.id, current.id));
    try {
      await db.insert(assignmentAudits).values({
        dutySheetId: id,
        assignmentId: current.id,
        actorUserId: session.user.id,
        actorEmail: session.user.email,
        action: changedAgent && changedLock ? "agent_and_lock_changed" : changedAgent ? "agent_changed" : updates.locked ? "locked" : "unlocked",
        previousAgentId: changedAgent ? current.agentId : null,
        newAgentId: changedAgent ? updates.agentId! : null,
        previousLocked: changedLock ? current.locked : null,
        newLocked: changedLock ? updates.locked! : null
      });
    } catch (auditError) {
      // Keep the assignment and its audit trail consistent if the audit write fails.
      try {
        await db.update(assignments).set({
          agentId: current.agentId,
          manual: current.manual,
          locked: current.locked,
          generationExplanation: current.generationExplanation,
        }).where(eq(assignments.id, current.id));
      } catch (rollbackError) {
        console.error("Assignment audit failed and rollback also failed:", rollbackError);
        throw new Error("L’historique de modification et le retour arrière ont échoué. Vérifiez cette affectation.");
      }
      throw auditError;
    }
  }
  return NextResponse.json({ data: { id: current.id, ...updates } });
}
