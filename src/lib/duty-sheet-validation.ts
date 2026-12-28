export type DutyPostDefinition = {
  vehicle: string;
  family: string;
  functionName: string;
  competencyCode: string;
};

export type DutyAssignmentForValidation = DutyPostDefinition & {
  agentId: string;
  active: boolean;
  grade: string;
};

export type DutyQualificationForValidation = {
  agentId: string;
  code: string;
  requiresChiefGrade: boolean;
};

export type DutySheetValidationIssue =
  | "no_templates"
  | "missing_posts"
  | "agent_not_present_or_inactive"
  | "duplicate_agent"
  | "invalid_qualification"
  | "invalid_post"
  | "post_count_mismatch";

const chiefGrades = new Set(["sergent", "sergent_chef", "adjudant", "adjudant_chef"]);
const postKey = (post: DutyPostDefinition) =>
  [post.vehicle, post.family, post.functionName, post.competencyCode].join("|");

/** Pure validation gate shared by the API and automated scenario tests. */
export function validateDutySheetAssignments(input: {
  templates: DutyPostDefinition[];
  assignments: DutyAssignmentForValidation[];
  presentAgentIds: ReadonlySet<string>;
  qualifications: DutyQualificationForValidation[];
}): { issue: DutySheetValidationIssue | null; missingPosts: string[] } {
  const { templates, assignments, presentAgentIds, qualifications } = input;
  if (!templates.length) return { issue: "no_templates", missingPosts: [] };

  const assignmentCounts = new Map<string, number>();
  for (const assignment of assignments) {
    const key = postKey(assignment);
    assignmentCounts.set(key, (assignmentCounts.get(key) || 0) + 1);
  }
  const missing = templates.filter(template => !assignmentCounts.has(postKey(template)));
  if (missing.length) {
    return {
      issue: "missing_posts",
      missingPosts: missing.map(post => post.vehicle + " · " + post.functionName),
    };
  }

  if (assignments.some(row => !presentAgentIds.has(row.agentId) || !row.active)) {
    return { issue: "agent_not_present_or_inactive", missingPosts: [] };
  }
  if (new Set(assignments.map(row => row.agentId)).size !== assignments.length) {
    return { issue: "duplicate_agent", missingPosts: [] };
  }

  const templateKeys = new Set(templates.map(postKey));
  if (assignments.some(row => !templateKeys.has(postKey(row)))) {
    return { issue: "invalid_post", missingPosts: [] };
  }

  const validQualification = (row: DutyAssignmentForValidation) =>
    qualifications.some(qualification =>
      qualification.agentId === row.agentId &&
      qualification.code === row.competencyCode &&
      (!qualification.requiresChiefGrade || chiefGrades.has(row.grade))
    );
  if (assignments.some(row => !validQualification(row))) {
    return { issue: "invalid_qualification", missingPosts: [] };
  }

  if (
    assignments.length !== templates.length ||
    new Set(assignments.map(postKey)).size !== assignments.length
  ) {
    return { issue: "post_count_mismatch", missingPosts: [] };
  }

  return { issue: null, missingPosts: [] };
}
