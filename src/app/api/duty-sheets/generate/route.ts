import { NextResponse } from "next/server";
import { and, asc, desc, eq, gte, inArray, lte, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { agents, agentCompetencies, annualTargets, assignments, competencies, dutySheetAgents, dutySheets, familyEnum, postTemplates } from "@/db/schema";
import { isAdministrator } from "@/lib/authorization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const inputSchema = z.object({ dutySheetId: z.string().uuid() });
const chiefGrades = new Set(["sergent", "sergent_chef", "adjudant", "adjudant_chef"]);

type Candidate = {
  id: string; grade: string; regime: "12h" | "24h"; competencyCode: string;
  totalAssignments: number; sameRoleCount: number; lastFamilies: Set<string>;
  nightVsavPenalty: number; sameDayVsavPenalty: number;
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
      requiresChiefGrade: competencies.requiresChiefGrade
    }).from(postTemplates)
      .innerJoin(competencies, eq(competencies.code, postTemplates.competencyCode))
      .where(and(eq(postTemplates.shift, sheet.shift), eq(postTemplates.active, true), eq(competencies.active, true)))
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

    const historical = await db.select({
      agentId: assignments.agentId, family: assignments.family,
      functionName: assignments.functionName, serviceDate: dutySheets.serviceDate,
      shift: dutySheets.shift
    }).from(assignments).innerJoin(dutySheets, eq(dutySheets.id, assignments.dutySheetId))
      .where(and(inArray(assignments.agentId, presentIds), ne(dutySheets.id, sheet.id), eq(dutySheets.status, "validated")))
      .orderBy(desc(dutySheets.serviceDate), desc(dutySheets.createdAt));

    const year = Number(String(sheet.serviceDate).slice(0, 4));
    const yearStart = String(year) + "-01-01";
    const yearEnd = String(year) + "-12-31";
    const objectives = await db.select({
      grade: annualTargets.grade, family: annualTargets.family,
      functionName: annualTargets.functionName, shift: annualTargets.shift,
      mode: annualTargets.mode, targetCount: annualTargets.targetCount,
      targetPercent: annualTargets.targetPercent
    }).from(annualTargets).where(eq(annualTargets.year, year));
    const objectiveRows = objectives.filter(o => o.grade && o.family && o.functionName && o.shift);
    const annualPresence = await db.select({
      grade: agents.grade, shift: dutySheets.shift, serviceDate: dutySheets.serviceDate
    }).from(dutySheetAgents)
      .innerJoin(agents, eq(agents.id, dutySheetAgents.agentId))
      .innerJoin(dutySheets, eq(dutySheets.id, dutySheetAgents.dutySheetId))
      .where(and(gte(dutySheets.serviceDate, yearStart), lte(dutySheets.serviceDate, yearEnd), ne(dutySheets.id, sheet.id), eq(dutySheets.status, "validated")));
    const annualAssignments = await db.select({
      grade: agents.grade, family: assignments.family, functionName: assignments.functionName,
      shift: dutySheets.shift
    }).from(assignments)
      .innerJoin(agents, eq(agents.id, assignments.agentId))
      .innerJoin(dutySheets, eq(dutySheets.id, assignments.dutySheetId))
      .where(and(gte(dutySheets.serviceDate, yearStart), lte(dutySheets.serviceDate, yearEnd), ne(dutySheets.id, sheet.id), eq(dutySheets.status, "validated")));
    const objectiveKey = (grade: string, family: string, functionName: string, shift: string) => [grade, family, functionName, shift].join("|");
    const gradePresenceCounts = new Map<string, number>();
    for (const row of annualPresence) {
      const key = [row.grade, row.shift].join("|");
      gradePresenceCounts.set(key, (gradePresenceCounts.get(key) || 0) + 1);
    }
    for (const agent of present) {
      const key = [agent.grade, sheet.shift].join("|");
      gradePresenceCounts.set(key, (gradePresenceCounts.get(key) || 0) + 1);
    }
    const objectiveTargets = new Map<string, number>();
    for (const objective of objectiveRows) {
      const key = objectiveKey(objective.grade!, objective.family!, objective.functionName!, objective.shift!);
      const denominator = gradePresenceCounts.get([objective.grade, objective.shift].join("|")) || 0;
      const target = objective.mode === "count" ? (objective.targetCount || 0) : Math.round(denominator * (objective.targetPercent || 0) / 100);
      objectiveTargets.set(key, target);
    }
    const objectiveProgress = new Map<string, number>();
    for (const row of annualAssignments) {
      const key = objectiveKey(row.grade, row.family, row.functionName, row.shift);
      objectiveProgress.set(key, (objectiveProgress.get(key) || 0) + 1);
    }
    const sameDateOtherShift = historical.filter(h => h.serviceDate === sheet.serviceDate && h.shift !== sheet.shift);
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

    const existing = await db.select({
      id: assignments.id, agentId: assignments.agentId, family: assignments.family,
      vehicle: assignments.vehicle, functionName: assignments.functionName,
      competencyCode: assignments.competencyCode, locked: assignments.locked, manual: assignments.manual
    }).from(assignments).where(eq(assignments.dutySheetId, sheet.id));
    const protectedAssignments = existing.filter(a => a.locked || a.manual);
    const protectedAgents = new Set<string>();
    const protectedPostKeys = new Set<string>();
    for (const item of protectedAssignments) {
      const key = [item.vehicle, item.functionName, item.family, item.competencyCode].join("|");
      if (protectedAgents.has(item.agentId) || protectedPostKeys.has(key)) {
        return NextResponse.json({ error: "Les affectations verrouillées contiennent un doublon. Déverrouillez ou corrigez les postes concernés." }, { status: 409 });
      }
      protectedAgents.add(item.agentId);
      protectedPostKeys.add(key);
      const protectedPresentAgent = present.find(agent => agent.id === item.agentId);
      if (protectedPresentAgent) {
        const targetKey = objectiveKey(protectedPresentAgent.grade, item.family, item.functionName, sheet.shift);
        if (objectiveTargets.has(targetKey)) objectiveProgress.set(targetKey, (objectiveProgress.get(targetKey) || 0) + 1);
      }
    }

    const posts: Post[] = templates.map(t => ({ ...t }));
    const templateByKey = new Map(posts.map(post => [[post.vehicle, post.functionName, post.family, post.competencyCode].join("|"), post]));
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
    const postsToGenerate = posts.filter(post => !protectedPostKeys.has([post.vehicle, post.functionName, post.family, post.competencyCode].join("|")));
    const candidateMap = new Map<string, Candidate[]>();
    for (const post of postsToGenerate) {
      const candidates = present.flatMap(agent => {
        if (protectedAgents.has(agent.id)) return [];
        if (!qualified.get(agent.id)?.has(post.competencyCode)) return [];
        if (post.requiresChiefGrade && !chiefGrades.has(agent.grade)) return [];
        const history = historyByAgent.get(agent.id) || [];
        const lastFamilies = lastFamiliesByAgent.get(agent.id) || new Set<string>();
        const sameRoleCount = history.filter(h => h.family === post.family && h.functionName === post.functionName).length;
        const sameDayVsavPenalty = agent.regime === "24h" && post.family === "VSAV" &&
          sameDateOtherShift.some(h => h.agentId === agent.id && h.family === "VSAV") ? 100 : 0;
        const nightVsavPenalty = sheet.shift === "nuit" && post.family === "VSAV" &&
          !["caporal", "caporal_chef", "sergent"].includes(agent.grade) ? 2 : 0;
        return [{
          id: agent.id, grade: agent.grade, regime: agent.regime, competencyCode: post.competencyCode,
          totalAssignments: history.length, sameRoleCount, lastFamilies, nightVsavPenalty, sameDayVsavPenalty
        }];
      });
      candidateMap.set(post.id, candidates);
    }

    const ordered = [...postsToGenerate].sort((a,b) =>
      (candidateMap.get(a.id)!.length - candidateMap.get(b.id)!.length) ||
      (a.sortOrder - b.sortOrder) || a.vehicle.localeCompare(b.vehicle)
    );
    const used = new Set<string>();
    const chosen = new Map<string, Candidate>();
    function objectiveCost(candidate: Candidate, post: Post) {
      const key = objectiveKey(candidate.grade, post.family, post.functionName, post.shift);
      const target = objectiveTargets.get(key);
      if (target === undefined || target <= 0) return 0;
      const progress = objectiveProgress.get(key) || 0;
      return progress < target ? -25 : 25 + (progress - target + 1) * 2;
    }
    let best = new Map<string, Candidate>();
    let bestFilled = -1;
    let bestScore = Number.POSITIVE_INFINITY;
    let visited = 0;
    const maxNodes = 50000;

    function search(index: number, score: number) {
      if (++visited > maxNodes) return;
      if (chosen.size + (ordered.length - index) < bestFilled) return;
      if (index >= ordered.length) {
        if (chosen.size > bestFilled || (chosen.size === bestFilled && score < bestScore)) {
          bestFilled = chosen.size; bestScore = score; best = new Map(chosen);
        }
        return;
      }
      const post = ordered[index];
      const options = [...(candidateMap.get(post.id) || [])].filter(c => !used.has(c.id)).sort((a,b) => {
        const costA = a.sameDayVsavPenalty + a.nightVsavPenalty + (a.lastFamilies.has(post.family) ? 18 : 0) + a.sameRoleCount * 8 + a.totalAssignments * 0.15 + objectiveCost(a, post);
        const costB = b.sameDayVsavPenalty + b.nightVsavPenalty + (b.lastFamilies.has(post.family) ? 18 : 0) + b.sameRoleCount * 8 + b.totalAssignments * 0.15 + objectiveCost(b, post);
        return costA - costB || a.id.localeCompare(b.id);
      });
      for (const candidate of options) {
        const targetKey = objectiveKey(candidate.grade, post.family, post.functionName, post.shift);
        const cost = candidate.sameDayVsavPenalty + candidate.nightVsavPenalty +
          (candidate.lastFamilies.has(post.family) ? 18 : 0) + candidate.sameRoleCount * 8 +
          candidate.totalAssignments * 0.15 + objectiveCost(candidate, post);
        used.add(candidate.id); chosen.set(post.id, candidate);
        objectiveProgress.set(targetKey, (objectiveProgress.get(targetKey) || 0) + 1);
        search(index + 1, score + cost);
        const nextProgress = (objectiveProgress.get(targetKey) || 1) - 1;
        if (nextProgress > 0) objectiveProgress.set(targetKey, nextProgress);
        else objectiveProgress.delete(targetKey);
        chosen.delete(post.id); used.delete(candidate.id);
        if (visited > maxNodes) break;
      }
      search(index + 1, score + 1000);
    }
    search(0, 0);

    const assignmentsToSave = postsToGenerate.flatMap(post => {
      const candidate = best.get(post.id);
      return candidate ? [{
        agentId: candidate.id, family: post.family, vehicle: post.vehicle,
        functionName: post.functionName, competencyCode: post.competencyCode,
        locked: false, manual: false, dutySheetId: sheet.id
      }] : [];
    });
    const generatedIds = existing.filter(item => !item.locked && !item.manual).map(item => item.id);
    if (generatedIds.length) await db.delete(assignments).where(inArray(assignments.id, generatedIds));
    if (assignmentsToSave.length) await db.insert(assignments).values(assignmentsToSave);

    const missing = postsToGenerate.filter(post => !best.has(post.id)).map(post => ({ vehicle: post.vehicle, functionName: post.functionName, family: post.family, competencyCode: post.competencyCode, eligibleCount: candidateMap.get(post.id)!.length }));
    return NextResponse.json({
      data: { dutySheetId: sheet.id, assignedCount: assignmentsToSave.length + protectedAssignments.length, totalPosts: posts.length, missing, searchNodes: visited },
      warning: missing.length ? "Certains postes n’ont pas pu être pourvus avec les agents présents et leurs compétences validées." : null
    });
  } catch (error) {
    console.error("Generate assignments error:", error);
    return NextResponse.json({ error: "La génération a échoué. Vérifiez la configuration des postes et des compétences." }, { status: 500 });
  }
}
