import test from "node:test";
import assert from "node:assert/strict";
import { isEligibleForPost } from "./assignment-eligibility.ts";

const post = { competencyCode: "VSAV_CHEF", requiresChiefGrade: true };
const qualified = new Set(["VSAV_CHEF"]);

test("agent actif, présent, qualifié et grade autorisé", () => {
  assert.equal(isEligibleForPost({ active: true, present: true, grade: "sergent" }, qualified, post), true);
});
test("un agent absent est refusé", () => {
  assert.equal(isEligibleForPost({ active: true, present: false, grade: "sergent" }, qualified, post), false);
});
test("un agent inactif est refusé", () => {
  assert.equal(isEligibleForPost({ active: false, present: true, grade: "sergent" }, qualified, post), false);
});
test("une compétence manquante bloque l'affectation", () => {
  assert.equal(isEligibleForPost({ active: true, present: true, grade: "sergent" }, new Set(), post), false);
});
test("un caporal ne peut pas être chef lorsque le grade est restreint", () => {
  assert.equal(isEligibleForPost({ active: true, present: true, grade: "caporal" }, qualified, post), false);
});
test("un caporal qualifié peut occuper un poste sans restriction chef", () => {
  assert.equal(isEligibleForPost({ active: true, present: true, grade: "caporal" }, new Set(["VSAV_EQUIPIER"]), { competencyCode: "VSAV_EQUIPIER", requiresChiefGrade: false }), true);
});
test("les quatre grades autorisés sont acceptés, les grades inférieurs sont refusés", () => {
  for (const grade of ["sergent", "sergent_chef", "adjudant", "adjudant_chef"]) {
    assert.equal(isEligibleForPost({ active: true, present: true, grade }, qualified, post), true, grade);
  }
  for (const grade of ["sapeur", "caporal", "caporal_chef"]) {
    assert.equal(isEligibleForPost({ active: true, present: true, grade }, qualified, post), false, grade);
  }
});
