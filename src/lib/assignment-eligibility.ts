export const CHIEF_ELIGIBLE_GRADES = new Set(["sergent", "sergent_chef", "adjudant", "adjudant_chef"]);

export type EligibilityAgent = { active: boolean; present: boolean; grade: string };
export type EligibilityPost = { competencyCode: string; requiresChiefGrade: boolean };

/** Hard eligibility gate: preferences must never override these constraints. */
export function isEligibleForPost(agent: EligibilityAgent, competencyCodes: ReadonlySet<string>, post: EligibilityPost): boolean {
  if (!agent.active || !agent.present) return false;
  if (!competencyCodes.has(post.competencyCode)) return false;
  if (post.requiresChiefGrade && !CHIEF_ELIGIBLE_GRADES.has(agent.grade)) return false;
  return true;
}
