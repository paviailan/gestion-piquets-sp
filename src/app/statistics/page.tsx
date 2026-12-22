"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { ArrowLeft, BarChart3, Download, FileSpreadsheet, Printer, RefreshCw, Users } from "lucide-react";

type AgentStat = {
  agentId: string; firstName: string; lastName: string; grade: string;
  presences: number; dayPresences: number; nightPresences: number; assignments: number;
  byFamily: Record<string, number>; byFamilyPercent: Record<string, number>; byFunction: Record<string, number>;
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
const csvCell = (value: unknown) => '"' + String(value ?? "").replace(/"/g, '""') + '"';

export default function StatisticsPage() {
  const { data: session, isPending } = authClient.useSession();
  const [year, setYear] = useState(new Date().getFullYear());
  const [data, setData] = useState<Statistics|null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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

  const maxFamily = useMemo(() => Math.max(1, ...(data?.byFamily.map(x => x.count) || [])), [data]);
  function exportCsv() {
    if (!data) return;
    const rows = [
      ["Nom", "Prénom", "Grade", "Présences", "Présences jour", "Présences nuit", "Affectations", "VSAV", "VSAV %", "FPT", "FPT %", "EPC", "EPC %", "VLPC", "VLPC %", "Chef", "Conducteur", "Équipier"],
      ...data.byAgent.map(a => [
        a.lastName, a.firstName, gradeLabels[a.grade] || a.grade, a.presences, a.dayPresences,
        a.nightPresences, a.assignments, a.byFamily.VSAV || 0, a.byFamilyPercent.VSAV || 0,
        a.byFamily.FPT || 0, a.byFamilyPercent.FPT || 0, a.byFamily.EPC || 0, a.byFamilyPercent.EPC || 0,
        a.byFamily.VLPC || 0, a.byFamilyPercent.VLPC || 0, a.byFunction.chef || 0,
        a.byFunction.conducteur || 0, a.byFunction.equipier || 0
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
      <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-orange-700"><ArrowLeft size={16}/> Tableau de bord</Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div><div className="text-xs font-bold tracking-[.18em] text-orange-700">ANALYSE DE L’ACTIVITÉ</div><h1 className="mt-2 text-3xl font-black">Statistiques annuelles</h1><p className="mt-2 text-sm text-slate-500">Présences, affectations et pourcentage de répartition par véhicule pour chaque agent.</p></div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <select aria-label="Année" value={year} onChange={e=>setYear(Number(e.target.value))} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold">{[year-2,year-1,year,year+1].map(y=><option key={y} value={y}>{y}</option>)}</select>
          <button onClick={()=>void load(year)} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"><RefreshCw size={15}/> Actualiser</button>
          <button onClick={exportCsv} disabled={!data} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"><Download size={15}/> Export CSV</button>
          <button onClick={()=>window.print()} disabled={!data} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"><Printer size={15}/> Imprimer / PDF</button>
        </div>
      </div>
      {error&&<p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {loading&&<p className="mt-5 text-sm text-slate-500">Actualisation…</p>}
      {data&&<>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric icon={<Users size={18}/>} label="Agents concernés" value={data.summary.agents}/>
          <Metric icon={<FileSpreadsheet size={18}/>} label="Présences enregistrées" value={data.summary.presences}/>
          <Metric icon={<BarChart3 size={18}/>} label="Affectations réalisées" value={data.summary.assignments}/>
          <Metric icon={<BarChart3 size={18}/>} label="Jour / nuit" value={data.summary.dayPresences + " / " + data.summary.nightPresences}/>
        </div>
        <section className="mt-6 grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Affectations par famille</h2><p className="mb-4 mt-1 text-xs text-slate-500">Nombre de piquets attribués sur l’année.</p>{data.byFamily.length===0?<Empty/>:data.byFamily.map(item=><div key={item.label} className="mb-4"><div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{item.label}</span><strong>{item.count}</strong></div><div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-orange-500" style={{width:(item.count/maxFamily*100)+"%"}}/></div></div>)}</div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Affectations par fonction</h2><p className="mb-4 mt-1 text-xs text-slate-500">Répartition des rôles occupés.</p>{data.byFunction.length===0?<Empty/>:data.byFunction.map(item=><div key={item.label} className="flex justify-between border-b border-slate-100 py-3 text-sm"><span>{functionLabels[item.label]||item.label}</span><strong>{item.count}</strong></div>)}</div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Affectations par grade</h2><p className="mb-3 mt-1 text-xs text-slate-500">Volume total d’affectations, toutes familles confondues.</p>{data.byGrade.length===0?<Empty/>:data.byGrade.map(item=><div key={item.label} className="flex justify-between border-b border-slate-100 py-2.5 text-sm"><span>{gradeLabels[item.label]||item.label}</span><strong>{item.count}</strong></div>)}</div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-bold">Répartition jour / nuit</h2><p className="mb-3 mt-1 text-xs text-slate-500">Nombre de piquets attribués par période.</p>{data.byShift.length===0?<Empty/>:data.byShift.map(item=><div key={item.label} className="flex justify-between border-b border-slate-100 py-3 text-sm"><span>{item.label==="jour"?"Jour":"Nuit"}</span><strong>{item.count}</strong></div>)}</div>
        </section>
        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-5"><div><h2 className="font-bold">Détail par agent</h2><p className="mt-1 text-xs text-slate-500">Une présence correspond à une garde jour ou nuit ; une garde de 24 h compte deux présences si les deux feuilles sont importées.</p></div><span className="text-xs font-semibold text-slate-500">{data.byAgent.length} agent(s)</span></div>
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Agent</th><th className="px-4 py-3">Grade</th><th className="px-4 py-3 text-right">Présences</th><th className="px-4 py-3 text-right">Jour</th><th className="px-4 py-3 text-right">Nuit</th><th className="px-4 py-3 text-right">Piquets</th><th className="px-4 py-3">Familles · % des présences</th></tr></thead><tbody className="divide-y divide-slate-100">{data.byAgent.map(a=><tr key={a.agentId}><td className="px-4 py-3 font-semibold">{a.lastName} {a.firstName}</td><td className="px-4 py-3">{gradeLabels[a.grade]||a.grade}</td><td className="px-4 py-3 text-right tabular-nums">{a.presences}</td><td className="px-4 py-3 text-right tabular-nums">{a.dayPresences}</td><td className="px-4 py-3 text-right tabular-nums">{a.nightPresences}</td><td className="px-4 py-3 text-right tabular-nums">{a.assignments}</td><td className="px-4 py-3 text-xs text-slate-600">{["VSAV","FPT","EPC","VLPC"].map(k=>k+" "+(a.byFamilyPercent[k]||0)+"% ("+(a.byFamily[k]||0)+")").join(" · ")}</td></tr>)}</tbody></table></div>
        </section>
      </>}
      <p className="mt-4 text-xs text-slate-400 print:hidden">Les statistiques reposent uniquement sur les feuilles et affectations enregistrées. Les gardes non importées ne sont pas comptabilisées.</p>
    </div>
    <style jsx global>{`@media print { body { background: white !important; } main { background: white !important; padding: 0 !important; } button, select, a { display: none !important; } section { break-inside: avoid; box-shadow: none !important; } }`}</style>
  </main>;
}

function Metric({icon,label,value}:{icon:ReactNode;label:string;value:string|number}) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="mb-3 inline-flex rounded-xl bg-orange-50 p-2 text-orange-700">{icon}</div><div className="text-xs font-semibold text-slate-500">{label}</div><div className="mt-1 text-2xl font-black tabular-nums">{value}</div></div>;
}
function Empty(){return <p className="py-6 text-sm text-slate-400">Aucune affectation enregistrée pour cette période.</p>}
