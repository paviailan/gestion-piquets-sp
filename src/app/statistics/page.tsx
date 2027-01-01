"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import type { IndividualObjectiveMetrics } from "@/lib/annual-objectives";
import { ArrowLeft, BarChart3, Download, FileSpreadsheet, Printer, RefreshCw, Users } from "lucide-react";

type AgentStat = {
  agentId: string; firstName: string; lastName: string; grade: string;
  presences: number; dayPresences: number; nightPresences: number; assignments: number;
  byFamily: Record<string, number>; byFamilyPercent: Record<string, number>; byFunction: Record<string, number>;
  objectives: IndividualObjectiveMetrics[];
};
type GroupStat = { label: string; count: number };
type Statistics = {
  year: number;
  summary: { agents: number; presences: number; assignments: number; dayPresences: number; nightPresences: number };
  byAgent: AgentStat[];
  byGrade: GroupStat[];
  byFamily: GroupStat[];
  byFunction: GroupStat[];
  byShift: GroupStat[];
};
const gradeLabels: Record<string,string> = {
  sapeur:"Sapeur",caporal:"Caporal",caporal_chef:"Caporal-chef",sergent:"Sergent",
  sergent_chef:"Sergent-chef",adjudant:"Adjudant",adjudant_chef:"Adjudant-chef",
  lieutenant:"Lieutenant",capitaine:"Capitaine",commandant:"Commandant",autre:"Autre"
};
const functionLabels: Record<string,string> = { chef:"Chef",conducteur:"Conducteur",equipier:"Équipier" };
const families = ["VSAV", "FPT", "EPC", "VLPC"] as const;
const formatNumber = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const csvCell = (value: unknown) => '"' + String(value ?? "").replace(/"/g, '""') + '"';

export default function StatisticsPage() {
  const { data: session, isPending } = authClient.useSession();
  const [year, setYear] = useState(new Date().getFullYear());
  const [data, setData] = useState<Statistics|null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [laggingOnly, setLaggingOnly] = useState(false);

  async function load(selectedYear: number) {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/statistics?year=" + selectedYear, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Chargement des statistiques impossible.");
      setData(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur de chargement.");
      setData(null);
    } finally { setLoading(false); }
  }
  useEffect(() => { if (session) void load(year); }, [session, year]);

  const visibleAgents = useMemo(() => (data?.byAgent || []).filter(a => (!gradeFilter || a.grade === gradeFilter) && normalize(a.lastName+" "+a.firstName).includes(normalize(query.trim())) && (!laggingOnly || a.objectives.some(o => o.gap !== null && o.gap < 0))), [data, gradeFilter, query, laggingOnly]);
  const maxFamily = useMemo(() => Math.max(1, ...(data?.byFamily.map(x => x.count) || [])), [data]);
  function exportCsv() {
    if (!data) return;
    const rows = [
      ["Nom", "Prénom", "Grade", "Présences", "Présences jour", "Présences nuit", "Affectations", "VSAV", "VSAV %", "FPT", "FPT %", "EPC", "EPC %", "VLPC", "VLPC %", "Chef", "Conducteur", "Équipier", ...families.flatMap(f => [f+" objectif", f+" écart", f+" unité"])],
      ...data.byAgent.map(a => [
        a.lastName, a.firstName, gradeLabels[a.grade] || a.grade, a.presences, a.dayPresences,
        a.nightPresences, a.assignments, a.byFamily.VSAV || 0, a.byFamilyPercent.VSAV || 0,
        a.byFamily.FPT || 0, a.byFamilyPercent.FPT || 0, a.byFamily.EPC || 0, a.byFamilyPercent.EPC || 0,
        a.byFamily.VLPC || 0, a.byFamilyPercent.VLPC || 0, a.byFunction.chef || 0,
        a.byFunction.conducteur || 0, a.byFunction.equipier || 0, ...families.flatMap(f => { const o = a.objectives.find(x => x.family===f); return [o ? (o.mode==="count" ? o.targetCount : o.targetPercent) : "", o?.gap ?? "", o ? (o.mode==="count" ? "gardes" : "points de %") : ""]; })
      ])
    ];
    const content = "\uFEFF" + rows.map(row => row.map(csvCell).join(";")).join("\r\n");
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "statistiques-piquets-" + data.year + ".csv";
    anchor.click(); URL.revokeObjectURL(url);
  }

  if (isPending || (loading && session)) return <main className="min-h-screen bg-slate-50 p-8">Chargement des statistiques…</main>;
  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-8">
    <div className="mx-auto max-w-6xl">
      <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700"><ArrowLeft size={16}/> Tableau de bord</Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div><div className="text-xs font-bold tracking-[.18em] text-brand-700">ANALYSE DE L’ACTIVITÉ</div><h1 className="mt-2 text-3xl font-black">Statistiques annuelles</h1><p className="mt-2 text-sm text-slate-500">Présences, affectations et pourcentage de répartition par véhicule pour chaque agent.</p></div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <select aria-label="Année" value={year} onChange={e=>setYear(Number(e.target.value))} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold">{Array.from(new Set([new Date().getFullYear()-2,new Date().getFullYear()-1,new Date().getFullYear(),new Date().getFullYear()+1,year])).sort((a,b)=>a-b).map(y=><option key={y} value={y}>{y}</option>)}</select>
          <button onClick={()=>void load(year)} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"><RefreshCw size={15}/> Actualiser</button>
          <button onClick={exportCsv} disabled={!data} className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"><Download size={15}/> Export CSV</button>
          <button onClick={()=>window.print()} disabled={!data} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"><Printer size={15}/> Imprimer / PDF</button>
        </div>
      </div>
      {error&&<p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {loading&&<p className="mt-5 text-sm text-slate-500">Actualisation…</p>}
      {data&&<>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric icon={<Users size={18}/>} label="Agents suivis" value={data.summary.agents}/>
          <Metric icon={<FileSpreadsheet size={18}/>} label="Présences enregistrées" value={data.summary.presences}/>
          <Metric icon={<BarChart3 size={18}/>} label="Affectations réalisées" value={data.summary.assignments}/>
          <Metric icon={<BarChart3 size={18}/>} label="Jour / nuit" value={data.summary.dayPresences + " / " + data.summary.nightPresences}/>
        </div>
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-black">Suivi des objectifs par SP</h2><p className="mt-1 text-sm text-slate-500">Comparaison individuelle des gardes validées avec les objectifs de son grade.</p></div><Link href="/objectives" className="rounded-lg border border-brand-200 px-3 py-2 text-sm font-bold text-brand-700">Modifier les objectifs</Link></div>
            <div className="mt-4 flex flex-wrap items-center gap-2 print:hidden">
              <input aria-label="Rechercher un agent" type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Rechercher un SP…" className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm"/>
              <select aria-label="Filtrer par grade" value={gradeFilter} onChange={e=>setGradeFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="">Tous les grades</option>{Object.entries(gradeLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm"><input type="checkbox" checked={laggingOnly} onChange={e=>setLaggingOnly(e.target.checked)}/> Uniquement les agents en dessous d’une cible</label>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold" aria-label="Légende des objectifs"><span className="rounded-full bg-rose-50 px-2.5 py-1 text-rose-800">En dessous</span><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800">Cible atteinte</span><span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-900">Au-dessus</span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">Sans cible / données</span><span className="px-2.5 py-1 text-slate-600">Repère noir : cible</span></div><p className="mt-3 text-sm text-slate-600">{visibleAgents.length} / {data.byAgent.length} SP · Jour et nuit cumulés · Toutes fonctions confondues · Écart en points de pourcentage (ou gardes si objectif en nombre).</p>
            {data.summary.presences===0&&<p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Aucune garde validée pour {year}. Les agents et leurs cibles restent visibles. Validez une feuille pour alimenter les statistiques.</p>}
          </div>
          {visibleAgents.length===0?<p className="p-6 text-sm text-slate-500">Aucun agent ne correspond à ces filtres.</p>:<div className="divide-y divide-slate-100">
            {visibleAgents.map(a=><article key={a.agentId} className="grid gap-3 p-4 odd:bg-white even:bg-slate-50/60 lg:grid-cols-[minmax(155px,1.15fr)_4fr] lg:items-center">
              <div><h3 className="text-base font-extrabold">{a.lastName} {a.firstName}</h3><p className="text-xs text-slate-500">{gradeLabels[a.grade]||a.grade}</p><p className="mt-1 text-xs font-semibold">{a.presences} garde(s) · {a.dayPresences} J / {a.nightPresences} N</p></div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{families.map(f=><FamilyProgress key={f} family={f} agent={a}/>)}</div>
            </article>)}
          </div>}
        </section>
        <section className="mt-6 grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Affectations par famille</h2><p className="mb-4 mt-1 text-xs text-slate-500">Nombre de piquets attribués sur l’année.</p>{data.byFamily.length===0?<Empty/>:data.byFamily.map(item=><div key={item.label} className="mb-4"><div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{item.label}</span><strong>{item.count}</strong></div><div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-500" style={{width:(item.count/maxFamily*100)+"%"}}/></div></div>)}</div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Affectations par fonction</h2><p className="mb-4 mt-1 text-xs text-slate-500">Répartition des rôles occupés.</p>{data.byFunction.length===0?<Empty/>:data.byFunction.map(item=><div key={item.label} className="flex justify-between border-b border-slate-100 py-3 text-sm"><span>{functionLabels[item.label]||item.label}</span><strong>{item.count}</strong></div>)}</div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Affectations par grade</h2><p className="mb-3 mt-1 text-xs text-slate-500">Volume total d’affectations, toutes familles confondues.</p>{data.byGrade.length===0?<Empty/>:data.byGrade.map(item=><div key={item.label} className="flex justify-between border-b border-slate-100 py-2.5 text-sm"><span>{gradeLabels[item.label]||item.label}</span><strong>{item.count}</strong></div>)}</div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Répartition jour / nuit</h2><p className="mb-3 mt-1 text-xs text-slate-500">Nombre de piquets attribués par période.</p>{data.byShift.length===0?<Empty/>:data.byShift.map(item=><div key={item.label} className="flex justify-between border-b border-slate-100 py-3 text-sm"><span>{item.label==="jour"?"Jour":"Nuit"}</span><strong>{item.count}</strong></div>)}</div>
        </section>
      </>}
      <p className="mt-4 text-xs text-slate-400 print:hidden">Les statistiques reposent uniquement sur les feuilles validées. Une garde de 24 h compte deux présences si le jour et la nuit sont validés.</p>
    </div>
    <style jsx global>{`@media print { body { background: white !important; } main { background: white !important; padding: 0 !important; } button, select, a { display: none !important; } section { break-inside: avoid; box-shadow: none !important; } }`}</style>
  </main>;
}

function Metric({icon,label,value}:{icon:ReactNode;label:string;value:string|number}) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="mb-3 inline-flex rounded-xl bg-brand-50 p-2 text-brand-700">{icon}</div><div className="text-xs font-semibold text-slate-500">{label}</div><div className="mt-1 text-2xl font-black tabular-nums">{value}</div></div>;
}
function Empty(){return <p className="py-6 text-sm text-slate-400">Aucune affectation enregistrée pour cette période.</p>}


function FamilyProgress({family,agent}:{family:string;agent:AgentStat}) {
  const objective = agent.objectives.find(o => o.family===family);
  const count = agent.byFamily[family]||0;
  const actual = agent.presences ? formatNumber(count / agent.presences * 100)+" %" : "—";
  const isCount = objective?.mode==="count";
  const target = objective ? (isCount ? objective.targetCount+" gardes" : objective.targetPercent+" %") : null;
  const gap = objective?.gap ?? null;
  const tone = gap===null ? "text-slate-500" : gap<0 ? "text-rose-700" : gap>0 ? "text-amber-700" : "text-emerald-700";
  return <div className={"rounded-xl border bg-white p-3 "+(gap===null?"border-slate-200":gap<0?"border-rose-200":gap===0?"border-emerald-200":"border-amber-200")}>
    <div className="flex items-baseline justify-between gap-1"><span className="text-xs font-bold text-slate-600">{family}</span><span className="text-xs text-slate-500">{count} / {agent.presences}</span></div>
    <div className="mt-1 text-xl font-black tabular-nums">{isCount ? count : actual}<span className="ml-1 text-xs font-medium text-slate-500">{isCount ? "gardes" : ""}</span></div>
    <div className="text-xs text-slate-600">{target===null ? "Objectif non défini" : "Cible : "+target}</div>
    {objective&&<div className={"mt-1 text-xs font-bold "+tone}>{gap===null ? "Pas encore de données" : (gap>0 ? "+" : "")+formatNumber(gap)+(isCount ? " garde(s)" : " pts")+(gap===0?" · cible atteinte":gap<0?" · en dessous":" · au-dessus")}</div>}
    {!isCount&&agent.presences>0&&<div className="relative mt-3 h-2.5 rounded-full bg-slate-200"><div className={"h-full rounded-full "+(gap===null?"bg-slate-500":gap<0?"bg-rose-700":gap===0?"bg-emerald-700":"bg-amber-600")} style={{width:Math.min(100,count/agent.presences*100)+"%"}}/>{objective?.targetPercent!==null&&objective?.targetPercent!==undefined&&<span className="absolute -top-0.5 h-3.5 w-0.5 bg-slate-700" style={{left:Math.min(99,objective.targetPercent)+"%"}}/>}</div>}
  </div>;
}
