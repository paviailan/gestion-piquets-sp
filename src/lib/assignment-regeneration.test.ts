import test from "node:test";
import assert from "node:assert/strict";
import { createRegenerationPlan } from "./assignment-regeneration.ts";

const post = (postKey: string) => ({ postKey, vehicle: postKey });
const assignment = (id: string, agentId: string, postKey: string, overrides: { locked?: boolean; manual?: boolean } = {}) => ({
  id, agentId, postKey, locked: overrides.locked ?? false, manual: overrides.manual ?? false,
});

test("une affectation verrouillée est conservée et son poste est exclu de la régénération", () => {
  const plan = createRegenerationPlan(
    [assignment("a1", "agent-1", "VSAV1|chef", { locked: true })],
    [post("VSAV1|chef"), post("VSAV1|conducteur")],
  );
  assert.equal(plan.protectedAssignments.length, 1);
  assert.deepEqual(plan.postsToGenerate.map((item) => item.postKey), ["VSAV1|conducteur"]);
  assert.equal(plan.protectedAgents.has("agent-1"), true);
});

test("une affectation manuelle reste protégée même si elle n'est pas verrouillée", () => {
  const plan = createRegenerationPlan(
    [assignment("a1", "agent-1", "EPC|équipier", { manual: true })],
    [post("EPC|équipier"), post("EPC|chef")],
  );
  assert.equal(plan.protectedAssignments.length, 1);
  assert.deepEqual(plan.postsToGenerate.map((item) => item.postKey), ["EPC|chef"]);
});

test("les anciennes affectations automatiques sont celles à remplacer", () => {
  const plan = createRegenerationPlan(
    [
      assignment("auto-1", "agent-1", "VSAV1|chef"),
      assignment("manual-1", "agent-2", "VSAV1|conducteur", { manual: true }),
    ],
    [post("VSAV1|chef"), post("VSAV1|conducteur"), post("VSAV1|équipier")],
  );
  assert.deepEqual(plan.generatedAssignments.map((item) => item.id), ["auto-1"]);
  assert.deepEqual(plan.postsToGenerate.map((item) => item.postKey), ["VSAV1|chef", "VSAV1|équipier"]);
});

test("deux affectations protégées sur le même agent signalent un conflit", () => {
  const plan = createRegenerationPlan(
    [
      assignment("a1", "agent-1", "VSAV1|chef", { locked: true }),
      assignment("a2", "agent-1", "VSAV2|chef", { manual: true }),
    ],
    [post("VSAV1|chef"), post("VSAV2|chef")],
  );
  assert.equal(plan.conflict, "duplicate_agent");
});

test("deux affectations protégées sur le même poste signalent un conflit", () => {
  const plan = createRegenerationPlan(
    [
      assignment("a1", "agent-1", "VSAV1|chef", { locked: true }),
      assignment("a2", "agent-2", "VSAV1|chef", { manual: true }),
    ],
    [post("VSAV1|chef")],
  );
  assert.equal(plan.conflict, "duplicate_post");
});

test("une régénération sans affectation protégée reprend tous les postes", () => {
  const plan = createRegenerationPlan(
    [assignment("a1", "agent-1", "VSAV1|chef")],
    [post("VSAV1|chef"), post("VSAV2|chef")],
  );
  assert.equal(plan.protectedAssignments.length, 0);
  assert.equal(plan.protectedAgents.size, 0);
  assert.equal(plan.postsToGenerate.length, 2);
});
