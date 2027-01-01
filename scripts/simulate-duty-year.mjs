/**
 * Deterministic, in-memory annual rehearsal. No database or credentials.
 * Run: npm run simulate:year -- --year=2027 --scenario=balanced
 * An alternate optimizer module may be supplied for a before/after benchmark.
 */
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { optimizeAssignments } from "../src/lib/assignment-optimizer.ts";
import { isEligibleForPost } from "../src/lib/assignment-eligibility.ts";
import { annualObjectiveKey, individualObjectivePriority } from "../src/lib/annual-objectives.ts";
import { getNightVsavPenalty, getSameDateVsavPenalty } from "../src/lib/assignment-history.ts";

const options = Object.fromEntries(process.argv.slice(2).map(arg=>{
  const [key,...value]=arg.replace(/^--/,"").split("=");
  return [key,value.join("=")||"true"];
}));
const year=Number(options.year||2027);
assert.ok(Number.isInteger(year)&&year>=2000&&year<=2100,"Année de simulation invalide");
const scenario=options.scenario||"balanced";
assert.ok(["balanced","ambitious"].includes(scenario),"Scénario inconnu");
const optimizer=options.optimizer ? (await import(pathToFileURL(resolve(options.optimizer)).href)).optimizeAssignments : optimizeAssignments;
const daysInYear = Math.round((Date.UTC(year+1,0,1)-Date.UTC(year,0,1))/86_400_000);
const dayCount=options.days?Math.min(daysInYear,Number(options.days)):daysInYear;
assert.ok(Number.isInteger(dayCount)&&dayCount>0,"Nombre de jours invalide");
const families=["VSAV","EPC","FPT","VLPC"];
const roles=["chef","conducteur","equipier"];
const chiefGrades=["sergent","sergent_chef","adjudant","adjudant_chef"];
const juniorGrades=["caporal","caporal_chef","sergent"];
const postsForShift=shift=>{
  const vehicles=shift==="jour"?["VSAV 1","VSAV 2","EPC","VLPC","FPT"]:["VSAV 1","VSAV 2","EPC"];
  let sortOrder=0;
  return vehicles.flatMap(vehicle=>(vehicle==="VLPC"?["conducteur"]:roles).map(functionName=>({
    id:vehicle+"|"+functionName,vehicle,family:vehicle.startsWith("VSAV")?"VSAV":vehicle,
    functionName,competencyCode:(vehicle.startsWith("VSAV")?"VSAV":vehicle)+"_"+(functionName==="equipier"?"EQUIPE":functionName.toUpperCase()),
    requiresChiefGrade:functionName==="chef",sortOrder:sortOrder++,
  })));
};
const dayPosts=postsForShift("jour"),nightPosts=postsForShift("nuit");
const specs=[
  ["sergent","24h"],["sergent","24h"],["sergent_chef","24h"],["adjudant","24h"],
  ["caporal","24h"],["caporal_chef","24h"],["caporal","24h"],["caporal_chef","24h"],
  ["caporal","24h"],["sapeur","24h"],["sapeur","24h"],["caporal_chef","24h"],
  ["sapeur","24h"],["sapeur","24h"],
  ["sergent_chef","jour"],["caporal","jour"],["sergent","nuit"],["caporal_chef","nuit"],
];
const agents=Array.from({length:3},(_,squad)=>specs.map(([grade,availability],i)=>{
  const all=dayPosts.map(p=>p.competencyCode);
  // Individual qualifications deliberately vary; no qualification inferred from
  // grade by the runtime eligibility check. These are explicit synthetic fixtures.
  const allowed=all.filter(code=>{
    if(code.endsWith("_CHEF"))return chiefGrades.includes(grade)&&!(i===0&&code==="FPT_CHEF");
    if(code.endsWith("_CONDUCTEUR"))return grade!=="sapeur" && !(i%4===0&&code==="EPC_CONDUCTEUR");
    return !(i===9&&code==="FPT_EQUIPE");
  });
  return {id:"SIM-"+squad+"-"+String(i).padStart(2,"0"),grade,squad,availability,
    regime:availability==="24h"?"24h":"12h",qualifications:new Set(allowed),active:true,
    presences:0,assignments:0,byFamily:new Map(),byRole:new Map(),lastFamily:null,nightVsav:0};
})).flat();
const targets={
  sapeur:{VSAV:45,EPC:15,FPT:10},
  caporal:{VSAV:scenario==="ambitious"?70:45,EPC:15,FPT:10,VLPC:4},
  caporal_chef:{VSAV:scenario==="ambitious"?70:45,EPC:15,FPT:10,VLPC:4},
  sergent:{VSAV:30,EPC:15,FPT:12,VLPC:3},
  sergent_chef:{VSAV:30,EPC:15,FPT:12,VLPC:3},
  adjudant:{VSAV:30,EPC:15,FPT:12,VLPC:3},
};
const totals={sheets:0,complete:0,placements:0,unfilled:0,validatedPresences:0,searchLimits:0,violations:0,
  doubleVsav24h:0,repeatedFamilies:0,comparableRotations:0,nightVsav:0,juniorNightVsav:0,maxWorkNodes:0,workNodes:0,solverMs:0};
function check(condition,label){
  if(!condition){totals.violations++;throw new Error(label);}
}
for(let day=0;day<dayCount;day++){
  const squad=day%3;
  const dayVsav=new Set();
  for(const shift of ["jour","nuit"]){
    const posts=shift==="jour"?dayPosts:nightPosts;
    const present=agents.filter(a=>a.squad===squad&&(a.availability==="24h"||a.availability===shift));
    const presentById=new Map(present.map(a=>[a.id,a]));
    const priorities=new Map();
    for(const a of present)for(const family of families){
      const target=targets[a.grade]?.[family];
      if(target!==undefined)priorities.set(annualObjectiveKey(a.id,family),individualObjectivePriority(
        {grade:a.grade,family,mode:"percentage",targetCount:null,targetPercent:target},a.presences,a.byFamily.get(family)||0));
    }
    const candidateMap=new Map(posts.map(p=>[p.id,present.filter(a=>isEligibleForPost({active:a.active,present:true,grade:a.grade},a.qualifications,p)).map(a=>({
      id:a.id,grade:a.grade,totalAssignments:a.assignments,sameRoleCount:a.byRole.get(p.family+"|"+p.functionName)||0,
      lastFamilies:new Set(a.lastFamily?[a.lastFamily]:[]),
      nightVsavPenalty:getNightVsavPenalty({shift,family:p.family,grade:a.grade,previousNightVsavCount:a.nightVsav}),
      sameDayVsavPenalty:getSameDateVsavPenalty({regime:a.regime,family:p.family,hasSameDateOtherShiftVsav:shift==="nuit"&&dayVsav.has(a.id)}),
    }))]));
    const start=performance.now();
    const result=optimizer({posts,candidateMap,individualObjectivePriorities:priorities});
    totals.solverMs+=performance.now()-start;
    totals.sheets++;
    totals.maxWorkNodes=Math.max(totals.maxWorkNodes,result.visitedNodes);
    totals.workNodes+=result.visitedNodes;
    totals.searchLimits+=Number(result.searchLimitReached);
    totals.placements+=result.assignments.size;
    totals.unfilled+=posts.length-result.assignments.size;
    check(result.filledCount===result.assignments.size,"Incohérence de couverture");
    const seen=new Set();
    for(const [postId,candidate] of result.assignments){
      const post=posts.find(p=>p.id===postId),a=presentById.get(candidate.id);
      check(post&&a,"Poste ou agent inconnu");
      check(!seen.has(a.id),"Affectation en doublon");
      check(isEligibleForPost({active:a.active,present:true,grade:a.grade},a.qualifications,post),"Compétence ou grade invalide");
      seen.add(a.id);
    }
    // As in the real application, an incomplete draft never feeds validated history.
    if(result.assignments.size!==posts.length)continue;
    totals.complete++;
    for(const a of present){a.presences++;totals.validatedPresences++;}
    for(const [postId,candidate] of result.assignments){
      const p=posts.find(p=>p.id===postId),a=presentById.get(candidate.id);
      if(a.lastFamily){totals.comparableRotations++;totals.repeatedFamilies+=Number(a.lastFamily===p.family);}
      a.lastFamily=p.family;a.assignments++;
      a.byFamily.set(p.family,(a.byFamily.get(p.family)||0)+1);
      const role=p.family+"|"+p.functionName;a.byRole.set(role,(a.byRole.get(role)||0)+1);
      if(p.family==="VSAV"){
        if(shift==="jour")dayVsav.add(a.id);
        else{totals.nightVsav++;totals.juniorNightVsav+=Number(juniorGrades.includes(a.grade));a.nightVsav++;
          if(a.regime==="24h"&&dayVsav.has(a.id))totals.doubleVsav24h++;}
      }
    }
  }
}
const gaps=agents.flatMap(a=>Object.entries(targets[a.grade]||{}).map(([family,target])=>({
  grade:a.grade,family,target,actual:a.presences?100*(a.byFamily.get(family)||0)/a.presences:0,
  gap:a.presences?100*(a.byFamily.get(family)||0)/a.presences-target:-target,
})));
const round=n=>Math.round(n*100)/100;
const mean=arr=>arr.reduce((s,n)=>s+n,0)/Math.max(1,arr.length);
const capacityByFamily=families.map(family=>{
  const required=agents.reduce((sum,a)=>sum+(targets[a.grade]?.[family]||0)*a.presences/100,0);
  const observed=agents.reduce((sum,a)=>sum+(a.byFamily.get(family)||0),0);
  return {family,required:round(required),observed,shortfall:round(Math.max(0,required-observed))};
});
console.log(JSON.stringify({year,days:dayCount,scenario,agents:agents.length,optimizer:options.optimizer?"baseline":"current",
  ...totals,solverMs:round(totals.solverMs),meanSolverMs:round(totals.solverMs/totals.sheets),
  meanAbsoluteObjectiveGapPoints:round(mean(gaps.map(g=>Math.abs(g.gap)))),
  meanDeficitPoints:round(mean(gaps.map(g=>Math.max(0,-g.gap)))),
  vsavMeanAbsoluteGapPoints:round(mean(gaps.filter(g=>g.family==="VSAV").map(g=>Math.abs(g.gap)))),
  repeatFamilyRatePercent:round(100*totals.repeatedFamilies/Math.max(1,totals.comparableRotations)),
  juniorNightVsavRatePercent:round(100*totals.juniorNightVsav/Math.max(1,totals.nightVsav)),
  objectivesEvaluated:gaps.length,capacityByFamily},null,2));

if(options.verify){
  assert.equal(totals.complete,dayCount*2,"Des feuilles de référence restent incomplètes");
  assert.equal(totals.placements,dayCount*(dayPosts.length+nightPosts.length),"La couverture du scénario de référence a régressé");
  assert.equal(totals.searchLimits,0,"L'optimalité d'une feuille du scénario de référence n'est pas démontrée");
  assert.equal(totals.violations,0);
  assert.equal(totals.doubleVsav24h,0,"Un double VSAV évitable est apparu dans le scénario de référence");
}
