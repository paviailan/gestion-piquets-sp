import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { agents, agentCompetencies, competencies, dutySheetAgents, dutySheets, postTemplates } from "@/db/schema";
import { getCurrentSession } from "@/lib/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
const chiefGrades = new Set(["sergent", "sergent_chef", "adjudant", "adjudant_chef"]);

export async function GET(_request: Request, context: Context) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const { id } = await context.params;
  try {
    const [sheet] = await db.select().from(dutySheets).where(eq(dutySheets.id, id)).limit(1);
    if (!sheet) return NextResponse.json({ error: "Feuille de garde introuvable." }, { status: 404 });

    const present = await db.select({
      id: agents.id, firstName: agents.firstName, lastName: agents.lastName,
      grade: agents.grade, active: agents.active
    }).from(dutySheetAgents)
      .innerJoin(agents, eq(agents.id, dutySheetAgents.agentId))
      .where(eq(dutySheetAgents.dutySheetId, id));

    const templates = await db.select({
      id: postTemplates.id, vehicle: postTemplates.vehicle, family: postTemplates.family,
      functionName: postTemplates.functionName, competencyCode: postTemplates.competencyCode,
      requiresChiefGrade: competencies.requiresChiefGrade, competencyActive: competencies.active
    }).from(postTemplates)
      .leftJoin(competencies, eq(competencies.code, postTemplates.competencyCode))
      .where(and(eq(postTemplates.shift, sheet.shift), eq(postTemplates.active, true)));

    const ids = present.map(agent => agent.id);
    const qualifications = ids.length ? await db.select({
      agentId: agentCompetencies.agentId, code: competencies.code
    }).from(agentCompetencies)
      .innerJoin(competencies, eq(competencies.id, agentCompetencies.competencyId))
      .where(and(inArray(agentCompetencies.agentId, ids), eq(competencies.active, true))) : [];

    const posts = templates.map(post => {
      const qualified = present.filter(agent =>
        agent.active &&
        qualifications.some(q => q.agentId === agent.id && q.code === post.competencyCode) &&
        (!post.requiresChiefGrade || chiefGrades.has(agent.grade))
      );
      return {
        vehicle: post.vehicle, family: post.family, functionName: post.functionName,
        competencyCode: post.competencyCode, eligibleCount: qualified.length,
        eligibleAgents: qualified.map(agent => ({ id: agent.id, name: agent.firstName + " " + agent.lastName })),
        issue: post.competencyActive !== true
          ? "Compétence non configurée ou inactive"
          : qualified.length === 0
            ? "Aucun agent présent ne possède la compétence et le grade requis"
            : null
      };
    });

    const inactivePresent = present.filter(agent => !agent.active).map(agent => agent.firstName + " " + agent.lastName);
    const unqualifiedAgents = present.filter(agent => agent.active && !qualifications.some(q => q.agentId === agent.id))
      .map(agent => agent.firstName + " " + agent.lastName);
    const impossiblePosts = posts.filter(post => post.eligibleCount === 0);
    return NextResponse.json({
      data: {
        dutySheetId: id, shift: sheet.shift, presentCount: present.filter(a => a.active).length,
        totalPosts: templates.length, impossibleCount: impossiblePosts.length,
        inactivePresent, unqualifiedAgents, posts, canGenerate: present.some(a => a.active) && templates.length > 0 && impossiblePosts.length === 0
      }
    });
  } catch (error) {
    console.error("Duty sheet diagnostics error:", error);
    return NextResponse.json({ error: "Analyse impossible pour le moment." }, { status: 500 });
  }
}
