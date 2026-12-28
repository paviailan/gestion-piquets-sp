export type ExistingAssignment = {
  id: string;
  agentId: string;
  postKey: string;
  locked: boolean;
  manual: boolean;
};

export type RegenerationPlan<TPost> = {
  protectedAssignments: ExistingAssignment[];
  generatedAssignments: ExistingAssignment[];
  protectedAgents: Set<string>;
  protectedPostKeys: Set<string>;
  postsToGenerate: TPost[];
  conflict: "duplicate_agent" | "duplicate_post" | null;
};

/**
 * Keeps manual/locked assignments intact and regenerates only the remaining posts.
 * Conflicting protected assignments are reported instead of silently discarded.
 */
export function createRegenerationPlan<TPost extends { postKey: string }>(
  existing: ExistingAssignment[],
  posts: TPost[],
): RegenerationPlan<TPost> {
  const protectedAssignments = existing.filter((item) => item.locked || item.manual);
  const generatedAssignments = existing.filter((item) => !item.locked && !item.manual);
  const protectedAgents = new Set<string>();
  const protectedPostKeys = new Set<string>();
  let conflict: RegenerationPlan<TPost>["conflict"] = null;

  for (const item of protectedAssignments) {
    if (protectedAgents.has(item.agentId)) conflict = "duplicate_agent";
    if (protectedPostKeys.has(item.postKey) && !conflict) conflict = "duplicate_post";
    protectedAgents.add(item.agentId);
    protectedPostKeys.add(item.postKey);
  }

  return {
    protectedAssignments,
    generatedAssignments,
    protectedAgents,
    protectedPostKeys,
    postsToGenerate: posts.filter((post) => !protectedPostKeys.has(post.postKey)),
    conflict,
  };
}
