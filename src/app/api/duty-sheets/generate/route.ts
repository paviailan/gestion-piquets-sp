import { NextResponse } from "next/server";
import { and, asc, desc, eq, gte, inArray, isNull, lt, lte, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { agents, agentCompetencies, annualTargets, assignments, competencies, dutySheetAgents, dutySheets, familyEnum, postTemplates } from "@/db/schema";
import { isAdministrator } from "@/lib/authorization";
import { optimizeAssignments } from "@/lib/assignment-optimizer";
import { isEligibleForPost } from "@/lib/assignment-eligibility";
import { getNightVsavPenalty, getSameDateVsavPenalty, hasSameDateOtherShiftVsav, countNightVsavAssignments } from "@/lib/assignment-history";
import { annualObjectiveKey, individualObjectivePriority } from "@/lib/annual-objectives";
import { createRegenerationPlan } from "@/lib/assignment-regeneration";
import { createAssignmentExplanation } from "@/lib/assignment-explanation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const inputSchema = z.object({ dutySheetId: z.string().uuid() });
const chiefGrades = new Set(["sergent", "sergent_chef", "adjudant", "adjudant_chef"]);

type Candidate = {
  id: string; grade: string; regime: "12h" | "24h"; competencyCode: string;
  totalAssignments: number; sameRoleCount: number; lastFamilies: Set<string>;
  nightVsavCount: number; nightVsavPenalty: number; sameDayVsavPenalty: number;
};
type Post = { id: string; shift: "jour" | "nuit"; vehicle: string; family: typeof familyEnum.enumValues[number]; functionName: string; competencyCode: string; requiresChiefGrade: boolean; sortOrder: number };

export async function POST(request: Request) {
  if (!(await isAdministrator())) return NextResponse.json({ error: "Droits administrateur requis." }, { status: 403 });
  const parsed = inputSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Identifiant de feuille invalide." }, { status: 400 });

  try {
    const [sheet] = await db.select().from(dutySheets).where(eq(dutySheets.id, parsed.data.dutySheetId)).limit(1);
    if (!sheet) return NextResponse.json({ error: "Feuille de garde introuvable." }, { status: 404 });
    if (sheet.status !== "draft") return NextResponse.json({ error: "Cette feuille n’est plus au brouillon." }, { status: 409 });

    const present = await db.select({ id: agents.id, grade: agents.grade, regime: agents.regime })
      .from(dutySheetAgents).innerJoin(agents, eq(agents.id, dutySheetAgents.agentId))
      .where(and(eq(dutySheetAgents.dutySheetId, sheet.id), eq(agents.active, true)));
    if (!present.length) return NextResponse.json({ error: "Aucun agent présent n’est enregistré sur cette feuille." }, { status: 400 });

    const templates = await db.select({
      id: postTemplates.id, shift: postTemplates.shift, vehicle: postTemplates.vehicle,
      family: postTemplates.family, functionName: postTemplates.functionName,
      competencyCode: postTemplates.competencyCode, sortOrder: postTemplates.sortOrder,
      requiresChiefGrade: sql<boolean>`coalesce(${competencies.requiresChiefGrade}, false)`
    }).from(postTemplates)
      .leftJoin(competencies, eq(competencies.code, postTemplates.competencyCode))
      .where(and(eq(postTemplates.shift, sheet.shift), eq(postTemplates.active, true)))
      .orderBy(asc(postTemplates.sortOrder), asc(postTemplates.vehicle));
    if (!templates.length) return NextResponse.json({ error: "Aucun poste actif n’est configuré pour cette garde." }, { status: 400 });

    const presentIds = present.map(a => a.id);
    const qualifications = await db.select({
      agentId: agentCompetencies.agentId, code: competencies.code
    }).from(agentCompetencies)
      .innerJoin(competencies, eq(competencies.id, agentCompetencies.competencyId))
      .where(and(inArray(agentCompetencies.agentId, presentIds), eq(competencies.active, true)));
    const qualified = new Map<string, Set<string>>();
    for (const q of qualifications) {
      if (!qualified.has(q.agentId)) qualified.set(q.agentId, new Set());
      qualified.get(q.agentId)!.add(q.code);
    }

    const previousGuard = sheet.shift === "nuit"
      ? or(lt(dutySheets.serviceDate, sheet.serviceDate), and(eq(dutySheets.serviceDate, sheet.serviceDate), eq(dutySheets.shift, "jour")))
      : lt(dutySheets.serviceDate, sheet.serviceDate);
    const historical = await db.select({
      agentId: assignments.agentId, family: assignments.family,
      functionName: assignments.functionName, serviceDate: dutySheets.serviceDate,
      shift: dutySheets.shift
    }).from(assignments).innerJoin(dutySheets, eq(dutySheets.id, assignments.dutySheetId))
      .where(and(inArray(assignments.agentId, presentIds), ne(dutySheets.id, sheet.id), eq(dutySheets.status, "validated"), previousGuard))
      .orderBy(desc(dutySheets.serviceDate), desc(dutySheets.createdAt));

    const year = Number(String(sheet.serviceDate).slice(0, 4));
    const yearStart = String(year) + "-01-01";
    const yearEnd = String(year) + "-12-31";
    const objectives = await db.select({
      grade: annualTargets.grade, family: annualTargets.family,
      mode: annualTargets.mode, targetCount: annualTargets.targetCount,
      targetPercent: annualTargets.targetPercent
    }).from(annualTargets).where(and(eq(annualTargets.year, year), isNull(annualTargets.functionName), isNull(annualTargets.shift)));
    const objectiveRows = objectives.filter(o => o.grade && o.family);
    const annualPresence = await db.select({
      agentId: dutySheetAgents.agentId
    }).from(dutySheetAgents)
      .innerJoin(dutySheets, eq(dutySheets.id, dutySheetAgents.dutySheetId))
      .where(and(inArray(dutySheetAgents.agentId, presentIds), gte(dutySheets.serviceDate, yearStart), lte(dutySheets.serviceDate, yearEnd), ne(dutySheets.id, sheet.id), eq(dutySheets.status, "validated"), previousGuard));
    const annualAssignments = await db.selectDistinct({
      agentId: assignments.agentId, family: assignments.family, dutySheetId: assignments.dutySheetId,
    }).from(assignments)
      .innerJoin(dutySheets, eq(dutySheets.id, assignments.dutySheetId))
      .where(and(inArray(assignments.agentId, presentIds), gte(dutySheets.serviceDate, yearStart), lte(dutySheets.serviceDate, yearEnd), ne(dutySheets.id, sheet.id), eq(dutySheets.status, "validated"), previousGuard));
    const presenceCounts = new Map<string, number>();
    for (const row of annualPresence) presenceCounts.set(row.agentId, (presenceCounts.get(row.agentId) || 0) + 1);
    const individualObjectiveProgress = new Map<string, number>();
    for (const row of annualAssignments) {
      const key = annualObjectiveKey(row.agentId, row.family);
      individualObjectiveProgress.set(key, (individualObjectiveProgress.get(key) || 0) + 1);
    }
    const individualObjectivePriorities = new Map<string, number>();
    for (const agent of present) {
      for (const objective of objectiveRows) {
        if (objective.grade !== agent.grade || !objective.family) continue;
        const key = annualObjectiveKey(agent.id, objective.family);
        individualObjectivePriorities.set(key,
          individualObjectivePriority({ ...objective, grade: agent.grade, family: objective.family }, presenceCounts.get(agent.id) || 0, individualObjectiveProgress.get(key) || 0));
      }
    }
    const sameDateOtherShiftRows = await db.select({
      agentId: assignments.agentId, family: assignments.family
    }).from(assignments).innerJoin(dutySheets, eq(dutySheets.id, assignments.dutySheetId))
      .where(and(
        inArray(assignments.agentId, presentIds),
        ne(dutySheets.id, sheet.id),
        eq(dutySheets.serviceDate, sheet.serviceDate),
        ne(dutySheets.shift, sheet.shift),
        inArray(dutySheets.status, ["draft", "validated"]),
      ));
    const historyByAgent = new Map<string, typeof historical>();
    const lastFamiliesByAgent = new Map<string, Set<string>>();
    for (const h of historical) {
      if (!historyByAgent.has(h.agentId)) historyByAgent.set(h.agentId, []);
      historyByAgent.get(h.agentId)!.push(h);
    }
    for (const [agentId, rows] of historyByAgent) {
      const mostRecent = rows[0];
      if (mostRecent) {
        const lastSheetRows = rows.filter(row => row.serviceDate === mostRecent.serviceDate && row.shift === mostRecent.shift);
        lastFamiliesByAgent.set(agentId, new Set(lastSheetRows.map(row => row.family)));
      }
    }

    const existing = await db.select().from(assignments).where(eq(assignments.dutySheetId, sheet.id));
    const posts: Post[] = templates.map(t => ({ ...t }));
    const postKey = (item: { vehicle: string; functionName: string; family: string; competencyCode: string }) =>
      [item.vehicle, item.functionName, item.family, item.competencyCode].join("|");
    const templateByKey = new Map(templates.map(template => [postKey(template), template]));
    const plan = createRegenerationPlan(
      existing.map(item => ({
        id: item.id,
        agentId: item.agentId,
        postKey: postKey(item),
        locked: item.locked,
        manual: item.manual,
      })),
      posts.map(item => ({ ...item, postKey: postKey(item) })),
    );
    if (plan.conflict === "duplicate_agent") {
      return NextResponse.json({ error: "Les affectations verrouillées contiennent un agent en doublon. Déverrouillez ou corrigez les postes concernés." }, { status: 409 });
    }
    if (plan.conflict === "duplicate_post") {
      return NextResponse.json({ error: "Les affectations verrouillées contiennent un poste en doublon. Déverrouillez ou corrigez les postes concernés." }, { status: 409 });
    }
    const protectedAssignments = existing.filter(item => plan.protectedAssignments.some(protectedItem => protectedItem.id === item.id));
    const protectedAgents = plan.protectedAgents;
    const presentById = new Map(present.map(agent => [agent.id, agent]));
    const invalidProtected = protectedAssignments.filter(item => {
      const key = [item.vehicle, item.functionName, item.family, item.competencyCode].join("|");
      const template = templateByKey.get(key);
      const agent = presentById.get(item.agentId);
      return !template || !agent ||
        !qualified.get(item.agentId)?.has(item.competencyCode) ||
        (template.requiresChiefGrade && !chiefGrades.has(agent.grade));
    });
    if (invalidProtected.length) {
      return NextResponse.json({
        error: "Une affectation manuelle ou verrouillée ne correspond plus aux postes, à la présence ou aux qualifications actuelles. Déverrouillez-la ou corrigez-la avant de relancer la génération.",
        invalidCount: invalidProtected.length
      }, { status: 409 });
    }
    const postsToGenerate = plan.postsToGenerate;
    const candidateMap = new Map<string, Candidate[]>();
    for (const post of postsToGenerate) {
      const candidates = present.flatMap(agent => {
        if (protectedAgents.has(agent.id)) return [];
        if (!isEligibleForPost(
          { active: true, present: true, grade: agent.grade },
          qualified.get(agent.id) || new Set<string>(),
          post,
        )) return [];
        const history = historyByAgent.get(agent.id) || [];
        const lastFamilies = lastFamiliesByAgent.get(agent.id) || new Set<string>();
        const sameRoleCount = history.filter(h => h.family === post.family && h.functionName === post.functionName).length;
        const nightVsavCount = countNightVsavAssignments(history);
        const hasOtherShiftVsav = hasSameDateOtherShiftVsav(sameDateOtherShiftRows, agent.id);
        const sameDayVsavPenalty = getSameDateVsavPenalty({
          regime: agent.regime, family: post.family, hasSameDateOtherShiftVsav: hasOtherShiftVsav,
        });
        const nightVsavPenalty = getNightVsavPenalty({
          shift: sheet.shift, family: post.family, grade: agent.grade, previousNightVsavCount: nightVsavCount,
        });
        return [{
          id: agent.id, grade: agent.grade, regime: agent.regime, competencyCode: post.competencyCode,
          totalAssignments: history.length, sameRoleCount, lastFamilies, nightVsavCount, nightVsavPenalty, sameDayVsavPenalty
        }];
      });
      candidateMap.set(post.id, candidates);
    }

    const optimization = optimizeAssignments({
      posts: postsToGenerate,
      candidateMap,
      individualObjectivePriorities,
      maxNodes: 50000,
    });
    const best = optimization.assignments;

    const selectedAgentIds = new Set([...best.values()].map(candidate => candidate.id));
    const generatedAt = new Date().toISOString();
    const assignmentsToSave = postsToGenerate.flatMap(post => {
      // The optimizer returns the common candidate type. Get the exact original
      // candidate from the per-post map, including the recorded historical inputs.
      const selected = best.get(post.id);
      const candidate = candidateMap.get(post.id)?.find(c => c.id === selected?.id);
      if (!candidate) return [];
      const objective = objectiveRows.find(o => o.grade === candidate.grade && o.family === post.family);
      const explanation = createAssignmentExplanation({
        generatedAt, year, candidate, family: post.family, competencyCode: post.competencyCode, shift: sheet.shift,
        presences: presenceCounts.get(candidate.id) || 0,
        familyAssignments: individualObjectiveProgress.get(annualObjectiveKey(candidate.id, post.family)) || 0,
        objective: objective ? { ...objective, grade: candidate.grade, family: post.family } : undefined,
        candidates: candidateMap.get(post.id) || [], selectedAgentIds,
        priorityByAgent: new Map((candidateMap.get(post.id) || []).map(c => [c.id, individualObjectivePriorities.get(annualObjectiveKey(c.id, post.family)) || 0])),
        searchLimitReached: optimization.searchLimitReached,
      });
      return [{
        agentId: candidate.id, family: post.family, vehicle: post.vehicle,
        functionName: post.functionName, competencyCode: post.competencyCode,
        locked: false, manual: false, dutySheetId: sheet.id, generationExplanation: explanation
      }];
    });
    const previousGenerated = plan.generatedAssignments.length
      ? existing.filter(item => plan.generatedAssignments.some(previous => previous.id === item.id))
      : [];
    const generatedIds = previousGenerated.map(item => item.id);
    if (generatedIds.length) await db.delete(assignments).where(inArray(assignments.id, generatedIds));
    try {
      if (assignmentsToSave.length) await db.insert(assignments).values(assignmentsToSave);
    } catch (saveError) {
      // Neon HTTP requests are separate operations. If the replacement insert fails,
      // restore the previous generated rows so the draft is not left half-empty.
      if (previousGenerated.length) {
        try {
          await db.insert(assignments).values(previousGenerated);
        } catch (restoreError) {
          console.error("Could not restore previous generated assignments:", restoreError);
          throw new Error("La nouvelle génération a échoué et la restauration des anciennes affectations a également échoué.");
        }
      }
      throw saveError;
    }

    const missing = postsToGenerate.filter(post => !best.has(post.id)).map(post => ({ vehicle: post.vehicle, functionName: post.functionName, family: post.family, competencyCode: post.competencyCode, eligibleCount: candidateMap.get(post.id)!.length }));
    return NextResponse.json({
      data: { dutySheetId: sheet.id, assignedCount: assignmentsToSave.length + protectedAssignments.length, totalPosts: posts.length, missing, searchNodes: optimization.visitedNodes, searchLimitReached: optimization.searchLimitReached },
      warning: missing.length ? "Certains postes n’ont pas pu être pourvus avec les agents présents et leurs compétences validées." : null
    });
  } catch (error) {
    console.error("Generate assignments error:", error);
    return NextResponse.json({ error: "La génération a échoué. Vérifiez la configuration des postes et des compétences." }, { status: 500 });
  }
}
