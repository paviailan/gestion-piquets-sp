import test from "node:test";
import assert from "node:assert/strict";
import { validateDutySheetAssignments } from "./duty-sheet-validation.ts";

const templates = [
  { vehicle: "VSAV1", family: "VSAV", functionName: "chef", competencyCode: "VSAV_CHEF" },
  { vehicle: "VSAV1", family: "VSAV", functionName: "conducteur", competencyCode: "VSAV_COND" },
];
const assignments = [
  { ...templates[0], agentId: "a1", active: true, grade: "sergent" },
  { ...templates[1], agentId: "a2", active: true, grade: "caporal" },
];
const qualifications = [
  { agentId: "a1", code: "VSAV_CHEF", requiresChiefGrade: true },
  { agentId: "a2", code: "VSAV_COND", requiresChiefGrade: false },
];
const base = {
  templates,
  assignments,
  presentAgentIds: new Set(["a1", "a2"]),
  qualifications,
};

test("une feuille complète et qualifiée est validable", () => {
  assert.deepEqual(validateDutySheetAssignments(base), { issue: null, missingPosts: [] });
});
test("une configuration sans poste actif est refusée", () => {
  assert.equal(validateDutySheetAssignments({ ...base, templates: [] }).issue, "no_templates");
});
test("un poste non pourvu est signalé", () => {
  const result = validateDutySheetAssignments({ ...base, assignments: [assignments[0]] });
  assert.equal(result.issue, "missing_posts");
  assert.deepEqual(result.missingPosts, ["VSAV1 · conducteur"]);
});
test("un agent absent ou archivé est refusé", () => {
  assert.equal(validateDutySheetAssignments({
    ...base,
    assignments: [{ ...assignments[0], active: false }, assignments[1]],
  }).issue, "agent_not_present_or_inactive");
  assert.equal(validateDutySheetAssignments({
    ...base,
    presentAgentIds: new Set(["a1"]),
  }).issue, "agent_not_present_or_inactive");
});
test("un agent ne peut pas occuper deux postes", () => {
  assert.equal(validateDutySheetAssignments({
    ...base,
    assignments: [assignments[0], { ...assignments[1], agentId: "a1" }],
  }).issue, "duplicate_agent");
});
test("une compétence absente ou un grade chef interdit bloque la validation", () => {
  assert.equal(validateDutySheetAssignments({
    ...base,
    qualifications: [qualifications[1]],
  }).issue, "invalid_qualification");
  assert.equal(validateDutySheetAssignments({
    ...base,
    assignments: [{ ...assignments[0], grade: "caporal" }, assignments[1]],
  }).issue, "invalid_qualification");
});
test("un poste qui ne figure plus dans le modèle est refusé", () => {
  assert.equal(validateDutySheetAssignments({
    ...base,
    assignments: [{ ...assignments[0], vehicle: "FPT" }, assignments[1]],
  }).issue, "invalid_post");
});
test("un doublon de poste ou un nombre incohérent est refusé", () => {
  assert.equal(validateDutySheetAssignments({
    ...base,
    assignments: [assignments[0], { ...assignments[1], agentId: "a1", functionName: "chef", competencyCode: "VSAV_CHEF" }],
  }).issue, "duplicate_agent");
  assert.equal(validateDutySheetAssignments({
    ...base,
    assignments: [...assignments, { ...assignments[1], agentId: "a3", vehicle: "VSAV2" }],
    presentAgentIds: new Set(["a1", "a2", "a3"]),
    qualifications: [...qualifications, { agentId: "a3", code: "VSAV_COND", requiresChiefGrade: false }],
  }).issue, "invalid_post");
});
