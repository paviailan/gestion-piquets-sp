import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { agents, agentCompetencies, assignments, competencies, dutySheetAgents, dutySheets, postTemplates } from "@/db/schema";
import { isAdministrator } from "@/lib/authorization";
import { validateDutySheetAssignments } from "@/lib/duty-sheet-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: Context) {
  if (!(await isAdministrator())) return NextResponse.json({ error: "Droits administrateur requis." }, { status: 403 });
  const { id } = await context.params;

  try {
    const [sheet] = await db.select().from(dutySheets).where(eq(dutySheets.id, id)).limit(1);
    if (!sheet) return NextResponse.json({ error: "Feuille de garde introuvable." }, { status: 404 });
    if (sheet.status !== "draft") return NextResponse.json({ error: "Cette feuille est déjà validée ou n’est plus modifiable." }, { status: 409 });

    const templates = await db.select({
      vehicle: postTemplates.vehicle, family: postTemplates.family,
      functionName: postTemplates.functionName, competencyCode: postTemplates.competencyCode
    }).from(postTemplates)
      .innerJoin(competencies, eq(competencies.code, postTemplates.competencyCode))
      .where(and(eq(postTemplates.shift, sheet.shift), eq(postTemplates.active, true), eq(competencies.active, true)));

    const present = await db.select({ agentId: dutySheetAgents.agentId })
      .from(dutySheetAgents).where(eq(dutySheetAgents.dutySheetId, id));
    const presentIds = new Set(present.map(item => item.agentId));

    const rows = await db.select({
      id: assignments.id, agentId: assignments.agentId, vehicle: assignments.vehicle,
      family: assignments.family, functionName: assignments.functionName,
      competencyCode: assignments.competencyCode, grade: agents.grade,
      active: agents.active
    }).from(assignments).innerJoin(agents, eq(agents.id, assignments.agentId))
      .where(eq(assignments.dutySheetId, id));

    const qualifications = await db.select({
      agentId: agentCompetencies.agentId, code: competencies.code,
      requiresChiefGrade: competencies.requiresChiefGrade
    }).from(agentCompetencies)
      .innerJoin(competencies, eq(competencies.id, agentCompetencies.competencyId))
      .where(eq(competencies.active, true));

    const validation = validateDutySheetAssignments({
      templates,
      assignments: rows,
      presentAgentIds: presentIds,
      qualifications,
    });
    if (validation.issue) {
      const messages = {
        no_templates: "Validation impossible : aucun poste actif n’est configuré pour cette garde.",
        missing_posts: "Validation impossible : " + validation.missingPosts.length + " poste(s) ne sont pas pourvus.",
        agent_not_present_or_inactive: "Validation impossible : une affectation concerne un agent absent ou archivé.",
        duplicate_agent: "Validation impossible : un agent est affecté à plusieurs postes.",
        invalid_qualification: "Validation impossible : une affectation ne respecte pas la qualification ou le grade requis.",
        invalid_post: "Validation impossible : une affectation ne correspond plus à la configuration actuelle des postes.",
        post_count_mismatch: "Validation impossible : un poste est affecté plusieurs fois ou le nombre d’affectations ne correspond pas à la feuille.",
      } as const;
      return NextResponse.json({
        error: messages[validation.issue],
        ...(validation.missingPosts.length ? { missing: validation.missingPosts } : {}),
      }, { status: 409 });
    }

    // Basculer d’abord le statut de façon conditionnelle : les API de modification
    // refusent ensuite toute écriture sur une feuille qui n’est plus en brouillon.
    const validatedAt = new Date();
    const [validatedSheet] = await db.update(dutySheets)
      .set({ status: "validated", validatedAt })
      .where(and(eq(dutySheets.id, id), eq(dutySheets.status, "draft")))
      .returning({ id: dutySheets.id });
    if (!validatedSheet) {
      return NextResponse.json({ error: "Cette feuille vient d’être validée par une autre action. Actualisez la page." }, { status: 409 });
    }
    try {
      await db.update(assignments).set({ locked: true }).where(eq(assignments.dutySheetId, id));
    } catch (lockError) {
      // Si le verrouillage échoue après le changement de statut, remettre la feuille
      // en brouillon pour éviter une validation partielle.
      await db.update(dutySheets)
        .set({ status: "draft", validatedAt: null })
        .where(and(eq(dutySheets.id, id), eq(dutySheets.status, "validated"), eq(dutySheets.validatedAt, validatedAt)));
      throw lockError;
    }
    return NextResponse.json({ data: { id, status: "validated", validatedAt: validatedAt.toISOString(), assignmentCount: rows.length } });
  } catch (error) {
    console.error("Validate duty sheet error:", error);
    return NextResponse.json({ error: "La validation a échoué. Réessayez ou contactez un administrateur." }, { status: 500 });
  }
}
