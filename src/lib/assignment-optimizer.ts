export type OptimizerCandidate = {
  id: string;
  grade: string;
  totalAssignments: number;
  sameRoleCount: number;
  lastFamilies: Set<string>;
  nightVsavPenalty: number;
  sameDayVsavPenalty: number;
};

export type OptimizerPost = {
  id: string;
  family: string;
  sortOrder: number;
  vehicle: string;
};

export type OptimizerResult = {
  assignments: Map<string, OptimizerCandidate>;
  visitedNodes: number;
  filledCount: number;
  score: number;
  searchLimitReached: boolean;
};

type OptimizerOptions = {
  posts: OptimizerPost[];
  candidateMap: Map<string, OptimizerCandidate[]>;
  objectiveTargets?: Map<string, number>;
  objectiveProgress?: Map<string, number>;
  individualObjectiveTargets?: Map<string, number>;
  individualObjectiveProgress?: Map<string, number>;
  maxNodes?: number;
};

export function optimizeAssignments({
  posts,
  candidateMap,
  objectiveTargets = new Map(),
  objectiveProgress = new Map(),
  individualObjectiveTargets = new Map(),
  individualObjectiveProgress = new Map(),
  maxNodes = 50_000,
}: OptimizerOptions): OptimizerResult {
  const progress = new Map(objectiveProgress);
  const objectiveKey = (grade: string, family: string) => [grade, family].join("|");
  const ordered = [...posts].sort((a, b) =>
    (candidateMap.get(a.id)?.length ?? 0) - (candidateMap.get(b.id)?.length ?? 0) ||
    a.sortOrder - b.sortOrder ||
    a.vehicle.localeCompare(b.vehicle)
  );

  const used = new Set<string>();
  const chosen = new Map<string, OptimizerCandidate>();
  let best = new Map<string, OptimizerCandidate>();
  let bestFilled = -1;
  let bestScore = Number.POSITIVE_INFINITY;
  let visitedNodes = 0;
  let searchLimitReached = false;

  function objectiveCost(candidate: OptimizerCandidate, post: OptimizerPost) {
    const individualKey = objectiveKey(candidate.id, post.family);
    const individualTarget = individualObjectiveTargets.get(individualKey);
    if (individualTarget !== undefined) {
      // Incremental squared deviation from the agent's projected target.
      // Keep priorities bounded so qualifications, rotation and night rules
      // still influence the choice. Zero goals are neutral.
      if (individualTarget <= 0) return 0;
      const actual = individualObjectiveProgress.get(individualKey) || 0;
      const deficit = individualTarget - actual;
      return 30 * Math.max(-3, Math.min(3, 1 - 2 * deficit));
    }
    const target = objectiveTargets.get(objectiveKey(candidate.grade, post.family));
    if (target === undefined || target <= 0) return 0;
    const current = progress.get(objectiveKey(candidate.grade, post.family)) || 0;
    return current < target ? -25 : 25 + (current - target + 1) * 2;
  }

  function candidateCost(candidate: OptimizerCandidate, post: OptimizerPost) {
    return candidate.sameDayVsavPenalty + candidate.nightVsavPenalty +
      (candidate.lastFamilies.has(post.family) ? 18 : 0) +
      candidate.sameRoleCount * 8 + candidate.totalAssignments * 0.15 +
      objectiveCost(candidate, post);
  }

  function search(index: number, score: number) {
    if (visitedNodes >= maxNodes) {
      searchLimitReached = true;
      return;
    }
    visitedNodes += 1;
    if (chosen.size + (ordered.length - index) < bestFilled) return;
    if (index >= ordered.length) {
      if (chosen.size > bestFilled || (chosen.size === bestFilled && score < bestScore)) {
        bestFilled = chosen.size;
        bestScore = score;
        best = new Map(chosen);
      }
      return;
    }

    const post = ordered[index];
    const options = [...(candidateMap.get(post.id) || [])]
      .filter(candidate => !used.has(candidate.id))
      .sort((a, b) => candidateCost(a, post) - candidateCost(b, post) || a.id.localeCompare(b.id));

    for (const candidate of options) {
      const key = objectiveKey(candidate.grade, post.family);
      used.add(candidate.id);
      chosen.set(post.id, candidate);
      const cost = candidateCost(candidate, post);
      progress.set(key, (progress.get(key) || 0) + 1);
      search(index + 1, score + cost);
      const next = (progress.get(key) || 1) - 1;
      if (next > 0) progress.set(key, next);
      else progress.delete(key);
      chosen.delete(post.id);
      used.delete(candidate.id);
      if (visitedNodes > maxNodes) break;
    }
    search(index + 1, score + 1000);
  }

  search(0, 0);
  return { assignments: best, visitedNodes, filledCount: bestFilled, score: bestScore, searchLimitReached };
}
