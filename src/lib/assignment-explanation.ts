import type { AnnualObjectiveDefinition } from "./annual-objectives";

export type ExplanationCandidate = {
  id: string;
  grade: string;
  regime: "12h" | "24h";
  lastFamilies: Set<string>;
  sameRoleCount: number;
  nightVsavCount: number;
  nightVsavPenalty: number;
  sameDayVsavPenalty: number;
};

export type AssignmentExplanation = {
  version: 1;
  generatedAt: string;
  year: number;
  agentId: string;
  grade: string;
  family: string;
  competencyCode: string;
  presences: number;
  familyAssignments: number;
  actualPercent: number | null;
  projectedPercent: number;
  objective: { mode: "percentage" | "count"; target: number; gap: number | null; enabled: boolean } | null;
  eligibleCount: number;
  otherPostsCount: number;
  higherPriorityCount: number;
  higherPriorityOtherPostsCount: number;
  lastFamilies: string[];
  sameRoleCount: number;
  nightVsavCount: number | null;
  doubleVsav: boolean;
  searchLimitReached: boolean;
  optimizer?: "min_cost_max_flow";
};

type Input = {
  generatedAt: string;
  year: number;
  candidate: ExplanationCandidate;
  family: string;
  competencyCode: string;
  shift: "jour" | "nuit";
  presences: number;
  familyAssignments: number;
  objective: AnnualObjectiveDefinition | undefined;
  candidates: ExplanationCandidate[];
  selectedAgentIds: Set<string>;
  priorityByAgent: Map<string, number>;
  searchLimitReached: boolean;
  optimizer?: "min_cost_max_flow";
};

const round = (n: number) => Math.round(n * 10) / 10;

/** Capture the actual inputs used to generate a post, not today's recalculated values.
 * Candidate comparison is limited to the first two optimization tiers for a single
 * post; the full solver also considers feasibility and all other posts together.
 */
export function createAssignmentExplanation(input: Input): AssignmentExplanation {
  const { candidate, family, presences, familyAssignments } = input;
  const actualPercent = presences > 0 ? round(100 * familyAssignments / presences) : null;
  const projectedPercent = round(100 * (familyAssignments + 1) / (presences + 1));
  const mode = input.objective?.mode === "count" ? "count" : "percentage";
  const target = mode === "count" ? input.objective?.targetCount : input.objective?.targetPercent;
  const objective = input.objective && target !== null && target !== undefined
    ? {
      mode,
      target,
      gap: mode === "count" ? familyAssignments - target : actualPercent === null ? null : round(actualPercent - target),
      enabled: target > 0,
    } as const : null;
  const others = input.candidates.filter(c => c.id !== candidate.id);
  const ownPriority = input.priorityByAgent.get(candidate.id) || 0;
  const higher = others.filter(c =>
    c.sameDayVsavPenalty < candidate.sameDayVsavPenalty ||
    (c.sameDayVsavPenalty === candidate.sameDayVsavPenalty && (input.priorityByAgent.get(c.id) || 0) > ownPriority)
  );
  return {
    version: 1, generatedAt: input.generatedAt, year: input.year, agentId: candidate.id, grade: candidate.grade,
    family, competencyCode: input.competencyCode, presences, familyAssignments, actualPercent, projectedPercent, objective,
    eligibleCount: input.candidates.length,
    otherPostsCount: others.filter(c => input.selectedAgentIds.has(c.id)).length,
    higherPriorityCount: higher.length,
    higherPriorityOtherPostsCount: higher.filter(c => input.selectedAgentIds.has(c.id)).length,
    lastFamilies: [...candidate.lastFamilies].sort(), sameRoleCount: candidate.sameRoleCount,
    nightVsavCount: input.shift === "nuit" && family === "VSAV" ? candidate.nightVsavCount : null,
    doubleVsav: candidate.sameDayVsavPenalty > 0,
    searchLimitReached: input.searchLimitReached,
    ...(input.optimizer ? {optimizer:input.optimizer} : {}),
  };
}
