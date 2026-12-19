"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

type Grade="sapeur"|"caporal"|"caporal_chef"|"sergent"|"sergent_chef"|"adjudant"|"adjudant_chef"|"lieutenant"|"capitaine"|"commandant"|"autre";
type Family="VSAV"|"FPT"|"EPC"|"VLPC";
type Shift="jour"|"nuit";
type Target={year:number;grade:Grade;family:Family;functionName:"chef"|"conducteur"|"equipier";shift:Shift;mode:"count"|"percentage";targetCount:number|null;targetPercent:number|null;actualCount?:number;calculatedTarget?:number;presenceCount?:number};
const gradeOptions:[Grade,string][]=[["sapeur","Sapeur"],["caporal","Caporal"],["caporal_chef","Caporal-chef"],["sergent","Sergent"],["sergent_chef","Sergent-chef"],["adjudant","Adjudant"],["adjudant_chef","Adjudant-chef"],["lieutenant","Lieutenant"],["capitaine","Capitaine"],["commandant","Commandant"],["autre","Autre"]];
const familyOptions:Family[]=["VSAV","FPT","EPC","VLPC"];
const progressPercent=(row:Target)=>row.calculatedTarget&&row.calculatedTarget>0?Math.min(100,Math.round((row.actualCount||0)/row.calculatedTarget*100)):(row.actualCount||0)>0?100:0;
const functionOptions:[Target["functionName"],string][]=[["chef","Chef"],["conducteur","Conducteur"],["equipier","Équipier"]];

export default function ObjectivesPage(){
  const {data:session,isPending}=authClient.useSession();
  const isAdmin=(session?.user as {role?:string}|undefined)?.role==="admin";
  const [year,setYear]=useState(new Date().getFullYear());
  const [targets,setTargets]=useState<Target[]>([]);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  async function load(selectedYear:number){
    setLoading(true);setError("");setMessage("");
    try{
      const response=await fetch("/api/annual-targets?year="+selectedYear,{cache:"no-store"});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Chargement impossible.");
      setTargets(result.data.map((r:Target)=>({...r,year:selectedYear,mode:r.mode==="count"?"count":"percentage"})));
    }catch(e){setError(e instanceof Error?e.message:"Erreur de chargement.");}
    finally{setLoading(false);}
  }
  useEffect(()=>{if(session)void load(year);},[session,year]);
  function update(index:number,patch:Partial<Target>){
    setTargets(current=>current.map((row,i)=>i===index?{...row,...patch}:row));
  }
  function add(){
    setTargets(current=>[...current,{year,grade:"caporal",family:"VSAV",functionName:"equipier",shift:"jour",mode:"percentage",targetCount:null,targetPercent:70}]);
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
  if(isPending||loading&&session)return <main className="min-h-screen bg-slate-50 p-8">Chargement des objectifs…</main>;
  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-8"><div className="mx-auto max-w-6xl">
    <Link href="/" className="text-sm font-semibold text-orange-700">← Tableau de bord</Link>
    <div className="mt-4 flex flex-wrap items-end justify-between gap-4"><div><div className="text-xs font-bold tracking-widest text-orange-700">ÉQUITÉ ET ROTATION</div><h1 className="mt-2 text-3xl font-black">Objectifs annuels</h1><p className="mt-2 max-w-2xl text-sm text-slate-500">Définis la répartition souhaitée par grade, famille d’engins, fonction et période. Ces objectifs guident le moteur sans jamais passer avant les qualifications et la sécurité.</p></div><div className="flex gap-2">{isAdmin&&<button onClick={add} className="rounded-xl border border-orange-200 bg-white px-4 py-3 text-sm font-bold text-orange-700">+ Ajouter un objectif</button>}{isAdmin&&<button onClick={()=>void save()} disabled={saving} className="rounded-xl bg-orange-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{saving?"Enregistrement…":"Enregistrer"}</button>}</div></div>
    <div className="mt-6 flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4"><label className="text-sm font-semibold">Année de référence</label><select value={year} onChange={e=>setYear(Number(e.target.value))} className="rounded-lg border border-slate-300 px-3 py-2">{[year-1,year,year+1].map(y=><option key={y} value={y}>{y}</option>)}</select><span className="text-xs text-slate-500">Les objectifs sont conservés par année.</span></div>
    {error&&<p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}{message&&<p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    {!isAdmin&&<p className="mt-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-800">Consultation seule : seul un administrateur peut modifier les objectifs.</p>}
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4"><h2 className="font-bold">Règles de répartition souhaitées</h2><p className="mt-1 text-xs text-slate-500">Un objectif en pourcentage est converti en nombre de gardes à partir des présences annuelles du grade sur le même créneau jour/nuit. Une garde de 24 h compte donc deux présences distinctes.</p></div>
      {targets.length===0?<div className="py-12 text-center"><p className="font-semibold">Aucun objectif paramétré pour {year}</p><p className="mt-1 text-sm text-slate-500">Ajoute un objectif pour commencer. Sans objectif, le moteur conserve ses règles de rotation et d’équité existantes.</p></div>:<div className="space-y-3">{targets.map((row,index)=><div key={index} className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
        <label className="text-xs font-bold uppercase text-slate-500">Grade<select disabled={!isAdmin} value={row.grade} onChange={e=>update(index,{grade:e.target.value as Grade})} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm font-normal normal-case">{gradeOptions.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
        <label className="text-xs font-bold uppercase text-slate-500">Famille<select disabled={!isAdmin} value={row.family} onChange={e=>update(index,{family:e.target.value as Family})} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm font-normal normal-case">{familyOptions.map(v=><option key={v}>{v}</option>)}</select></label>
        <label className="text-xs font-bold uppercase text-slate-500">Fonction<select disabled={!isAdmin} value={row.functionName} onChange={e=>update(index,{functionName:e.target.value as Target["functionName"]})} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm font-normal normal-case">{functionOptions.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
        <label className="text-xs font-bold uppercase text-slate-500">Période<select disabled={!isAdmin} value={row.shift} onChange={e=>update(index,{shift:e.target.value as Shift})} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm font-normal normal-case"><option value="jour">Jour</option><option value="nuit">Nuit</option></select></label>
        <label className="text-xs font-bold uppercase text-slate-500">Type d’objectif<select disabled={!isAdmin} value={row.mode} onChange={e=>update(index,e.target.value==="count"?{mode:"count",targetCount:0,targetPercent:null}:{mode:"percentage",targetCount:null,targetPercent:70})} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm font-normal normal-case"><option value="percentage">Pourcentage</option><option value="count">Nombre de gardes</option></select></label>
        <label className="text-xs font-bold uppercase text-slate-500">{row.mode==="count"?"Gardes visées":"Part visée (%)"}<input disabled={!isAdmin} type="number" min="0" max={row.mode==="percentage"?100:10000} value={row.mode==="count"?(row.targetCount??0):(row.targetPercent??0)} onChange={e=>update(index,row.mode==="count"?{targetCount:Number(e.target.value),targetPercent:null}:{targetPercent:Number(e.target.value),targetCount:null})} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-sm font-normal normal-case"/></label>
        <div className="sm:col-span-2 lg:col-span-6"><div className="mb-1 flex flex-wrap justify-between gap-2 text-xs text-slate-600"><span>Réalisé : <strong>{row.actualCount||0}</strong> garde(s)</span><span>Objectif calculé : <strong>{row.calculatedTarget||0}</strong> · Présences du grade : {row.presenceCount||0}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-orange-500" style={{width:progressPercent(row)+"%"}}/></div></div>
      </div>)}</div>}
    </section>
    <p className="mt-4 text-xs text-slate-400">Les modifications créent une trace d’audit : les anciennes valeurs ne sont pas effacées. Mets un objectif à 0 pour ne plus le privilégier.</p>
  </div></main>;
}
