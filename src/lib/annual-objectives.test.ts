import test from "node:test";
import assert from "node:assert/strict";
import {
  aggregateAnnualObjectiveCounts,
  calculateAnnualObjectiveMetrics,
} from "./annual-objectives.ts";

test("les présences jour et nuit alimentent un dénominateur commun par grade", () => {
  const { presenceCounts } = aggregateAnnualObjectiveCounts(
    Array.from({ length: 10 }, () => ({ grade: "caporal" })),
    [],
  );
  assert.equal(presenceCounts.get("caporal"), 10);
});

test("les affectations sont agrégées par famille, sans distinguer fonction ni service", () => {
  const { assignmentCounts } = aggregateAnnualObjectiveCounts(
    [],
    [
      { grade: "caporal", family: "VSAV" },
      { grade: "caporal", family: "VSAV" },
      { grade: "caporal", family: "VSAV" },
      { grade: "caporal", family: "VSAV" },
      { grade: "caporal", family: "VSAV" },
      { grade: "caporal", family: "EPC" },
    ],
  );
  assert.equal(assignmentCounts.get("caporal|VSAV"), 5);
  assert.equal(assignmentCounts.get("caporal|EPC"), 1);
});

test("5 affectations VSAV pour 10 présences donnent 50 pour cent", () => {
  const { presenceCounts, assignmentCounts } = aggregateAnnualObjectiveCounts(
    Array.from({ length: 10 }, () => ({ grade: "caporal" })),
    Array.from({ length: 5 }, () => ({ grade: "caporal", family: "VSAV" })),
  );
  const metrics = calculateAnnualObjectiveMetrics(
    { grade: "caporal", family: "VSAV", mode: "percentage", targetCount: null, targetPercent: 70 },
    presenceCounts,
    assignmentCounts,
  );
  assert.deepEqual(metrics, { presenceCount: 10, actualCount: 5, calculatedTarget: 7, actualPercent: 50 });
});

test("un objectif en nombre conserve sa cible fixe", () => {
  const { presenceCounts, assignmentCounts } = aggregateAnnualObjectiveCounts(
    Array.from({ length: 20 }, () => ({ grade: "sergent" })),
    [],
  );
  const metrics = calculateAnnualObjectiveMetrics(
    { grade: "sergent", family: "FPT", mode: "count", targetCount: 12, targetPercent: null },
    presenceCounts,
    assignmentCounts,
  );
  assert.equal(metrics.calculatedTarget, 12);
  assert.equal(metrics.actualPercent, 0);
});

test("aucune présence ne produit pas de division par zéro", () => {
  const metrics = calculateAnnualObjectiveMetrics(
    { grade: "caporal", family: "VSAV", mode: "percentage", targetCount: null, targetPercent: 70 },
    new Map(),
    new Map(),
  );
  assert.deepEqual(metrics, { presenceCount: 0, actualCount: 0, calculatedTarget: 0, actualPercent: 0 });
});
