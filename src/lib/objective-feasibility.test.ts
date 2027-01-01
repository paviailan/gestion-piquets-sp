import test from "node:test";
import assert from "node:assert/strict";
import { assessPercentageObjectives } from "./objective-feasibility.ts";

const p=(grade:string,family:string,targetPercent:number)=>({grade,family,targetPercent,mode:"percentage",targetCount:null});
test("signale un cumul strictement supérieur à 100 % pour le même grade",()=>{
  const result=assessPercentageObjectives([p("caporal","VSAV",70),p("caporal","FPT",40),p("sergent","VSAV",100)],{},{});
  assert.deepEqual(result.grades,[{grade:"caporal",total:110,over100:true},{grade:"sergent",total:100,over100:false}]);
});
test("compare les cibles au volume observé de toute la famille sans arrondis par grade",()=>{
  const result=assessPercentageObjectives([p("caporal","VSAV",70),p("sergent","VSAV",35)],{caporal:11,sergent:7},{VSAV:8});
  const v=result.families[0];
  assert.ok(Math.abs(v.required-10.15)<1e-8);
  assert.ok(Math.abs(v.shortfall-2.15)<1e-8);
  assert.equal(v.observed,8);
});
test("ignore objectifs en nombre et pourcentages désactivés dans le calcul indicatif",()=>{
  const result=assessPercentageObjectives([p("caporal","VSAV",0),{grade:"caporal",family:"EPC",mode:"count",targetCount:12,targetPercent:null}],{caporal:100},{EPC:2});
  assert.deepEqual(result,{grades:[],families:[]});
});
