import test from "node:test";
import assert from "node:assert/strict";
import { optimizeAssignments, type OptimizerCandidate, type OptimizerPost } from "./assignment-optimizer.ts";

function candidate(id: string, overrides: Partial<OptimizerCandidate> = {}): OptimizerCandidate {
  return {
    id,
    grade: "caporal",
    totalAssignments: 0,
    sameRoleCount: 0,
    lastFamilies: new Set(),
    nightVsavPenalty: 0,
    sameDayVsavPenalty: 0,
    ...overrides,
  };
}

function post(id: string, family = "VSAV", sortOrder = 0): OptimizerPost {
  return { id, family, sortOrder, vehicle: id };
}

test("un agent ne peut être retenu que sur un seul poste", () => {
  const result = optimizeAssignments({
    posts: [post("vsav1"), post("vsav2"), post("epc", "EPC")],
    candidateMap: new Map([
      ["vsav1", [candidate("agent-1")]],
      ["vsav2", [candidate("agent-1")]],
      ["epc", [candidate("agent-1")]],
    ]),
  });

  assert.equal(result.filledCount, 1);
  assert.equal(new Set([...result.assignments.values()].map(item => item.id)).size, 1);
});

test("le moteur maximise le nombre de postes pourvus avant le score", () => {
  const result = optimizeAssignments({
    posts: [post("poste-a"), post("poste-b"), post("poste-c", "EPC")],
    candidateMap: new Map([
      ["poste-a", [candidate("agent-1"), candidate("agent-2")]],
      ["poste-b", [candidate("agent-1"), candidate("agent-2")]],
      ["poste-c", [candidate("agent-3")]],
    ]),
  });

  assert.equal(result.filledCount, 3);
  assert.equal(result.assignments.size, 3);
  assert.equal(new Set([...result.assignments.values()].map(item => item.id)).size, 3);
});

test("un poste sans candidat reste non pourvu au lieu d'inventer une qualification", () => {
  const result = optimizeAssignments({
    posts: [post("vsav"), post("fpt", "FPT")],
    candidateMap: new Map([
      ["vsav", [candidate("agent-1")]],
      ["fpt", []],
    ]),
  });

  assert.equal(result.filledCount, 1);
  assert.equal(result.assignments.has("fpt"), false);
});

test("la pénalité de VSAV nuit oriente le choix vers l'agent le moins sollicité", () => {
  const result = optimizeAssignments({
    posts: [post("vsav-night")],
    candidateMap: new Map([
      ["vsav-night", [
        candidate("agent-deja-sollicite", { nightVsavPenalty: 30 }),
        candidate("agent-moins-sollicite", { nightVsavPenalty: 0 }),
      ]],
    ]),
  });

  assert.equal(result.assignments.get("vsav-night")?.id, "agent-moins-sollicite");
});

test("la rotation de famille reste une préférence et non une interdiction", () => {
  const result = optimizeAssignments({
    posts: [post("vsav")],
    candidateMap: new Map([
      ["vsav", [candidate("agent-rotation", { lastFamilies: new Set(["VSAV"]) })]],
    ]),
  });

  assert.equal(result.filledCount, 1);
  assert.equal(result.assignments.get("vsav")?.id, "agent-rotation");
});

test("les objectifs annuels favorisent temporairement la famille sous son objectif", () => {
  const result = optimizeAssignments({
    posts: [post("vsav")],
    candidateMap: new Map([
      ["vsav", [candidate("agent-a"), candidate("agent-b", { grade: "sergent" })]],
    ]),
    objectiveTargets: new Map([["caporal|VSAV", 2]]),
    objectiveProgress: new Map([["caporal|VSAV", 0]]),
  });

  assert.equal(result.assignments.get("vsav")?.id, "agent-a");
});
