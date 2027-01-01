"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { assessPercentageObjectives } from "@/lib/objective-feasibility";

type Grade="sapeur"|"caporal"|"caporal_chef"|"sergent"|"sergent_chef"|"adjudant"|"adjudant_chef"|"lieutenant"|"capitaine"|"commandant"|"autre";
type Family="VSAV"|"FPT"|"EPC"|"VLPC";
type Target={year:number;grade:Grade;family:Family;mode:"count"|"percentage";targetCount:number|null;targetPercent:number|null;actualCount?:number;calculatedTarget?:number;presenceCount?:number;actualPercent?:number;agentCount?:number};
const gradeOptions:[Grade,string][]=[["sapeur","Sapeur"],["caporal","Caporal"],["caporal_chef","Caporal-chef"],["sergent","Sergent"],["sergent_chef","Sergent-chef"],["adjudant","Adjudant"],["adjudant_chef","Adjudant-chef"],["lieutenant","Lieutenant"],["capitaine","Capitaine"],["commandant","Commandant"],["autre","Autre"]];
const familyOptions:Family[]=["VSAV","FPT","EPC","VLPC"];
const progressPercent=(row:Target)=>row.calculatedTarget&&row.calculatedTarget>0?Math.min(100,Math.round((row.actualCount||0)/row.calculatedTarget*100)):(row.actualCount||0)>0?100:0;

export default function ObjectivesPage(){
  const {data:session,isPending}=authClient.useSession();
  const isAdmin=(session?.user as {role?:string}|undefined)?.role==="admin";
  const [year,setYear]=useState(new Date().getFullYear());
  const [targets,setTargets]=useState<Target[]>([]);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");
  const [legacyCount,setLegacyCount]=useState(0);
  const [capacityContext,setCapacityContext]=useState<{presenceByGrade:Record<string,number>;assignmentsByFamily:Record<string,number>;validatedPresences:number}|null>(null);
  const [error,setError]=useState("");
  async function load(selectedYear:number){
    setLoading(true);setError("");setMessage("");setCapacityContext(null);
    try{
      const response=await fetch("/api/annual-targets?year="+selectedYear,{cache:"no-store"});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Chargement impossible.");
      setTargets(result.data.map((r:Target)=>({...r,year:selectedYear,mode:r.mode==="count"?"count":"percentage"})));
      setLegacyCount(result.legacyObjectiveCount||0);
      setCapacityContext(result.capacityContext||null);
    }catch(e){setError(e instanceof Error?e.message:"Erreur de chargement.");}
    finally{setLoading(false);}
  }
  useEffect(()=>{if(session)void load(year);},[session,year]);
  function update(index:number,patch:Partial<Target>){
    setTargets(current=>current.map((row,i)=>i===index?{...row,...patch}:row));
  }
  function add(){
    setTargets(current=>[...current,{year,grade:"caporal",family:"VSAV",mode:"percentage",targetCount:null,targetPercent:70}]);
  }
  async function save(){
    setSaving(true);setError("");setMessage("");
    try{
      const response=await fetch("/api/annual-targets",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({targets})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Enregistrement impossible.");
      await load(year);
      setMessage(result.data.saved+" objectif(s) enregistré(s). Les modifications sont historisées.");
    }catch(e){setError(e instanceof Error?e.message:"Erreur d'enregistrement.");}
    finally{setSaving(false);}
  }
  const feasibility=assessPercentageObjectives(targets,capacityContext?.presenceByGrade||{},capacityContext?.assignmentsByFamily||{});
  const formatCount=(n:number)=>n.toLocaleString("fr-FR",{maximumFractionDigits:1});
  if(isPending||loading&&session)return <main className="min-h-screen bg-slate-50 p-8">Chargement des objectifs…</main>;
  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-8"><div className="mx-auto max-w-6xl">
    <Link href="/" className="text-sm font-semibold text-brand-700">← Tableau de bord</Link>
    <div className="mt-4 flex flex-wrap items-end justify-between gap-4"><div><div className="text-xs font-bold tracking-widest text-brand-700">ÉQUITÉ ET ROTATION</div><h1 className="mt-2 text-3xl font-black">Objectifs annuels</h1><p className="mt-2 max-w-2xl text-sm text-slate-500">Définis les objectifs appliqués individuellement à chaque SP de son grade, par famille de véhicule. Les objectifs en pourcentage regroupent les gardes de jour et de nuit ainsi que toutes les fonctions. Ces objectifs guident le moteur sans jamais passer avant les qualifications et la sécurité.</p></div><div className="flex flex-wrap gap-2"><Link href="/statistics" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700">Suivi individuel des SP →</Link>{isAdmin&&<button onClick={add} className="rounded-xl border border-brand-200 bg-white px-4 py-3 text-sm font-bold text-brand-700">+ Ajouter un objectif</button>}{isAdmin&&<button onClick={()=>void save()} disabled={saving} className="rounded-xl bg-brand-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{saving?"Enregistrement…":"Enregistrer"}</button>}</div></div>
    <div className="mt-6 flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4"><label className="text-sm font-semibold">Année de référence</label><select value={year} onChange={e=>setYear(Number(e.target.value))} className="rounded-lg border border-slate-300 px-3 py-2">{Array.from(new Set([new Date().getFullYear()-2,new Date().getFullYear()-1,new Date().getFullYear(),new Date().getFullYear()+1,year])).sort((a,b)=>a-b).map(y=><option key={y} value={y}>{y}</option>)}</select><span className="text-xs text-slate-500">Les objectifs sont conservés par année.</span></div>
    {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}{message&&<p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    {!isAdmin&&<p className="mt-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-800">Consultation seule : seul un administrateur peut modifier les objectifs.</p>}
    {legacyCount>0&&<p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{legacyCount} ancien(s) objectif(s) par fonction et période sont conservés dans l’historique, mais ne sont plus appliqués. Configure les nouveaux objectifs par famille de véhicule.</p>}
    {feasibility.grades.length>0&&<section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-bold">Vérification des cibles</h2>
      <p className="mt-1 text-sm text-slate-600">Cumuls des objectifs en pourcentage par grade. Plus de 100 % ne peut pas être atteint avec un seul piquet par SP et par garde.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{feasibility.grades.map(row=><div key={row.grade} className={"rounded-xl border p-3 "+(row.over100?"border-red-300 bg-red-50":"border-slate-200 bg-slate-50")}><div className="flex items-center justify-between gap-2"><strong className="text-sm">{gradeOptions.find(([value])=>value===row.grade)?.[1]||row.grade}</strong><span className={"text-lg font-black "+(row.over100?"text-red-800":"text-slate-900")}>{formatCount(row.total)} %</span></div><p className={"mt-1 text-xs "+(row.over100?"font-bold text-red-800":"text-slate-600")}>{row.over100?"Cumul supérieur à 100 % · cibles incompatibles":"Cumul dans la limite de 100 %"}</p></div>)}</div>
      {capacityContext&&capacityContext.validatedPresences>0&&<div className="mt-5 border-t border-slate-200 pt-4"><h3 className="font-bold">Capacité observée par véhicule</h3><p className="mt-1 text-xs text-slate-600">Comparaison sur les gardes déjà validées : affectations qu’exigeraient les cibles en pourcentage actuelles contre les affectations réellement disponibles sur ces gardes. Ce n’est pas une prévision annuelle ni une preuve de faisabilité ; les qualifications et les cibles en nombre peuvent ajouter des contraintes.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{feasibility.families.map(row=><div key={row.family} className="rounded-xl border border-slate-200 bg-slate-50 p-3"><strong>{row.family}</strong><p className="mt-1 text-sm">Cible calculée : <strong>{formatCount(row.required)}</strong></p><p className="text-sm">Piquets réalisés : <strong>{formatCount(row.observed)}</strong></p>{row.shortfall>0.000001?<p className="mt-2 text-xs font-bold text-amber-900">Manque indicatif : {formatCount(row.shortfall)}</p>:<p className="mt-2 text-xs text-slate-600">Volume global suffisant à ce stade</p>}</div>)}</div></div>}
      {capacityContext?.validatedPresences===0&&<p className="mt-4 text-sm text-slate-600">Aucune présence validée pour comparer les cibles aux volumes de piquets.</p>}
    </section>}
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4"><h2 className="font-bold">Règles de répartition souhaitées</h2><p className="mt-1 text-xs text-slate-500">Chaque SP doit tendre vers la cible de son grade, sur ses propres gardes validées. Jour et nuit sont cumulés, et chef, conducteur et équipier comptent de la même façon sur une famille de véhicule. Une garde de 24 h compte deux présences si les deux feuilles sont validées. Les résultats ci-dessous sont une synthèse par grade ; consulte le suivi individuel pour voir les écarts.</p></div>
      {targets.length===0?<div className="py-12 text-center"><p className="font-semibold">Aucun objectif paramétré pour {year}</p><p className="mt-1 text-sm text-slate-500">Ajoute un objectif pour commencer. Sans objectif, le moteur conserve ses règles de rotation et d’équité existantes.</p></div>:<div className="space-y-3">{targets.map((row,index)=><div key={index} className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
        <label className="text-xs font-bold uppercase text-slate-500">Grade<select disabled={!isAdmin} value={row.grade} onChange={e=>update(index,{grade:e.target.value as Grade})} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm font-normal normal-case">{gradeOptions.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
        <label className="text-xs font-bold uppercase text-slate-500">Famille<select disabled={!isAdmin} value={row.family} onChange={e=>update(index,{family:e.target.value as Family})} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm font-normal normal-case">{familyOptions.map(v=><option key={v}>{v}</option>)}</select></label>
        <label className="text-xs font-bold uppercase text-slate-500">Type d’objectif<select disabled={!isAdmin} value={row.mode} onChange={e=>update(index,e.target.value==="count"?{mode:"count",targetCount:0,targetPercent:null}:{mode:"percentage",targetCount:null,targetPercent:70})} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm font-normal normal-case"><option value="percentage">Pourcentage</option><option value="count">Nombre de gardes</option></select></label>
        <label className="text-xs font-bold uppercase text-slate-500">{row.mode==="count"?"Gardes visées par SP":"Part visée par SP (%)"}<input disabled={!isAdmin} type="number" min="0" max={row.mode==="percentage"?100:10000} value={row.mode==="count"?(row.targetCount??0):(row.targetPercent??0)} onChange={e=>update(index,row.mode==="count"?{targetCount:Number(e.target.value),targetPercent:null}:{targetPercent:Number(e.target.value),targetCount:null})} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm font-normal normal-case"/></label>
        <div className="sm:col-span-2 lg:col-span-4"><div className="mb-1 flex flex-wrap justify-between gap-2 text-xs text-slate-600"><span>Réalisé : <strong>{row.actualCount||0}</strong> affectation(s) · <strong>{row.actualPercent||0}%</strong> des présences</span><span>Cible cumulée du grade : <strong>{row.calculatedTarget||0}</strong> · Présences du grade : {row.presenceCount||0} · {row.agentCount||0} SP</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-500" style={{width:progressPercent(row)+"%"}}/></div></div>
      </div>)}</div>}
    </section>
    <p className="mt-4 text-xs text-slate-400">Les modifications créent une trace d’audit : les anciennes valeurs ne sont pas effacées. Mets un objectif à 0 pour ne plus le privilégier.</p>
  </div></main>;
}
