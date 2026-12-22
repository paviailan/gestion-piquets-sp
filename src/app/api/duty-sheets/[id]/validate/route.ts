import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { agents, agentCompetencies, assignments, competencies, dutySheetAgents, dutySheets, postTemplates } from "@/db/schema";
import { isAdministrator } from "@/lib/authorization";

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

    if (!templates.length) return NextResponse.json({ error: "Validation impossible : aucun poste actif n’est configuré pour cette garde." }, { status: 409 });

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

    const missing = templates.filter(post => !rows.some(row =>
      row.vehicle === post.vehicle && row.family === post.family &&
      row.functionName === post.functionName && row.competencyCode === post.competencyCode
    ));
    if (missing.length) {
      return NextResponse.json({
        error: "Validation impossible : " + missing.length + " poste(s) ne sont pas pourvus.",
        missing: missing.map(post => post.vehicle + " · " + post.functionName)
      }, { status: 409 });
    }
    const duplicateAgents = rows.filter(row => !presentIds.has(row.agentId) || !row.active);
    if (duplicateAgents.length) return NextResponse.json({ error: "Validation impossible : une affectation concerne un agent absent ou archivé." }, { status: 409 });
    if (new Set(rows.map(row => row.agentId)).size !== rows.length) {
      return NextResponse.json({ error: "Validation impossible : un agent est affecté à plusieurs postes." }, { status: 409 });
    }

    const qualifications = await db.select({
      agentId: agentCompetencies.agentId, code: competencies.code,
      requiresChiefGrade: competencies.requiresChiefGrade
    }).from(agentCompetencies)
      .innerJoin(competencies, eq(competencies.id, agentCompetencies.competencyId))
      .where(eq(competencies.active, true));
    const chiefGrades = new Set(["sergent", "sergent_chef", "adjudant", "adjudant_chef"]);
    const invalidQualification = rows.some(row => !qualifications.some(q =>
      q.agentId === row.agentId && q.code === row.competencyCode &&
      (!q.requiresChiefGrade || chiefGrades.has(row.grade))
    ));
    if (invalidQualification) return NextResponse.json({ error: "Validation impossible : une affectation ne respecte pas la qualification ou le grade requis." }, { status: 409 });

    const templateKeys = new Set(templates.map(post => [post.vehicle, post.family, post.functionName, post.competencyCode].join("|")));
    const rowKeys = rows.map(row => [row.vehicle, row.family, row.functionName, row.competencyCode].join("|"));
    const invalid = rows.some(row => !templateKeys.has([row.vehicle, row.family, row.functionName, row.competencyCode].join("|")));
    if (invalid) return NextResponse.json({ error: "Validation impossible : une affectation ne correspond plus à la configuration actuelle des postes." }, { status: 409 });
    if (rows.length !== templates.length || new Set(rowKeys).size !== rows.length) {
      return NextResponse.json({ error: "Validation impossible : un poste est affecté plusieurs fois ou le nombre d’affectations ne correspond pas à la feuille." }, { status: 409 });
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
