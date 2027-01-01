import test from "node:test";
import assert from "node:assert/strict";
import { selectDemoAgents } from "./demo-selection.ts";
const fixtures=Array.from({length:30},(_,i)=>({id:String(i+1),matricule:"DEMO-"+String(i+1).padStart(3,"0"),active:true}));
test("les scénarios fictifs respectent les matricules prédéfinis sans saisir de fichier",()=>{
  assert.equal(selectDemoAgents(fixtures,"complete").length,30);
  const selected=selectDemoAgents(fixtures,"without_chiefs");
  assert.equal(selected.length,12);
  assert.equal(selected[0].matricule,"DEMO-009");
  assert.equal(selected.at(-1)?.matricule,"DEMO-020");
});
test("ne sélectionne pas d'agent archivé, de matricule réel ni de numéro de démonstration imprévu",()=>{
  const roster=[{...fixtures[8],active:false},{id:"real",matricule:"12345",active:true},{id:"outside",matricule:"DEMO-999",active:true},fixtures[9]];
  assert.deepEqual(selectDemoAgents(roster,"without_chiefs").map(a=>a.id),["10"]);
});
