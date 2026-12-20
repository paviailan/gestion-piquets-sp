"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { ArrowLeft, CalendarDays, CheckCircle2, Clock3, FileText, Loader2, Lock, LockOpen, Pencil, Printer, Search, Users } from "lucide-react";

type Sheet = { id: string; serviceDate: string; shift: "jour" | "nuit"; status: string; sourceFileName: string | null; createdAt: string; presentCount: number };
type Agent = { id: string; matricule: string | null; firstName: string; lastName: string; grade: string; regime: "12h" | "24h"; active: boolean };
type Qualification = { agentId: string; code: string; requiresChiefGrade: boolean };
type Assignment = { id: string; agentId: string; family: string; vehicle: string; functionName: string; competencyCode: string; firstName: string; lastName: string; grade: string; locked: boolean; manual: boolean };
type Detail = Sheet & { agents: Agent[]; assignments: Assignment[] };
const chiefGrades = new Set(["sergent","sergent_chef","adjudant","adjudant_chef"]);
const grades: Record<string,string> = { sapeur:"Sapeur",caporal:"Caporal",caporal_chef:"Caporal-chef",sergent:"Sergent",sergent_chef:"Sergent-chef",adjudant:"Adjudant",adjudant_chef:"Adjudant-chef",lieutenant:"Lieutenant",capitaine:"Capitaine",commandant:"Commandant",autre:"Autre" };
const dateLabel = (value:string) => new Intl.DateTimeFormat("fr-FR",{day:"2-digit",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(value+"T12:00:00Z"));

export default function HistoryPage() {
  const { data: session, isPending } = authClient.useSession();
  const isAdmin = (session?.user as {role?:string}|undefined)?.role === "admin";
  const [sheets,setSheets] = useState<Sheet[]>([]);
  const [agents,setAgents] = useState<Agent[]>([]);
  const [qualifications,setQualifications] = useState<Qualification[]>([]);
  const [selected,setSelected] = useState<Detail|null>(null);
  const [chosen,setChosen] = useState<string[]>([]);
  const [filter,setFilter] = useState<"toutes"|"jour"|"nuit">("toutes");
  const [search,setSearch] = useState("");
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [generating,setGenerating] = useState(false);
  const [validating,setValidating] = useState(false);
  const [updatingAssignment,setUpdatingAssignment] = useState<string|null>(null);
  const [error,setError] = useState("");
  const [message,setMessage] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const [s,a,q] = await Promise.all([fetch("/api/duty-sheets",{cache:"no-store"}),fetch("/api/agents",{cache:"no-store"}),fetch("/api/agents/qualifications",{cache:"no-store"})]);
      const sj=await s.json(), aj=await a.json(), qj=await q.json();
      if(!s.ok) throw new Error(sj.error||"Chargement de l’historique impossible.");
      if(!a.ok) throw new Error(aj.error||"Chargement du personnel impossible.");
      if(!q.ok) throw new Error(qj.error||"Chargement des qualifications impossible.");
      setSheets(sj.data); setAgents(aj.data); setQualifications(qj.data);
    } catch(e) { setError(e instanceof Error?e.message:"Erreur de chargement."); }
    finally { setLoading(false); }
  }
  useEffect(()=>{ if(session) void load(); },[session]);

  const filtered=useMemo(()=>sheets.filter(s=>(filter==="toutes"||s.shift===filter)&&(!search||s.serviceDate.includes(search)||dateLabel(s.serviceDate).toLowerCase().includes(search.toLowerCase())||(s.sourceFileName||"").toLowerCase().includes(search.toLowerCase()))),[sheets,filter,search]);

  async function openSheet(id:string) {
    setError(""); setMessage("");
    try {
      const response=await fetch("/api/duty-sheets/"+id,{cache:"no-store"}); const result=await response.json();
      if(!response.ok) throw new Error(result.error||"Ouverture impossible.");
      setSelected(result.data); setChosen(result.data.agents.map((a:Agent)=>a.id));
    } catch(e) { setError(e instanceof Error?e.message:"Ouverture impossible."); }
  }
  async function generate() {
    if(!selected) return;
    setGenerating(true); setError(""); setMessage("");
    try {
      const response=await fetch("/api/duty-sheets/generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({dutySheetId:selected.id})});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error||"Génération impossible.");
      await openSheet(selected.id);
      setMessage(result.warning ? result.warning+" "+result.data.assignedCount+" poste(s) pourvu(s) sur "+result.data.totalPosts+"." : "Répartition générée : "+result.data.assignedCount+" poste(s) pourvu(s) sur "+result.data.totalPosts+".");
    } catch(e) { setError(e instanceof Error?e.message:"Génération impossible."); }
    finally { setGenerating(false); }
  }

  async function validateSheet() {
    if (!selected || !window.confirm("Valider définitivement cette feuille ? Les présences et les affectations ne pourront plus être modifiées.")) return;
    setValidating(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/duty-sheets/" + selected.id + "/validate", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error([result.error, ...(result.missing || [])].filter(Boolean).join(" "));
      await load();
      await openSheet(selected.id);
      setMessage("Feuille validée définitivement. Les affectations sont maintenant verrouillées.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Validation impossible.");
    } finally {
      setValidating(false);
    }
  }

  async function updateAssignment(assignmentId: string, patch: { agentId?: string; locked?: boolean }) {
    if (!selected) return;
    setUpdatingAssignment(assignmentId); setError(""); setMessage("");
    try {
      const response = await fetch("/api/duty-sheets/" + selected.id + "/assignments", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignmentId, ...patch })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Modification de l’affectation impossible.");
      await openSheet(selected.id);
      setMessage(patch.agentId ? "Affectation manuelle enregistrée et protégée lors des prochaines générations." : patch.locked ? "Poste verrouillé." : "Poste déverrouillé.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Modification impossible.");
    } finally {
      setUpdatingAssignment(null);
    }
  }

  async function save() {
    if(!selected) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const response=await fetch("/api/duty-sheets/"+selected.id,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({agentIds:chosen})});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error||"Modification impossible.");
      setMessage("Présences mises à jour.");
      await load();
      await openSheet(selected.id);
    } catch(e) { setError(e instanceof Error?e.message:"Modification impossible."); }
    finally { setSaving(false); }
  }

  if(isPending) return <main className="min-h-screen p-8 text-slate-600">Chargement…</main>;
  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-8"><div className="mx-auto max-w-6xl">
    <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-orange-700"><ArrowLeft size={16}/> Tableau de bord</Link>
    <div className="mb-7 mt-4 flex flex-wrap items-end justify-between gap-4"><div><div className="text-xs font-bold tracking-[.18em] text-orange-700">SUIVI OPÉRATIONNEL</div><h1 className="mt-2 text-3xl font-black">Historique des gardes</h1><p className="mt-2 text-sm text-slate-500">Retrouve les feuilles enregistrées et corrige les présences si nécessaire.</p></div><Link href="/sheet" className="rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white">Importer une nouvelle garde</Link></div>
    {error&&<div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
    {message&&<div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div>}
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div className="flex gap-2">{(["toutes","jour","nuit"] as const).map(v=><button key={v} onClick={()=>setFilter(v)} className={`rounded-lg px-4 py-2 text-sm font-semibold ${filter===v?"bg-orange-600 text-white":"bg-slate-100 text-slate-600"}`}>{v==="toutes"?"Toutes":v==="jour"?"Jour":"Nuit"}</button>)}</div><label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2"><Search size={16} className="text-slate-400"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Rechercher une date ou un fichier" className="w-56 max-w-full text-sm outline-none"/></label></div>
      {loading?<div className="flex items-center gap-2 py-12 text-sm text-slate-500"><Loader2 className="animate-spin" size={18}/> Chargement des feuilles…</div>:filtered.length===0?<div className="py-12 text-center"><FileText className="mx-auto mb-3 text-slate-300" size={34}/><p className="font-semibold">Aucune feuille de garde trouvée</p><p className="mt-1 text-sm text-slate-500">Les feuilles importées apparaîtront ici.</p></div>:<div className="divide-y divide-slate-100">{filtered.map(sheet=><div key={sheet.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="flex items-center gap-3"><div className="rounded-xl bg-orange-50 p-3 text-orange-700"><CalendarDays size={20}/></div><div><div className="font-bold">{dateLabel(sheet.serviceDate)} <span className="ml-1 rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold">{sheet.shift==="jour"?"☀ Jour":"☾ Nuit"}</span></div><div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500"><span className="inline-flex items-center gap-1"><Users size={13}/>{sheet.presentCount} présent(s)</span><span className="inline-flex items-center gap-1"><Clock3 size={13}/>{sheet.status==="draft"?"Brouillon":"Validée"}</span>{sheet.sourceFileName&&<span>{sheet.sourceFileName}</span>}</div></div></div><button onClick={()=>openSheet(sheet.id)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50"><Pencil size={15}/> Consulter / modifier</button></div>)}</div>}
    </section>
    {selected&&<section className="print-sheet mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><div className="text-xs font-bold tracking-wider text-orange-700">FEUILLE SÉLECTIONNÉE</div><h2 className="mt-1 text-xl font-black">{dateLabel(selected.serviceDate)} · {selected.shift==="jour"?"Jour":"Nuit"}</h2><p className="mt-1 text-sm text-slate-500">{chosen.length} agent(s) sélectionné(s) · {selected.sourceFileName||"Import manuel"}</p></div><div className="flex gap-2 print:hidden"><button onClick={()=>window.print()} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white"><Printer size={15}/> Imprimer / PDF</button><button onClick={()=>setSelected(null)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm">Fermer</button></div></div>
      {!isAdmin&&<p className="mb-3 rounded-lg bg-blue-50 p-3 text-sm text-blue-800">Consultation seule : seuls les administrateurs peuvent modifier les présences.</p>}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4"><div><p className="font-bold">Répartition des piquets</p><p className="text-xs text-slate-500">{selected.assignments?.length||0} affectation(s) enregistrée(s) · {selected.status==="validated"?"Feuille validée":"Brouillon"}</p></div>{isAdmin&&selected.status==="draft"&&<div className="flex flex-wrap gap-2"><button onClick={generate} disabled={generating||chosen.length===0||validating} className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{generating?"Génération…":"Générer les piquets"}</button><button onClick={validateSheet} disabled={validating||generating} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{validating?"Validation…":"Valider définitivement"}</button></div>}</div>
      {(selected.assignments?.length||0)>0&&<div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{selected.assignments.map(item=><div key={item.id} className="rounded-xl border border-slate-200 p-3"><div className="flex items-start justify-between gap-2"><div className="text-xs font-bold uppercase tracking-wide text-orange-700">{item.vehicle} · {item.functionName}</div>{item.locked?<span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800"><Lock size={12}/> Verrouillé</span>:item.manual?<span className="rounded-full bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-800">Manuel</span>:null}</div><div className="mt-2 font-semibold">{item.firstName} {item.lastName}</div><div className="text-xs text-slate-500">{grades[item.grade]||item.grade} · {item.competencyCode}</div>{isAdmin&&selected.status==="draft"&&<div className="mt-3 flex items-center gap-2"><select value={item.agentId} disabled={updatingAssignment===item.id} onChange={e=>void updateAssignment(item.id,{agentId:e.target.value})} className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs"><option value={item.agentId}>{item.firstName} {item.lastName}</option>{agents.filter(a=>a.active&&chosen.includes(a.id)&&a.id!==item.agentId&&qualifications.some(q=>q.agentId===a.id&&q.code===item.competencyCode&&(!q.requiresChiefGrade||chiefGrades.has(a.grade)))).map(a=><option key={a.id} value={a.id}>{a.firstName} {a.lastName} · {grades[a.grade]||a.grade}</option>)}</select><button title={item.locked?"Déverrouiller le poste":"Verrouiller le poste"} disabled={updatingAssignment===item.id} onClick={()=>void updateAssignment(item.id,{locked:!item.locked})} className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 disabled:opacity-50">{item.locked?<LockOpen size={16}/>:<Lock size={16}/>}</button></div>}</div>)}</div>}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{agents.filter(a=>a.active).map(agent=><label key={agent.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${chosen.includes(agent.id)?"border-orange-300 bg-orange-50":"border-slate-200"}`}><input type="checkbox" checked={chosen.includes(agent.id)} disabled={!isAdmin||selected.status!=="draft"} onChange={e=>setChosen(current=>e.target.checked?[...current,agent.id]:current.filter(id=>id!==agent.id))} className="h-4 w-4 accent-orange-600"/><span className="min-w-0"><span className="block truncate text-sm font-semibold">{agent.firstName} {agent.lastName}</span><span className="block text-xs text-slate-500">{grades[agent.grade]||agent.grade}{agent.matricule?" · "+agent.matricule:""} · {agent.regime}</span></span></label>)}</div>
      {isAdmin&&selected.status==="draft"&&<div className="mt-5 flex justify-end"><button onClick={save} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{saving?<Loader2 className="animate-spin" size={16}/>:<CheckCircle2 size={16}/>} Enregistrer les modifications</button></div>}
    </section>}
    <p className="mt-4 text-xs text-slate-400">Les modifications portent uniquement sur la liste des présents. Elles ne changent pas le planning de travail des agents.</p>
  </div><style jsx global>{`@media print { body * { visibility: hidden !important; } .print-sheet, .print-sheet * { visibility: visible !important; } .print-sheet { position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; margin: 0 !important; border: 0 !important; box-shadow: none !important; } .print:hidden { display: none !important; } }`}</style></main>;
}
