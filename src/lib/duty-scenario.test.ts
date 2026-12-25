import test from "node:test";
import assert from "node:assert/strict";
import { optimizeAssignments, type OptimizerCandidate, type OptimizerPost } from "./assignment-optimizer.ts";
import { isEligibleForPost, type EligibilityPost } from "./assignment-eligibility.ts";

type Agent = {
  id: string;
  grade: string;
  competencies: string[];
  active?: boolean;
  present?: boolean;
};

type DutyPost = OptimizerPost & EligibilityPost;

const dutyPosts: DutyPost[] = [
  { id: "vsav1-chef", family: "VSAV", vehicle: "VSAV1", sortOrder: 1, competencyCode: "VSAV_CHEF", requiresChiefGrade: true },
  { id: "vsav1-conducteur", family: "VSAV", vehicle: "VSAV1", sortOrder: 2, competencyCode: "VSAV_CONDUCTEUR", requiresChiefGrade: false },
  { id: "vsav1-equipier", family: "VSAV", vehicle: "VSAV1", sortOrder: 3, competencyCode: "VSAV_EQUIPIER", requiresChiefGrade: false },
  { id: "vsav2-chef", family: "VSAV", vehicle: "VSAV2", sortOrder: 4, competencyCode: "VSAV_CHEF", requiresChiefGrade: true },
  { id: "vsav2-conducteur", family: "VSAV", vehicle: "VSAV2", sortOrder: 5, competencyCode: "VSAV_CONDUCTEUR", requiresChiefGrade: false },
  { id: "vsav2-equipier", family: "VSAV", vehicle: "VSAV2", sortOrder: 6, competencyCode: "VSAV_EQUIPIER", requiresChiefGrade: false },
  { id: "epc-chef", family: "EPC", vehicle: "EPC", sortOrder: 7, competencyCode: "EPC_CHEF", requiresChiefGrade: true },
  { id: "epc-conducteur", family: "EPC", vehicle: "EPC", sortOrder: 8, competencyCode: "EPC_CONDUCTEUR", requiresChiefGrade: false },
  { id: "epc-equipier", family: "EPC", vehicle: "EPC", sortOrder: 9, competencyCode: "EPC_EQUIPIER", requiresChiefGrade: false },
  { id: "vlpc-conducteur", family: "VLPC", vehicle: "VLPC", sortOrder: 10, competencyCode: "VLPC_CONDUCTEUR", requiresChiefGrade: false },
  { id: "fpt-chef", family: "FPT", vehicle: "FPT", sortOrder: 11, competencyCode: "FPT_CHEF", requiresChiefGrade: true },
  { id: "fpt-conducteur", family: "FPT", vehicle: "FPT", sortOrder: 12, competencyCode: "FPT_CONDUCTEUR", requiresChiefGrade: false },
  { id: "fpt-equipier", family: "FPT", vehicle: "FPT", sortOrder: 13, competencyCode: "FPT_EQUIPIER", requiresChiefGrade: false },
];

function agent(id: string, grade: string, competencies: string[]): Agent {
  return { id, grade, competencies, active: true, present: true };
}

function buildCandidateMap(posts: DutyPost[], agents: Agent[]) {
  const candidateMap = new Map<string, OptimizerCandidate[]>();
  for (const post of posts) {
    candidateMap.set(post.id, agents
      .filter((person) => isEligibleForPost(
        { active: person.active ?? true, present: person.present ?? true, grade: person.grade },
        new Set(person.competencies),
        post,
      ))
      .map((person) => ({
        id: person.id,
        grade: person.grade,
        totalAssignments: 0,
        sameRoleCount: 0,
        lastFamilies: new Set<string>(),
        nightVsavPenalty: 0,
        sameDayVsavPenalty: 0,
      })));
  }
  return candidateMap;
}

test("une garde de jour complète de 13 postes respecte les compétences et les grades chef", () => {
  const agents: Agent[] = [
    agent("chef-1", "sergent", ["VSAV_CHEF", "EPC_CHEF"]),
    agent("chef-2", "sergent_chef", ["VSAV_CHEF", "FPT_CHEF"]),
    agent("chef-3", "adjudant", ["EPC_CHEF", "FPT_CHEF"]),
    agent("chef-4", "adjudant_chef", ["VSAV_CHEF"]),
    agent("conducteur-1", "caporal", ["VSAV_CONDUCTEUR", "VLPC_CONDUCTEUR"]),
    agent("conducteur-2", "caporal_chef", ["VSAV_CONDUCTEUR", "FPT_CONDUCTEUR"]),
    agent("conducteur-3", "caporal", ["EPC_CONDUCTEUR", "FPT_CONDUCTEUR"]),
    agent("conducteur-4", "caporal_chef", ["VLPC_CONDUCTEUR", "EPC_CONDUCTEUR"]),
    agent("conducteur-5", "caporal", ["EPC_CONDUCTEUR", "VLPC_CONDUCTEUR"]),
    agent("equipier-1", "caporal", ["VSAV_EQUIPIER", "FPT_EQUIPIER"]),
    agent("equipier-2", "caporal_chef", ["VSAV_EQUIPIER", "EPC_EQUIPIER"]),
    agent("equipier-3", "caporal", ["EPC_EQUIPIER", "FPT_EQUIPIER"]),
    agent("equipier-4", "caporal_chef", ["VSAV_EQUIPIER", "FPT_EQUIPIER"]),
    agent("equipier-5", "caporal", ["VSAV_EQUIPIER", "EPC_EQUIPIER"]),
  ];

  const result = optimizeAssignments({
    posts: dutyPosts,
    candidateMap: buildCandidateMap(dutyPosts, agents),
  });

  assert.equal(result.filledCount, 13);
  assert.equal(result.assignments.size, 13);
  assert.equal(new Set([...result.assignments.values()].map((item) => item.id)).size, 13);

  for (const post of dutyPosts) {
    const assigned = result.assignments.get(post.id);
    assert.ok(assigned, `Le poste ${post.id} doit être pourvu`);
    const sourceAgent = agents.find((item) => item.id === assigned.id);
    assert.ok(sourceAgent?.competencies.includes(post.competencyCode), `Compétence absente pour ${post.id}`);
    if (post.requiresChiefGrade) {
      assert.ok(["sergent", "sergent_chef", "adjudant", "adjudant_chef"].includes(assigned.grade));
    }
  }
});

test("avec un effectif réduit, le moteur laisse les postes impossibles vacants sans doublon", () => {
  const agents: Agent[] = [
    agent("chef-1", "sergent", ["VSAV_CHEF", "EPC_CHEF"]),
    agent("chef-2", "adjudant", ["FPT_CHEF"]),
    agent("conducteur-1", "caporal", ["VSAV_CONDUCTEUR", "VLPC_CONDUCTEUR"]),
    agent("conducteur-2", "caporal_chef", ["FPT_CONDUCTEUR"]),
    agent("equipier-1", "caporal", ["VSAV_EQUIPIER"]),
    agent("equipier-2", "caporal_chef", ["EPC_EQUIPIER"]),
    agent("equipier-3", "caporal", ["FPT_EQUIPIER"]),
  ];

  const result = optimizeAssignments({
    posts: dutyPosts,
    candidateMap: buildCandidateMap(dutyPosts, agents),
  });

  assert.equal(result.filledCount, 7);
  assert.equal(new Set([...result.assignments.values()].map((item) => item.id)).size, 7);
  for (const [postId, assigned] of result.assignments) {
    const post = dutyPosts.find((item) => item.id === postId)!;
    const sourceAgent = agents.find((item) => item.id === assigned.id)!;
    assert.ok(sourceAgent.competencies.includes(post.competencyCode));
    if (post.requiresChiefGrade) {
      assert.ok(["sergent", "sergent_chef", "adjudant", "adjudant_chef"].includes(assigned.grade));
    }
  }
});


test("sur une garde de nuit, un agent 24 h déjà affecté au VSAV de jour est évité si une alternative existe", () => {
  const dayVsavAgent = {
    id: "agent-24h-deja-vsav-jour",
    grade: "caporal",
    totalAssignments: 1,
    sameRoleCount: 0,
    lastFamilies: new Set<string>(),
    nightVsavPenalty: 0,
    sameDayVsavPenalty: 100,
  };
  const alternativeAgent = {
    id: "agent-autre",
    grade: "caporal_chef",
    totalAssignments: 1,
    sameRoleCount: 0,
    lastFamilies: new Set<string>(),
    nightVsavPenalty: 0,
    sameDayVsavPenalty: 0,
  };

  const result = optimizeAssignments({
    posts: [{ id: "vsav-nuit", family: "VSAV", vehicle: "VSAV1", sortOrder: 1 }],
    candidateMap: new Map([["vsav-nuit", [dayVsavAgent, alternativeAgent]]]),
  });

  assert.equal(result.assignments.get("vsav-nuit")?.id, "agent-autre");
});

test("la règle 24 h reste une préférence : le seul agent qualifié peut être affecté au VSAV de nuit", () => {
  const onlyQualifiedAgent = {
    id: "agent-24h-seul-qualifie",
    grade: "caporal",
    totalAssignments: 1,
    sameRoleCount: 0,
    lastFamilies: new Set<string>(),
    nightVsavPenalty: 0,
    sameDayVsavPenalty: 100,
  };

  const result = optimizeAssignments({
    posts: [{ id: "vsav-nuit", family: "VSAV", vehicle: "VSAV1", sortOrder: 1 }],
    candidateMap: new Map([["vsav-nuit", [onlyQualifiedAgent]]]),
  });

  assert.equal(result.filledCount, 1);
  assert.equal(result.assignments.get("vsav-nuit")?.id, "agent-24h-seul-qualifie");
});

test("la préférence de grade pour le VSAV de nuit départage deux agents à historique égal", () => {
  const result = optimizeAssignments({
    posts: [{ id: "vsav-nuit", family: "VSAV", vehicle: "VSAV1", sortOrder: 1 }],
    candidateMap: new Map([["vsav-nuit", [
      {
        id: "grade-superieur",
        grade: "sergent_chef",
        totalAssignments: 0,
        sameRoleCount: 0,
        lastFamilies: new Set<string>(),
        nightVsavPenalty: 2,
        sameDayVsavPenalty: 0,
      },
      {
        id: "caporal",
        grade: "caporal",
        totalAssignments: 0,
        sameRoleCount: 0,
        lastFamilies: new Set<string>(),
        nightVsavPenalty: 0,
        sameDayVsavPenalty: 0,
      },
    ]])],
  });

  assert.equal(result.assignments.get("vsav-nuit")?.id, "caporal");
});
