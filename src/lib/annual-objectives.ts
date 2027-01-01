export type AnnualPresenceRow = { grade: string };
export type AnnualAssignmentRow = { grade: string; family: string };

export type AnnualObjectiveDefinition = {
  grade: string;
  family: string;
  mode: string;
  targetCount: number | null;
  targetPercent: number | null;
};

export type AnnualObjectiveMetrics = {
  presenceCount: number;
  actualCount: number;
  calculatedTarget: number;
  actualPercent: number;
};

export function annualObjectiveKey(grade: string, family: string): string {
  return [grade, family].join("|");
}

export function aggregateAnnualObjectiveCounts(
  presences: AnnualPresenceRow[],
  assignments: AnnualAssignmentRow[],
) {
  const presenceCounts = new Map<string, number>();
  for (const row of presences) {
    presenceCounts.set(row.grade, (presenceCounts.get(row.grade) || 0) + 1);
  }

  const assignmentCounts = new Map<string, number>();
  for (const row of assignments) {
    const key = annualObjectiveKey(row.grade, row.family);
    assignmentCounts.set(key, (assignmentCounts.get(key) || 0) + 1);
  }

  return { presenceCounts, assignmentCounts };
}

export function calculateAnnualObjectiveMetrics(
  objective: AnnualObjectiveDefinition,
  presenceCounts: Map<string, number>,
  assignmentCounts: Map<string, number>,
): AnnualObjectiveMetrics {
  const presenceCount = presenceCounts.get(objective.grade) || 0;
  const actualCount = assignmentCounts.get(annualObjectiveKey(objective.grade, objective.family)) || 0;
  const calculatedTarget = objective.mode === "count"
    ? (objective.targetCount || 0)
    : Math.round(presenceCount * (objective.targetPercent || 0) / 100);
  const actualPercent = presenceCount > 0 ? Math.round(actualCount / presenceCount * 100) : 0;

  return { presenceCount, actualCount, calculatedTarget, actualPercent };
}


export type IndividualObjectiveMetrics = {
  family: string;
  mode: string;
  targetCount: number | null;
  targetPercent: number | null;
  actualCount: number;
  actualPercent: number | null;
  gap: number | null;
};

export function calculateIndividualObjective(
  objective: AnnualObjectiveDefinition,
  presenceCount: number,
  actualCount: number,
): IndividualObjectiveMetrics {
  const actualPercent = presenceCount > 0 ? Math.round(actualCount / presenceCount * 1000) / 10 : null;
  const gap = objective.mode === "count"
    ? actualCount - (objective.targetCount ?? 0)
    : actualPercent === null ? null : Math.round((actualPercent - (objective.targetPercent ?? 0)) * 10) / 10;
  return { family: objective.family, mode: objective.mode, targetCount: objective.targetCount,
    targetPercent: objective.targetPercent, actualCount, actualPercent, gap };
}

// Fractional targets keep small samples meaningful (e.g. 70% of two guards
// is 1.4, not a rounded target of one). The next presence counts in the
// projection even if the agent is not ultimately assigned to this family.
export function projectedIndividualTarget(
  objective: AnnualObjectiveDefinition, previousPresences: number,
): number {
  return objective.mode === "count" ? (objective.targetCount ?? 0)
    : (previousPresences + 1) * (objective.targetPercent ?? 0) / 100;
}


/** Positive = behind the individual's target, negative = above the target.
 * Percentage targets compare percentage points, never an absolute number of
 * missed guards (which would favour agents with longer attendance histories).
 * A zero target is treated as disabled, consistent with the objectives UI.
 */
export function individualObjectivePriority(
  objective: AnnualObjectiveDefinition, previousPresences: number, actualCount: number,
): number {
  if (objective.mode === "count") {
    const target = objective.targetCount ?? 0;
    return target > 0 ? Math.max(-100, Math.min(100, 100 * (target - actualCount) / target)) : 0;
  }
  const target = objective.targetPercent ?? 0;
  if (target <= 0) return 0;
  const actualPercent = previousPresences > 0 ? 100 * actualCount / previousPresences : 0;
  return Math.max(-100, Math.min(100, target - actualPercent));
}
