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

test("une recherche interrompue maximise encore la couverture sans inventer d'éligibilité", () => {
  const posts = [post("a"),post("b"),post("c"),post("d")];
  const candidateMap = new Map([
    ["a",[candidate("1"),candidate("2")]],
    ["b",[candidate("1")]],
    ["c",[candidate("2"),candidate("3")]],
    ["d",[]],
  ]);
  const result = optimizeAssignments({posts,candidateMap,maxNodes:1});
  assert.equal(result.filledCount,3);
  assert.equal(result.searchLimitReached,true);
  assert.ok(result.visitedNodes<=1);
  assert.equal(new Set([...result.assignments.values()].map(c=>c.id)).size,3);
  for (const [id,c] of result.assignments) assert.ok(candidateMap.get(id)?.some(a=>a.id===c.id));
});

test("une matrice dense réaliste de 13 postes et 30 agents est optimisée sans atteindre la limite", () => {
  const posts = Array.from({length:13},(_,i)=>post("poste-"+i,i<6?"VSAV":i<9?"EPC":"FPT",i));
  const options = Array.from({length:30},(_,i)=>candidate("agent-"+i,{totalAssignments:i,lastFamilies:new Set([i%2?"FPT":"VSAV"])}));
  const result = optimizeAssignments({posts,candidateMap:new Map(posts.map(p=>[p.id,options]))});
  assert.equal(result.filledCount,13);
  assert.equal(result.searchLimitReached,false);
  assert.ok(result.visitedNodes<50_000);
});

test("le solveur trouve le meilleur coût global en réorientant un agent déjà retenu", () => {
  const posts = [post("a","VSAV",1),post("b","FPT",2)];
  const result = optimizeAssignments({
    posts,
    candidateMap:new Map([["a",[candidate("1"),candidate("2")]],["b",[candidate("1"),candidate("2")]]]),
    individualObjectivePriorities:new Map([["1|VSAV",50],["2|VSAV",49],["1|FPT",48],["2|FPT",0]]),
  });
  assert.equal(result.filledCount,2);
  assert.equal(result.assignments.get("a")?.id,"2");
  assert.equal(result.assignments.get("b")?.id,"1");
  assert.equal(result.searchLimitReached,false);
});

test("le solveur correspond à une énumération exhaustive indépendante sur 250 petits graphes", () => {
  let seed=7251;
  const rand=(n:number)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
  type Score=[number,number,number,number];
  const cmp=(a:Score,b:Score)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]||a[3]-b[3];
  for(let trial=0;trial<250;trial++){
    const posts=Array.from({length:1+rand(5)},(_,i)=>post("p"+i,["VSAV","EPC","FPT"][rand(3)],i));
    const ids=Array.from({length:1+rand(6)},(_,i)=>"a"+i);
    const priorities=new Map(ids.flatMap(id=>["VSAV","EPC","FPT"].map(f=>[id+"|"+f,(rand(20001)-10000)/100] as [string,number])));
    const candidateMap=new Map(posts.map(p=>[p.id,ids.filter(()=>rand(5)>1).map(id=>candidate(id,{
      totalAssignments:rand(20), sameRoleCount:rand(6), nightVsavPenalty:rand(8)*6,
      sameDayVsavPenalty:rand(3)===0?100:0,lastFamilies:new Set(rand(2)?[p.family]:[]),
    }))]));
    const contribution=(p:OptimizerPost,c:OptimizerCandidate):Score=>[-1,c.sameDayVsavPenalty*100,
      Math.round(-(priorities.get(c.id+"|"+p.family)??0)*1_000_000),
      Math.round((c.nightVsavPenalty+(c.lastFamilies.has(p.family)?18:0)+c.sameRoleCount*8+c.totalAssignments*.15)*100)];
    const plus=(a:Score,b:Score):Score=>[a[0]+b[0],a[1]+b[1],a[2]+b[2],a[3]+b[3]];
    let expected:Score=[Infinity,Infinity,Infinity,Infinity];
    const enumerate=(index:number,used:Set<string>,score:Score)=>{
      if(index===posts.length){if(cmp(score,expected)<0)expected=score;return;}
      const p=posts[index];
      enumerate(index+1,used,score);
      for(const c of candidateMap.get(p.id)??[]){
        if(used.has(c.id))continue;
        used.add(c.id);enumerate(index+1,used,plus(score,contribution(p,c)));used.delete(c.id);
      }
    };
    enumerate(0,new Set(),[0,0,0,0]);
    const result=optimizeAssignments({posts,candidateMap,individualObjectivePriorities:priorities});
    let observed:Score=[0,0,0,0];
    const used=new Set<string>();
    for(const [id,c] of result.assignments){
      const p=posts.find(p=>p.id===id)!;
      assert.ok(candidateMap.get(id)?.includes(c));
      assert.ok(!used.has(c.id));
      used.add(c.id);
      observed=plus(observed,contribution(p,c));
    }
    assert.equal(result.searchLimitReached,false,"trial "+trial);
    assert.deepEqual(observed,expected,"trial "+trial);
  }
});

test("le résultat déterministe ne dépend pas de l'ordre d'entrée des postes ni des candidats",()=>{
  const posts=[post("b","VSAV",1),post("a","VSAV",1),post("c","EPC",2)];
  const agents=[candidate("4"),candidate("1"),candidate("2"),candidate("3")];
  const a=optimizeAssignments({posts,candidateMap:new Map(posts.map(p=>[p.id,agents]))});
  const b=optimizeAssignments({posts:[...posts].reverse(),candidateMap:new Map(posts.map(p=>[p.id,[...agents].reverse()]))});
  assert.deepEqual([...a.assignments].map(([p,c])=>[p,c.id]),[...b.assignments].map(([p,c])=>[p,c.id]));
});
