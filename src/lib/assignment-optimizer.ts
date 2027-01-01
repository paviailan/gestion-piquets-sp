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
  individualObjectivePriorities?: Map<string, number>;
  individualObjectiveProgress?: Map<string, number>;
  maxNodes?: number;
};

function optimizeLegacyAssignments({
  posts,
  candidateMap,
  objectiveTargets = new Map(),
  objectiveProgress = new Map(),
  individualObjectiveTargets = new Map(),
  individualObjectivePriorities = new Map(),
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
  // Compare whole feasible sheets: first fill posts, then avoid double VSAV
  // on the same day, then maximise each agent's annual target catch-up.
  // Historical rotations and night distribution break equal objective scores.
  type Score = [number, number, number];
  let bestScore: Score = [Infinity, Infinity, Infinity];
  const compare = (a: Score, b: Score) => a[0]-b[0] || a[1]-b[1] || a[2]-b[2];
  const add = (a: Score, b: Score): Score => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
  let visitedNodes = 0;
  let searchLimitReached = false;

  function objectiveCost(candidate: OptimizerCandidate, post: OptimizerPost) {
    const individualKey = objectiveKey(candidate.id, post.family);
    const priority = individualObjectivePriorities.get(individualKey);
    if (priority !== undefined) return -priority;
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

  function candidateCost(candidate: OptimizerCandidate, post: OptimizerPost): Score {
    return [
      candidate.sameDayVsavPenalty,
      objectiveCost(candidate, post),
      candidate.nightVsavPenalty + (candidate.lastFamilies.has(post.family) ? 18 : 0) +
        candidate.sameRoleCount * 8 + candidate.totalAssignments * 0.15,
    ];
  }

  function search(index: number, score: Score) {
    if (visitedNodes >= maxNodes) {
      searchLimitReached = true;
      return;
    }
    visitedNodes += 1;
    if (chosen.size + (ordered.length - index) < bestFilled) return;
    if (index >= ordered.length) {
      if (chosen.size > bestFilled || (chosen.size === bestFilled && compare(score, bestScore) < 0)) {
        bestFilled = chosen.size;
        bestScore = score;
        best = new Map(chosen);
      }
      return;
    }

    const post = ordered[index];
    const options = [...(candidateMap.get(post.id) || [])]
      .filter(candidate => !used.has(candidate.id))
      .sort((a, b) => compare(candidateCost(a, post), candidateCost(b, post)) || a.id.localeCompare(b.id));

    for (const candidate of options) {
      const key = objectiveKey(candidate.grade, post.family);
      used.add(candidate.id);
      chosen.set(post.id, candidate);
      const cost = candidateCost(candidate, post);
      progress.set(key, (progress.get(key) || 0) + 1);
      search(index + 1, add(score, cost));
      const next = (progress.get(key) || 1) - 1;
      if (next > 0) progress.set(key, next);
      else progress.delete(key);
      chosen.delete(post.id);
      used.delete(candidate.id);
      if (visitedNodes > maxNodes) break;
    }
    search(index + 1, score);
  }

  search(0, [0, 0, 0]);
  return { assignments: best, visitedNodes, filledCount: Math.max(0, bestFilled), score: bestFilled < 0 ? 0 : bestScore[0] + bestScore[1] + bestScore[2], searchLimitReached };
}

// Costs are compared lexicographically rather than collapsed into arbitrary
// weights. Integer units avoid floating-point tie drift and residual cycles:
// objective priorities are resolved to a millionth of a percentage point,
// and historical costs to hundredths (the current coefficients are exact).
type LexCost = [number, number, number];
const zeroCost = (): LexCost => [0, 0, 0];
const addCost = (a: LexCost, b: LexCost): LexCost => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
const reverseCost = (a: LexCost): LexCost => [-a[0], -a[1], -a[2]];
const compareCost = (a: LexCost, b: LexCost): number => a[0]-b[0] || a[1]-b[1] || a[2]-b[2];
type FlowEdge = { to: number; reverse: number; capacity: 0 | 1; cost: LexCost };
type Previous = { node: number; edge: number };

function staticObjectiveCost(
  candidate: OptimizerCandidate, post: OptimizerPost, options: OptimizerOptions,
): number {
  const key = candidate.id + "|" + post.family;
  const priority = options.individualObjectivePriorities?.get(key);
  if (priority !== undefined) return -priority;
  const target = options.individualObjectiveTargets?.get(key);
  if (target === undefined || target <= 0) return 0;
  const actual = options.individualObjectiveProgress?.get(key) || 0;
  return 30 * Math.max(-3, Math.min(3, 1 - 2 * (target - actual)));
}

/**
 * Successive shortest augmenting paths on a unit-capacity bipartite graph.
 * A residual path can reassign earlier posts to free a specialist. For static
 * per-agent scoring, each shortest residual augmentation preserves minimum
 * lexicographic cost at its cardinality. Stopping only when no path remains
 * therefore gives maximum coverage and the globally best cost for that sheet.
 *
 * The budget limits *cost optimization* (scans of reachable residual vertices).
 * If exhausted, unweighted augmentations still guarantee maximum coverage,
 * but the final cost is explicitly reported as not proven optimal.
 */
function optimizeStaticAssignments(options: OptimizerOptions): OptimizerResult {
  const { posts, candidateMap, maxNodes = 50_000 } = options;
  const ordered = [...posts].sort((a,b) =>
    (candidateMap.get(a.id)?.length ?? 0) - (candidateMap.get(b.id)?.length ?? 0) ||
    a.sortOrder-b.sortOrder || a.vehicle.localeCompare(b.vehicle) || a.id.localeCompare(b.id));
  const agentIds = [...new Set(ordered.flatMap(post => (candidateMap.get(post.id) || []).map(c => c.id)))].sort();
  const source = 0;
  const firstAgent = 1 + ordered.length;
  const sink = firstAgent + agentIds.length;
  const graph: FlowEdge[][] = Array.from({ length: sink+1 }, () => []);
  const agentNodes = new Map(agentIds.map((id,i) => [id,firstAgent+i]));
  const links: { post: OptimizerPost; candidate: OptimizerCandidate; edge: FlowEdge; raw: LexCost }[] = [];

  function connect(from: number, to: number, cost: LexCost): FlowEdge {
    const forward: FlowEdge = { to, reverse: graph[to].length, capacity: 1, cost };
    const backward: FlowEdge = { to: from, reverse: graph[from].length, capacity: 0, cost: reverseCost(cost) };
    graph[from].push(forward);
    graph[to].push(backward);
    return forward;
  }

  for (const [i,post] of ordered.entries()) {
    const node = i+1;
    connect(source,node,zeroCost());
    const candidates = [...(candidateMap.get(post.id) || [])].sort((a,b) => a.id.localeCompare(b.id));
    const seen = new Set<string>();
    for (const candidate of candidates) {
      if (seen.has(candidate.id)) continue;
      seen.add(candidate.id);
      const raw: LexCost = [
        candidate.sameDayVsavPenalty,
        staticObjectiveCost(candidate,post,options),
        candidate.nightVsavPenalty + (candidate.lastFamilies.has(post.family) ? 18 : 0) +
          candidate.sameRoleCount*8 + candidate.totalAssignments*0.15,
      ];
      const cost: LexCost = [Math.round(raw[0]*100), Math.round(raw[1]*1_000_000), Math.round(raw[2]*100)];
      const edge = connect(node,agentNodes.get(candidate.id)!,cost);
      links.push({post,candidate,edge,raw});
    }
  }
  for (const id of agentIds) connect(agentNodes.get(id)!,sink,zeroCost());

  let visitedNodes = 0;
  let filledCount = 0;
  let searchLimitReached = false;
  const budget = Math.max(0,Math.floor(maxNodes));

  function shortestPath(): Previous[] | null | "limit" {
    const distances: (LexCost | undefined)[] = new Array(graph.length);
    const previous: Previous[] = new Array(graph.length);
    distances[source] = zeroCost();
    // Bellman–Ford is valid even when residual reverse edges are negative.
    for (let pass=0; pass<graph.length-1; pass++) {
      let changed = false;
      for (let node=0; node<graph.length; node++) {
        const distance = distances[node];
        if (!distance || node===sink) continue;
        if (visitedNodes >= budget) return "limit";
        visitedNodes++;
        for (const [index,edge] of graph[node].entries()) {
          if (!edge.capacity || edge.to===source) continue;
          const next = addCost(distance,edge.cost);
          const current = distances[edge.to];
          if (current && compareCost(next,current)>=0) continue;
          distances[edge.to] = next;
          previous[edge.to] = {node,edge:index};
          changed = true;
        }
      }
      if (!changed) break;
    }
    return previous[sink] ? previous : null;
  }

  // This fallback only supplies cardinality when the cost proof is incomplete.
  // It never bypasses the eligibility edges, and uses the same residual graph.
  function anyPath(): Previous[] | null {
    const previous: Previous[] = new Array(graph.length);
    const seen = new Set([source]);
    const queue = [source];
    for (let cursor=0; cursor<queue.length; cursor++) {
      const node = queue[cursor];
      for (const [index,edge] of graph[node].entries()) {
        if (!edge.capacity || seen.has(edge.to)) continue;
        seen.add(edge.to);
        previous[edge.to] = {node,edge:index};
        if (edge.to===sink) return previous;
        queue.push(edge.to);
      }
    }
    return null;
  }

  function augment(previous: Previous[]) {
    let node = sink;
    while (node!==source) {
      const step = previous[node];
      const edge = graph[step.node][step.edge];
      edge.capacity = 0;
      graph[node][edge.reverse].capacity = 1;
      node = step.node;
    }
    filledCount++;
  }

  const upperBound = Math.min(ordered.length,agentIds.length);
  while (filledCount < upperBound) {
    const path = searchLimitReached ? anyPath() : shortestPath();
    if (path==="limit") {
      searchLimitReached = true;
      continue;
    }
    if (!path) break;
    augment(path);
  }

  const assignments = new Map<string, OptimizerCandidate>();
  let score = 0;
  for (const link of links) {
    if (link.edge.capacity===0) {
      assignments.set(link.post.id,link.candidate);
      score += link.raw[0]+link.raw[1]+link.raw[2];
    }
  }
  return {assignments,visitedNodes,filledCount:assignments.size,score,searchLimitReached};
}

/** Application calls supply static individual priorities. The earlier solver
 * remains available only for legacy aggregate grade goals, whose marginal cost
 * can change within a sheet and cannot be modeled by the static edge costs. */
export function optimizeAssignments(options: OptimizerOptions): OptimizerResult {
  const usesDynamicGradeGoal = options.posts.some(post =>
    (options.candidateMap.get(post.id) || []).some(candidate => {
      const key = candidate.id+"|"+post.family;
      return !options.individualObjectivePriorities?.has(key) &&
        !options.individualObjectiveTargets?.has(key) &&
        (options.objectiveTargets?.get(candidate.grade+"|"+post.family) || 0)>0;
    }));
  return usesDynamicGradeGoal ? optimizeLegacyAssignments(options) : optimizeStaticAssignments(options);
}
