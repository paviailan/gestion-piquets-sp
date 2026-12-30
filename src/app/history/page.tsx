"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { ArrowLeft, CalendarDays, Clock3, FileText, Loader2, Search, Users } from "lucide-react";

type Sheet={id:string;serviceDate:string;shift:"jour"|"nuit";status:string;sourceFileName:string|null;presentCount:number};
const dateLabel=(value:string)=>new Intl.DateTimeFormat("fr-FR",{day:"2-digit",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(value+"T12:00:00Z"));

export default function HistoryPage(){
 const {data:session,isPending}=authClient.useSession();
 const [sheets,setSheets]=useState<Sheet[]>([]);
 const [filter,setFilter]=useState<"toutes"|"jour"|"nuit">("toutes");
 const [search,setSearch]=useState("");
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 useEffect(()=>{
  if(!session)return;
  fetch("/api/duty-sheets",{cache:"no-store"}).then(async response=>{
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||"Chargement de l’historique impossible.");
   setSheets(result.data);
  }).catch(reason=>setError(reason instanceof Error?reason.message:"Erreur de chargement.")).finally(()=>setLoading(false));
 },[session]);
 const filtered=useMemo(()=>sheets.filter(s=>(filter==="toutes"||s.shift===filter)&&(!search||s.serviceDate.includes(search)||dateLabel(s.serviceDate).toLowerCase().includes(search.toLowerCase())||(s.sourceFileName||"").toLowerCase().includes(search.toLowerCase()))),[sheets,filter,search]);
 if(isPending||loading)return <main className="min-h-screen p-8 text-slate-600">Chargement de l’historique…</main>;
 return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-8"><div className="mx-auto max-w-6xl">
  <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-orange-700"><ArrowLeft size={16}/> Tableau de bord</Link>
  <div className="mb-7 mt-4 flex flex-wrap items-end justify-between gap-4"><div><div className="text-xs font-bold tracking-[.18em] text-orange-700">SUIVI OPÉRATIONNEL</div><h1 className="mt-2 text-3xl font-black">Historique des gardes</h1><p className="mt-2 text-sm text-slate-500">Consulter les feuilles enregistrées et leurs affectations.</p></div><Link href="/sheet" className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white">Nouvelle feuille de garde</Link></div>
  {error&&<div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
   <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div className="flex gap-2">{(["toutes","jour","nuit"] as const).map(v=><button key={v} onClick={()=>setFilter(v)} className={`rounded-lg px-4 py-2 text-sm font-semibold ${filter===v?"bg-orange-600 text-white":"bg-slate-100 text-slate-600"}`}>{v==="toutes"?"Toutes":v==="jour"?"Jour":"Nuit"}</button>)}</div><label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2"><Search size={16} className="text-slate-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher une date ou un fichier" className="w-56 max-w-full text-sm outline-none"/></label></div>
   {filtered.length===0?<div className="py-12 text-center"><FileText className="mx-auto mb-3 text-slate-300" size={34}/><p className="font-semibold">Aucune feuille de garde trouvée</p><p className="mt-1 text-sm text-slate-500">Les feuilles importées apparaîtront ici.</p></div>:<div className="divide-y divide-slate-100">{filtered.map(sheet=><div key={sheet.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="flex items-center gap-3"><div className="rounded-xl bg-orange-50 p-3 text-orange-700"><CalendarDays size={20}/></div><div><div className="font-bold">{dateLabel(sheet.serviceDate)} <span className="ml-1 rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold">{sheet.shift==="jour"?"☀ Jour":"☾ Nuit"}</span></div><div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500"><span className="inline-flex items-center gap-1"><Users size={13}/>{sheet.presentCount} présent(s)</span><span className="inline-flex items-center gap-1"><Clock3 size={13}/>{sheet.status==="draft"?"Brouillon":"Validée"}</span>{sheet.sourceFileName&&<span>{sheet.sourceFileName}</span>}</div></div></div><Link href={"/sheet/"+sheet.id} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50"><FileText size={15}/> Consulter la feuille</Link></div>)}</div>}
  </section>
  <p className="mt-4 text-xs text-slate-400">La gestion des présents et des piquets se fait depuis « Feuille de garde ». L’historique conserve un accès aux feuilles antérieures.</p>
 </div></main>;
}
