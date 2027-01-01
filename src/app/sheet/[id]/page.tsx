"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import AssignmentWhy from "@/components/assignment-why";
import type { AssignmentExplanation } from "@/lib/assignment-explanation";
import { ArrowLeft, CheckCircle2, Loader2, Lock, LockOpen, Printer, Users } from "lucide-react";

type Agent={id:string;matricule:string|null;firstName:string;lastName:string;grade:string;regime:"12h"|"24h";active:boolean};
type Qualification={agentId:string;code:string;requiresChiefGrade:boolean};
type Assignment={id:string;agentId:string;family:string;vehicle:string;functionName:string;competencyCode:string;firstName:string;lastName:string;grade:string;locked:boolean;manual:boolean;generationExplanation?:AssignmentExplanation|null};
type AuditEntry={id:string;action:string;actorEmail:string;changedAt:string;previousLocked:boolean|null;newLocked:boolean|null;previousFirstName:string|null;previousLastName:string|null;newFirstName:string|null;newLastName:string|null};
type Sheet={id:string;serviceDate:string;shift:"jour"|"nuit";status:string;sourceFileName:string|null;agents:Agent[];assignments:Assignment[];audit:AuditEntry[]};
type Diagnostics={presentCount:number;totalPosts:number;impossibleCount:number;inactivePresent:string[];unqualifiedAgents:string[];posts:{vehicle:string;family:string;functionName:string;competencyCode:string;eligibleCount:number;eligibleAgents:{id:string;name:string}[];issue:string|null}[];canGenerate:boolean};
const chiefGrades=new Set(["sergent","sergent_chef","adjudant","adjudant_chef"]);
const grades:Record<string,string>={sapeur:"Sapeur",caporal:"Caporal",caporal_chef:"Caporal-chef",sergent:"Sergent",sergent_chef:"Sergent-chef",adjudant:"Adjudant",adjudant_chef:"Adjudant-chef",lieutenant:"Lieutenant",capitaine:"Capitaine",commandant:"Commandant",autre:"Autre"};
const dateLabel=(v:string)=>new Intl.DateTimeFormat("fr-FR",{day:"2-digit",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(v+"T12:00:00Z"));

export default function ManageDutySheetPage(){
 const params=useParams<{id:string}>(); const id=params.id;
 const {data:session,isPending}=authClient.useSession();
 const isAdmin=(session?.user as {role?:string}|undefined)?.role==="admin";
 const [sheet,setSheet]=useState<Sheet|null>(null); const [agents,setAgents]=useState<Agent[]>([]);
 const [qualifications,setQualifications]=useState<Qualification[]>([]); const [chosen,setChosen]=useState<string[]>([]); const [diagnostics,setDiagnostics]=useState<Diagnostics|null>(null); const [analysing,setAnalysing]=useState(false);
 const [loading,setLoading]=useState(true); const [saving,setSaving]=useState(false); const [generating,setGenerating]=useState(false); const [validating,setValidating]=useState(false); const [updating,setUpdating]=useState<string|null>(null);
 const [error,setError]=useState(""); const [message,setMessage]=useState("");
 async function refresh(){
  setError("");
  try{
   const [s,a,q]=await Promise.all([fetch("/api/duty-sheets/"+id,{cache:"no-store"}),fetch("/api/agents",{cache:"no-store"}),fetch("/api/agents/qualifications",{cache:"no-store"})]);
   const sj=await s.json(),aj=await a.json(),qj=await q.json();
   if(!s.ok)throw new Error(sj.error||"Chargement de la feuille impossible.");
   if(!a.ok)throw new Error(aj.error||"Chargement du personnel impossible.");
   if(!q.ok)throw new Error(qj.error||"Chargement des qualifications impossible.");
   setSheet(sj.data);setChosen(sj.data.agents.map((x:Agent)=>x.id));setAgents(aj.data);setQualifications(qj.data);
  }catch(e){setError(e instanceof Error?e.message:"Erreur de chargement.");}
  finally{setLoading(false);}
 }
 useEffect(()=>{if(session)void refresh();},[session,id]);
 async function analyse(){
  setAnalysing(true);setError("");setMessage("");
  try{const r=await fetch("/api/duty-sheets/"+id+"/diagnostics",{cache:"no-store"});const j=await r.json();if(!r.ok)throw new Error(j.error||"Analyse impossible.");setDiagnostics(j.data);}
  catch(e){setError(e instanceof Error?e.message:"Analyse impossible.");}finally{setAnalysing(false);}
 }
 async function generate(){
  if(!sheet)return;setGenerating(true);setError("");setMessage("");
  try{const r=await fetch("/api/duty-sheets/generate",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({dutySheetId:id})});const j=await r.json();if(!r.ok)throw new Error(j.error||"Génération impossible.");await refresh();setDiagnostics(null);const notices=[j.warning,j.data.searchLimitReached?"La limite de recherche a été atteinte : cette répartition est la meilleure trouvée dans la limite de calcul configurée, sans garantie qu’elle soit la meilleure possible.":null].filter(Boolean);setMessage((notices.length?notices.join(" ")+" ":"Répartition générée : ")+j.data.assignedCount+" poste(s) pourvu(s) sur "+j.data.totalPosts+".");}
  catch(e){setError(e instanceof Error?e.message:"Génération impossible.");}finally{setGenerating(false);}
 }
 async function save(){
  setSaving(true);setError("");setMessage("");
  try{const r=await fetch("/api/duty-sheets/"+id,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({agentIds:chosen})});const j=await r.json();if(!r.ok)throw new Error(j.error||"Modification impossible.");await refresh();setDiagnostics(null);setMessage("Liste des présents enregistrée. Relance le contrôle des compétences avant la génération.");}
  catch(e){setError(e instanceof Error?e.message:"Modification impossible.");}finally{setSaving(false);}
 }
 async function updateAssignment(assignmentId:string,patch:{agentId?:string;locked?:boolean}){
  setUpdating(assignmentId);setError("");setMessage("");
  try{const r=await fetch("/api/duty-sheets/"+id+"/assignments",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({assignmentId,...patch})});const j=await r.json();if(!r.ok)throw new Error(j.error||"Modification impossible.");await refresh();setMessage(patch.agentId?"Affectation manuelle enregistrée.":patch.locked?"Poste verrouillé.":"Poste déverrouillé.");}
  catch(e){setError(e instanceof Error?e.message:"Modification impossible.");}finally{setUpdating(null);}
 }
 async function validate(){
  if(!window.confirm("Valider définitivement cette feuille ? Les présences et les affectations ne pourront plus être modifiées."))return;
  setValidating(true);setError("");setMessage("");
  try{const r=await fetch("/api/duty-sheets/"+id+"/validate",{method:"POST"});const j=await r.json();if(!r.ok)throw new Error([j.error,...(j.missing||[])].filter(Boolean).join(" "));await refresh();setMessage("Feuille validée définitivement. Les affectations sont verrouillées.");}
  catch(e){setError(e instanceof Error?e.message:"Validation impossible.");}finally{setValidating(false);}
 }
 if(isPending||loading)return <main className="min-h-screen p-8 text-slate-600">Chargement de la feuille…</main>;
 if(!sheet)return <main className="min-h-screen p-8"><Link href="/sheet" className="text-orange-700">Retour aux feuilles de garde</Link><p className="mt-5 text-red-700">{error||"Feuille introuvable."}</p></main>;
 return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-8"><div className="print-content mx-auto max-w-6xl">
  <Link href="/sheet" className="print:hidden inline-flex items-center gap-2 text-sm font-semibold text-orange-700"><ArrowLeft size={16}/> Feuille de garde</Link>
  <div className="mb-7 mt-4 flex flex-wrap items-start justify-between gap-3"><div><div className="text-xs font-bold tracking-[.18em] text-orange-700">GESTION DE LA GARDE</div><h1 className="mt-2 text-3xl font-black">{dateLabel(sheet.serviceDate)} · {sheet.shift==="jour"?"Jour":"Nuit"}</h1><p className="mt-2 text-sm text-slate-500">{sheet.sourceFileName||"Import manuel"} · {chosen.length} agent(s) présent(s) · {sheet.status==="validated"?"Feuille validée":"Brouillon"}</p></div><button onClick={()=>window.print()} className="print:hidden inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white"><Printer size={15}/> Imprimer / PDF</button></div>
  {error&&<div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
  {message&&<div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div>}
  {!isAdmin&&<div className="mb-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-900">Consultation seule : seuls les administrateurs peuvent modifier cette feuille.</div>}
  <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">1. Agents présents</h2><p className="text-sm text-slate-500"><Users className="mr-1 inline" size={14}/>{chosen.length} présent(s)</p></div>{isAdmin&&sheet.status==="draft"&&<button onClick={save} disabled={saving} className="rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{saving?"Enregistrement…":"Enregistrer les présents"}</button>}</div><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{agents.filter(a=>a.active).map(a=><label key={a.id} className={`flex items-center gap-3 rounded-xl border p-3 ${chosen.includes(a.id)?"border-orange-300 bg-orange-50":"border-slate-200"}`}><input type="checkbox" checked={chosen.includes(a.id)} disabled={!isAdmin||sheet.status!=="draft"} onChange={e=>setChosen(v=>e.target.checked?[...v,a.id]:v.filter(x=>x!==a.id))} className="h-4 w-4 accent-orange-600"/><span><span className="block text-sm font-semibold">{a.firstName} {a.lastName}</span><span className="text-xs text-slate-500">{grades[a.grade]||a.grade} · {a.regime}</span></span></label>)}</div></section>
  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">2. Répartition des piquets</h2><p className="text-sm text-slate-500">{sheet.assignments.length} affectation(s) · {sheet.status==="validated"?"Validée":"À valider"}</p></div>{isAdmin&&sheet.status==="draft"&&<div className="print:hidden flex flex-wrap gap-2"><button onClick={analyse} disabled={analysing||generating||validating} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 disabled:opacity-50">{analysing?"Analyse…":"Analyser les compétences"}</button><button onClick={generate} disabled={generating||chosen.length===0||validating} className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{generating?"Génération…":"Générer les piquets"}</button><button onClick={validate} disabled={validating||generating} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{validating?"Validation…":"Valider définitivement"}</button></div>}</div>
  {diagnostics&&<div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Résultat du contrôle préalable</h3><span className={`rounded-full px-3 py-1 text-xs font-bold ${diagnostics.impossibleCount===0?"bg-emerald-100 text-emerald-800":"bg-amber-100 text-amber-900"}`}>{diagnostics.impossibleCount===0?"Tous les postes ont des candidats":diagnostics.impossibleCount+" poste(s) sans candidat"}</span></div><p className="mt-2 text-sm text-slate-600">{diagnostics.presentCount} présent(s) actif(s) · {diagnostics.totalPosts} poste(s) configuré(s).</p>{diagnostics.unqualifiedAgents.length>0&&<p className="mt-2 text-sm text-amber-900">Sans qualification active enregistrée : {diagnostics.unqualifiedAgents.join(", ")}.</p>}{diagnostics.inactivePresent.length>0&&<p className="mt-2 text-sm text-red-800">Agents archivés présents sur la feuille : {diagnostics.inactivePresent.join(", ")}.</p>}<div className="mt-3 space-y-2">{diagnostics.posts.filter(p=>p.eligibleCount===0).map((p,i)=><div key={i} className="rounded-lg border border-amber-200 bg-white p-3 text-sm"><strong>{p.vehicle} · {p.functionName}</strong><div className="text-amber-900">{p.issue||"Aucun candidat disponible"} · compétence {p.competencyCode}</div></div>)}</div><p className="mt-3 text-xs text-slate-500">Ce contrôle vérifie les qualifications et grades requis. La disponibilité simultanée d’un agent sur un seul poste est également prise en compte lors de la génération.</p></div>}\n  {sheet.assignments.length===0?<p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Aucune affectation générée pour le moment. Vérifie les présents puis lance la génération.</p>:<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{sheet.assignments.map(item=><div key={item.id} className="rounded-xl border border-slate-200 p-3"><div className="flex items-start justify-between gap-2"><div className="text-xs font-bold uppercase text-orange-700">{item.vehicle} · {item.functionName}</div>{item.locked?<span className="text-xs font-semibold text-amber-800"><Lock size={12} className="mr-1 inline"/>Verrouillé</span>:item.manual?<span className="text-xs font-semibold text-blue-800">Manuel</span>:null}</div><div className="mt-2 font-semibold">{item.firstName} {item.lastName}</div><div className="text-xs text-slate-500">{grades[item.grade]||item.grade} · {item.competencyCode}</div><AssignmentWhy id={item.id} explanation={item.generationExplanation} manual={item.manual} locked={item.locked} agentId={item.agentId} family={item.family}/>{isAdmin&&sheet.status==="draft"&&<div className="print:hidden mt-3 flex items-center gap-2"><select value={item.agentId} disabled={updating===item.id} onChange={e=>void updateAssignment(item.id,{agentId:e.target.value})} className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2 py-2 text-xs"><option value={item.agentId}>{item.firstName} {item.lastName}</option>{agents.filter(a=>a.active&&chosen.includes(a.id)&&a.id!==item.agentId&&qualifications.some(q=>q.agentId===a.id&&q.code===item.competencyCode&&(!q.requiresChiefGrade||chiefGrades.has(a.grade)))).map(a=><option key={a.id} value={a.id}>{a.firstName} {a.lastName} · {grades[a.grade]||a.grade}</option>)}</select><button title={item.locked?"Déverrouiller":"Verrouiller"} disabled={updating===item.id} onClick={()=>void updateAssignment(item.id,{locked:!item.locked})} className="rounded-lg border border-slate-200 p-2">{item.locked?<LockOpen size={16}/>:<Lock size={16}/>}</button></div>}</div>)}</div>}
  </section>
  <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
   <h2 className="text-lg font-bold">3. Historique des modifications</h2>
   <p className="mt-1 text-sm text-slate-500">Remplacements manuels et verrouillages enregistrés avec le compte administrateur.</p>
   {(!sheet.audit||sheet.audit.length===0)?<p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Aucune modification manuelle enregistrée pour cette feuille.</p>:<div className="mt-4 divide-y divide-slate-100">{[...sheet.audit].reverse().map(entry=><div key={entry.id} className="py-3 first:pt-0"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">{entry.action==="agent_changed"?"Remplacement d’agent":entry.action==="locked"?"Verrouillage d’un poste":entry.action==="unlocked"?"Déverrouillage d’un poste":"Modification d’affectation"}</strong><span className="text-xs text-slate-500">{new Intl.DateTimeFormat("fr-FR",{dateStyle:"short",timeStyle:"short"}).format(new Date(entry.changedAt))}</span></div><p className="mt-1 text-sm text-slate-700">{entry.previousFirstName||entry.previousLastName?((entry.previousFirstName||"")+" "+(entry.previousLastName||"")).trim()+" → ":""}{entry.newFirstName||entry.newLastName?((entry.newFirstName||"")+" "+(entry.newLastName||"")).trim():entry.newLocked===true?"Poste verrouillé":entry.newLocked===false?"Poste déverrouillé":"État modifié"}</p><p className="mt-1 text-xs text-slate-500">Effectué par {entry.actorEmail}</p></div>)}</div>}
  </section>
 </div><style jsx global>{`@media print { body * { visibility: hidden !important; } .print-content, .print-content * { visibility: visible !important; } .print-content { position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; max-width: none !important; margin: 0 !important; padding: 0 !important; } .print-content section { break-inside: avoid; border: 0 !important; box-shadow: none !important; } .print-content button, .print-content select { display: none !important; } }`}</style></main>;
}
