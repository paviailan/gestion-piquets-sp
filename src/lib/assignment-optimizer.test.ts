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

test("un agent polyvalent est conservé pour le poste qui n'a pas d'alternative", () => {
  const result = optimizeAssignments({
    posts: [post("poste-polyvalent", "VSAV", 1), post("poste-specialise", "EPC", 2)],
    candidateMap: new Map([
      ["poste-polyvalent", [candidate("agent-polyvalent"), candidate("agent-vsav")]],
      ["poste-specialise", [candidate("agent-polyvalent")]],
    ]),
  });

  assert.equal(result.filledCount, 2);
  assert.equal(result.assignments.get("poste-specialise")?.id, "agent-polyvalent");
  assert.equal(result.assignments.get("poste-polyvalent")?.id, "agent-vsav");
});

test("l'historique de rotation est évalué par famille de véhicule", () => {
  const result = optimizeAssignments({
    posts: [post("poste-vsav", "VSAV")],
    candidateMap: new Map([
      ["poste-vsav", [
        candidate("deja-vsav", { lastFamilies: new Set(["VSAV"]) }),
        candidate("vient-fpt", { lastFamilies: new Set(["FPT"]) }),
      ]],
    ]),
  });

  assert.equal(result.assignments.get("poste-vsav")?.id, "vient-fpt");
});

test("un objectif annuel déjà dépassé ne bloque jamais un poste", () => {
  const result = optimizeAssignments({
    posts: [post("poste-vsav", "VSAV")],
    candidateMap: new Map([
      ["poste-vsav", [candidate("agent-au-dessus", { grade: "caporal" })]],
    ]),
    objectiveTargets: new Map([["caporal|VSAV", 2]]),
    objectiveProgress: new Map([["caporal|VSAV", 12]]),
  });

  assert.equal(result.filledCount, 1);
  assert.equal(result.assignments.get("poste-vsav")?.id, "agent-au-dessus");
});

test("le moteur produit le même résultat pour les mêmes données", () => {
  const options = {
    posts: [post("a", "VSAV", 1), post("b", "EPC", 2), post("c", "FPT", 3)],
    candidateMap: new Map([
      ["a", [candidate("agent-1"), candidate("agent-2")]],
      ["b", [candidate("agent-1"), candidate("agent-3")]],
      ["c", [candidate("agent-2"), candidate("agent-3")]],
    ]),
  };

  const first = optimizeAssignments(options);
  const second = optimizeAssignments(options);
  assert.deepEqual([...first.assignments].map(([key, value]) => [key, value.id]), [...second.assignments].map(([key, value]) => [key, value.id]));
});

test("la pénalité 24 h reste secondaire par rapport au remplissage des postes", () => {
  const result = optimizeAssignments({
    posts: [post("vsav-nuit")],
    candidateMap: new Map([
      ["vsav-nuit", [candidate("agent-24h", { sameDayVsavPenalty: 100 }), candidate("agent-alternative")]],
    ]),
  });

  assert.equal(result.filledCount, 1);
  assert.equal(result.assignments.get("vsav-nuit")?.id, "agent-alternative");
});


test("la limite de recherche n’est jamais dépassée", () => {
  const result = optimizeAssignments({
    posts: [post("poste-a"), post("poste-b"), post("poste-c")],
    candidateMap: new Map([
      ["poste-a", [candidate("agent-1"), candidate("agent-2")]],
      ["poste-b", [candidate("agent-1"), candidate("agent-2")]],
      ["poste-c", [candidate("agent-3")]],
    ]),
    maxNodes: 2,
  });

  assert.ok(result.visitedNodes <= 2);
  assert.equal(result.searchLimitReached, true);
});


test("la recherche signale quand elle a atteint sa limite", () => {
  const result = optimizeAssignments({
    posts: [post("poste-a")],
    candidateMap: new Map([["poste-a", [candidate("agent-1")]]]),
    maxNodes: 10,
  });

  assert.equal(result.searchLimitReached, false);
});

test("à grade et qualifications égaux, l'agent en retard sur sa cible VSAV est prioritaire", () => {
  const result = optimizeAssignments({
    posts: [post("vsav")],
    candidateMap: new Map([["vsav", [candidate("a-en-avance"), candidate("z-en-retard")]]]),
    individualObjectiveTargets: new Map([["a-en-avance|VSAV", 7.7], ["z-en-retard|VSAV", 7.7]]),
    individualObjectiveProgress: new Map([["a-en-avance|VSAV", 8], ["z-en-retard|VSAV", 4]]),
  });
  assert.equal(result.assignments.get("vsav")?.id, "z-en-retard");
});
test("la cible individuelle ne peut pas empêcher un poste d'être pourvu", () => {
  const result = optimizeAssignments({
    posts:[post("vsav")], candidateMap:new Map([["vsav",[candidate("seul-agent")]]]),
    individualObjectiveTargets:new Map([["seul-agent|VSAV",1.4]]),
    individualObjectiveProgress:new Map([["seul-agent|VSAV",7]]),
  });
  assert.equal(result.filledCount,1);
});

test("la priorité en pourcentage départage les agents même lorsque les volumes de gardes diffèrent", () => {
  const result = optimizeAssignments({
    posts:[post("vsav")], candidateMap:new Map([["vsav",[candidate("a-60-pourcent",{totalAssignments:100}),candidate("z-40-pourcent",{totalAssignments:5,sameRoleCount:20})]]]),
    individualObjectivePriorities:new Map([["a-60-pourcent|VSAV",10],["z-40-pourcent|VSAV",30]]),
  });
  assert.equal(result.assignments.get("vsav")?.id,"z-40-pourcent");
});
test("le déficit individuel ne justifie pas un double VSAV sur 24 h lorsqu'une alternative existe", () => {
  const result = optimizeAssignments({
    posts:[post("vsav")],candidateMap:new Map([["vsav",[candidate("agent-24h",{sameDayVsavPenalty:100}),candidate("agent-alternative")]]]),
    individualObjectivePriorities:new Map([["agent-24h|VSAV",70],["agent-alternative|VSAV",-30]]),
  });
  assert.equal(result.assignments.get("vsav")?.id,"agent-alternative");
});
test("à déficit identique, la rotation et l'historique de nuit départagent", () => {
  const result = optimizeAssignments({
    posts:[post("vsav")],candidateMap:new Map([["vsav",[candidate("agent-deja-sollicite",{nightVsavPenalty:24}),candidate("agent-moins-sollicite")]]]),
    individualObjectivePriorities:new Map([["agent-deja-sollicite|VSAV",20],["agent-moins-sollicite|VSAV",20]]),
  });
  assert.equal(result.assignments.get("vsav")?.id,"agent-moins-sollicite");
});
