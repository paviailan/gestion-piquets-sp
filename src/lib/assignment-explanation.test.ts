import test from "node:test";
import assert from "node:assert/strict";
import { createAssignmentExplanation, type ExplanationCandidate } from "./assignment-explanation.ts";

const a: ExplanationCandidate = { id:"a", grade:"caporal", regime:"24h", lastFamilies:new Set(["EPC"]), sameRoleCount:1, nightVsavCount:2, nightVsavPenalty:12, sameDayVsavPenalty:0 };
const b: ExplanationCandidate = { ...a, id:"b", lastFamilies:new Set(["VSAV"]), sameDayVsavPenalty:0 };
const input = {
  generatedAt:"2027-01-01T10:00:00.000Z", year:2027, candidate:a, family:"VSAV", competencyCode:"VSAV_CONDUCTEUR", shift:"nuit" as const,
  presences:20, familyAssignments:8, objective:{grade:"caporal",family:"VSAV",mode:"percentage",targetCount:null,targetPercent:70},
  candidates:[a,b], selectedAgentIds:new Set(["a","b"]), priorityByAgent:new Map([["a",30],["b",10]]), searchLimitReached:false,
};
test("la justification conserve le taux, la cible, l'écart et la projection utilisés",()=>{
  const x = createAssignmentExplanation(input);
  assert.equal(x.actualPercent,40); assert.deepEqual(x.objective,{mode:"percentage",target:70,gap:-30,enabled:true});
  assert.equal(x.projectedPercent,42.9); assert.equal(x.nightVsavCount,2); assert.equal(x.otherPostsCount,1);
  assert.equal(x.higherPriorityCount,0); assert.deepEqual(x.lastFamilies,["EPC"]); assert.equal(x.agentId,"a");
});
test("la justification distingue les candidats mieux classés mais affectés ailleurs",()=>{
  const c={...b,id:"c"};
  const x=createAssignmentExplanation({...input,candidates:[a,b,c],priorityByAgent:new Map([["a",10],["b",30],["c",35]])});
  assert.equal(x.higherPriorityCount,2);assert.equal(x.higherPriorityOtherPostsCount,1);assert.equal(x.eligibleCount,3);
});
test("une pénalité 24h prime sur le déficit individuel dans le classement expliqué",()=>{
  const x=createAssignmentExplanation({...input,candidate:{...a,sameDayVsavPenalty:100},candidates:[{...a,sameDayVsavPenalty:100},b]});
  assert.equal(x.doubleVsav,true);assert.equal(x.higherPriorityCount,1);
});
test("une première garde n'est pas affichée comme un taux historique de zéro",()=>{
  const x=createAssignmentExplanation({...input,presences:0,familyAssignments:0});
  assert.equal(x.actualPercent,null);assert.equal(x.objective?.gap,null);assert.equal(x.projectedPercent,100);
});
test("objectif en nombre et objectif absent ou désactivé",()=>{
  const x=createAssignmentExplanation({...input,objective:{...input.objective,mode:"count",targetCount:12,targetPercent:null}});
  assert.deepEqual(x.objective,{mode:"count",target:12,gap:-4,enabled:true});
  assert.equal(createAssignmentExplanation({...input,objective:undefined}).objective,null);
  assert.equal(createAssignmentExplanation({...input,objective:{...input.objective,targetPercent:0}}).objective?.enabled,false);
});
test("la limite de recherche et les gardes de jour sont signalées fidèlement",()=>{
  const x=createAssignmentExplanation({...input,shift:"jour",searchLimitReached:true});
  assert.equal(x.searchLimitReached,true);assert.equal(x.nightVsavCount,null);
});
