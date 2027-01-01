"use client";

import { ChangeEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { normalizeDutySheetValue, parseDutySheetCsv } from "@/lib/parse-duty-sheet-csv";
import { selectDemoAgents, type DemoScenario } from "@/lib/demo-selection";
import { ArrowLeft, CalendarDays, CheckCircle2, FileSpreadsheet, FileUp, Loader2, ShieldCheck, Users, XCircle } from "lucide-react";

type Agent = { id: string; matricule: string | null; firstName: string; lastName: string; grade: string; regime: "12h" | "24h"; active: boolean };
type Row = { source: string; line: number; agentId: string };
type ExistingSheet = { id: string; serviceDate: string; shift: "jour" | "nuit"; status: string; presentCount: number; sourceFileName: string | null };

const gradeLabels: Record<string, string> = {
  sapeur: "Sapeur", caporal: "Caporal", caporal_chef: "Caporal-chef", sergent: "Sergent",
  sergent_chef: "Sergent-chef", adjudant: "Adjudant", adjudant_chef: "Adjudant-chef",
  lieutenant: "Lieutenant", capitaine: "Capitaine", commandant: "Commandant", autre: "Autre"
};

export default function DutySheetImportPage() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const isAdmin = (session?.user as { role?: string } | undefined)?.role === "admin";
  const [agents, setAgents] = useState<Agent[]>([]);
  const [existingSheets, setExistingSheets] = useState<ExistingSheet[]>([]);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [date, setDate] = useState(() => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; });
  const [shift, setShift] = useState<"jour" | "nuit">("jour");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session) return;
    Promise.all([fetch("/api/agents", { cache: "no-store" }), fetch("/api/duty-sheets", { cache: "no-store" })])
      .then(async ([agentsResponse, sheetsResponse]) => {
        const agentsResult = await agentsResponse.json();
        const sheetsResult = await sheetsResponse.json();
        if (!agentsResponse.ok) throw new Error(agentsResult.error || "Chargement du personnel impossible.");
        if (!sheetsResponse.ok) throw new Error(sheetsResult.error || "Chargement des feuilles existantes impossible.");
        setAgents(agentsResult.data); setExistingSheets(sheetsResult.data);
      })
      .catch(reason => setError(reason instanceof Error ? reason.message : "Erreur de chargement."));
  }, [session]);

  const matchedCount = rows.filter(row => row.agentId).length;
  const unmatchedCount = rows.length - matchedCount;
  const selectedIds = useMemo(() => rows.filter(row => row.agentId).map(row => row.agentId), [rows]);
  const duplicateIds = useMemo(() => selectedIds.filter((id, index) => selectedIds.indexOf(id) !== index), [selectedIds]);
  const existingDate = existingSheets.find(sheet => sheet.serviceDate === date && sheet.shift === shift);
  const canSave = rows.length > 0 && unmatchedCount === 0 && duplicateIds.length === 0 && !saving && !existingDate;
  const demoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
  const demoComplete = demoMode ? selectDemoAgents(agents,"complete").length : 0;
  const demoRestricted = demoMode ? selectDemoAgents(agents,"without_chiefs").length : 0;
  function loadDemoScenario(scenario:DemoScenario) {
    if (!demoMode || !isAdmin) return;
    const selected = selectDemoAgents(agents,scenario);
    if (!selected.length) {setError("Aucun agent fictif actif ne correspond à ce scénario.");return;}
    setError("");setMessage("");setFileName(scenario==="complete"?"DEMO - effectif complet":"DEMO - effectif restreint");
    setRows(selected.map((agent,index)=>({source:agent.matricule+" · "+agent.firstName+" "+agent.lastName,line:index+1,agentId:agent.id})));
  }

  function findAgent(value: string) {
    const key = normalizeDutySheetValue(value);
    return agents.find(agent => normalizeDutySheetValue(agent.matricule || "") === key || normalizeDutySheetValue(agent.firstName + agent.lastName) === key || normalizeDutySheetValue(agent.lastName + agent.firstName) === key);
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(""); setMessage(""); setRows([]); setFileName(file.name); setLoading(true);
    try {
      if (!file.name.toLowerCase().endsWith(".csv")) throw new Error("Pour cette première version, importe un fichier CSV. Tu peux exporter ta feuille Excel au format CSV depuis Excel.");
      const content = await file.text();
      const names = parseDutySheetCsv(content);
      if (!names.length) throw new Error("Aucun agent détecté. Vérifie le contenu du CSV.");
      const mapped = names.map((source, index) => ({ source, line: index + 1, agentId: findAgent(source)?.id || "" }));
      setRows(mapped);
      if (!agents.length) setError("Le référentiel du personnel n’est pas chargé. Actualise la page puis réessaie.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Lecture du fichier impossible.");
    } finally { setLoading(false); event.target.value = ""; }
  }

  async function saveImport() {
    setSaving(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/duty-sheets/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceDate: date, shift, sourceFileName: fileName, agentIds: selectedIds })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Enregistrement impossible.");
      router.push("/sheet/" + result.data.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Enregistrement impossible.");
    } finally { setSaving(false); }
  }

  if (isPending) return <main className="min-h-screen p-8 text-slate-600">Chargement…</main>;

  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-8">
    <div className="mx-auto max-w-5xl">
      <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700"><ArrowLeft size={16}/> Tableau de bord</Link>
      <div className="mb-7 mt-4 flex flex-wrap items-start justify-between gap-4">
        <div><div className="text-xs font-bold tracking-[.18em] text-brand-700">FEUILLE DE GARDE</div><h1 className="mt-2 text-3xl font-black">Importer les présents</h1><p className="mt-2 max-w-2xl text-sm text-slate-500">Charge une liste d’agents, vérifie les correspondances avec le personnel enregistré, puis sauvegarde la présence de cette garde.</p></div>
        <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800"><ShieldCheck className="mr-2 inline" size={16}/> Contrôle avant enregistrement</div>
      </div>

      {!isAdmin && <div className="mb-5 rounded-xl bg-blue-50 p-4 text-sm text-blue-900">Compte en lecture seule : seul un administrateur peut importer une feuille de garde.</div>}
      {error && <div role="alert" className="mb-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"><XCircle size={18}/>{error}</div>}
      {message && <div role="status" className="mb-5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"><CheckCircle2 size={18}/>{message}</div>}

      {existingSheets.length > 0 && <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-3"><h2 className="text-lg font-bold">Feuilles déjà enregistrées</h2><p className="text-sm text-slate-500">Reprendre une garde en brouillon ou consulter une feuille validée.</p></div><div className="divide-y divide-slate-100">{existingSheets.slice(0,8).map(sheet=><div key={sheet.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="flex items-center gap-3"><CalendarDays size={18} className="text-brand-700"/><div><div className="text-sm font-bold">{new Intl.DateTimeFormat("fr-FR",{day:"2-digit",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(sheet.serviceDate+"T12:00:00Z"))} · {sheet.shift==="jour"?"Jour":"Nuit"}</div><div className="text-xs text-slate-500">{sheet.presentCount} présent(s) · {sheet.status==="draft"?"Brouillon":"Validée"}</div></div></div><Link href={"/sheet/"+sheet.id} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold">Ouvrir</Link></div>)}</div><Link href="/history" className="mt-3 inline-block text-sm font-semibold text-brand-700">Voir tout l’historique →</Link></section>}

      <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-lg font-bold">1. Informations de la garde</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">Date de garde<input type="date" value={date} onChange={event => setDate(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"/></label>
          <label className="text-sm font-semibold">Type de garde<select value={shift} onChange={event => setShift(event.target.value as "jour" | "nuit")} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="jour">Garde de jour</option><option value="nuit">Garde de nuit</option></select></label>
        </div>
        {existingDate&&<p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Une feuille existe déjà pour cette date et cette vacation. <Link className="font-bold underline" href={"/sheet/"+existingDate.id}>Ouvrir la feuille existante</Link> ou choisir une autre date.</p>}
      </section>

      <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-2 text-lg font-bold">2. Liste des agents présents</h2>
        {demoMode&&isAdmin&&<div className="mb-4 rounded-xl border border-brand-200 bg-brand-50 p-4"><h3 className="font-bold text-brand-800">Essai rapide sans fichier</h3><p className="mt-1 text-sm text-slate-700">Charge un jeu de personnels fictifs, vérifie la liste puis enregistre-la à la date et à la vacation choisies. Les compétences actuelles restent appliquées.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={!demoComplete||loading||saving} onClick={()=>loadDemoScenario("complete")} className="rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">Effectif complet · {demoComplete} SP</button><button type="button" disabled={!demoRestricted||loading||saving} onClick={()=>loadDemoScenario("without_chiefs")} className="rounded-lg border border-brand-300 bg-white px-4 py-2.5 text-sm font-bold text-brand-800 disabled:opacity-50">Effectif restreint · {demoRestricted} SP</button></div><p className="mt-2 text-xs text-slate-600">Le jeu restreint a été initialement conçu sans chefs pour tester les postes non pourvus ; il reflète les modifications du personnel de la démo.</p></div>}
        <p className="mb-4 text-sm text-slate-500">Format accepté actuellement : CSV avec une colonne « Matricule » ou « Nom » / « Agent », ou une identité par ligne. Les fichiers Excel peuvent être exportés en CSV.</p>
        <label className="flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center hover:border-brand-400">
          {loading ? <Loader2 className="mb-2 animate-spin text-brand-600" size={28}/> : <FileUp className="mb-2 text-brand-600" size={28}/>}
          <span className="font-bold">{loading ? "Lecture du fichier…" : fileName || "Choisir un fichier CSV"}</span>
          <span className="mt-1 text-xs text-slate-500">Clique ici pour parcourir ton ordinateur</span>
          <input type="file" accept=".csv,text/csv" onChange={handleFile} className="hidden" disabled={!isAdmin || loading}/>
        </label>
      </section>

      {rows.length > 0 && <section className="mb-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5"><div><h2 className="text-lg font-bold">3. Vérification des correspondances</h2><p className="mt-1 text-sm text-slate-500">Chaque ligne doit correspondre à un agent actif du référentiel.</p></div><div className="flex gap-2 text-xs font-bold"><span className="rounded-full bg-emerald-50 px-3 py-2 text-emerald-800">{matchedCount} reconnu(s)</span><span className="rounded-full bg-amber-50 px-3 py-2 text-amber-800">{unmatchedCount} à vérifier</span></div></div>
        <div className="divide-y divide-slate-100">
          {rows.map((row, index) => <div key={index} className="grid gap-2 p-4 sm:grid-cols-[1fr_1.2fr] sm:items-center">
            <div className="min-w-0"><div className="truncate text-sm font-semibold">{row.source}</div><div className="text-xs text-slate-400">Entrée {row.line}</div></div>
            <select value={row.agentId} onChange={event => setRows(current => current.map((item, i) => i === index ? { ...item, agentId: event.target.value } : item))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">— Sélectionner l’agent correspondant —</option>
              {agents.map(agent => <option key={agent.id} value={agent.id}>{agent.firstName} {agent.lastName} · {gradeLabels[agent.grade] || agent.grade}{agent.matricule ? " · " + agent.matricule : ""}</option>)}
            </select>
          </div>)}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 p-5"><div className="flex items-center gap-2 text-xs text-slate-500"><Users size={16}/>{rows.length} ligne(s) importée(s) · {new Set(selectedIds).size} agent(s) distinct(s)</div><button onClick={saveImport} disabled={!isAdmin || !canSave} className="rounded-xl bg-brand-700 px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">{saving ? "Enregistrement…" : "Valider et enregistrer les présents"}</button></div>
        {duplicateIds.length > 0 && <p className="px-5 pb-4 text-sm text-red-700">Un même agent est sélectionné plusieurs fois. Corrige les doublons avant de continuer.</p>}
      </section>}

      <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs leading-5 text-slate-500"><FileSpreadsheet className="mr-2 inline" size={16}/> Après l’enregistrement, tu accèdes directement à la gestion des piquets de cette garde. L’import concerne uniquement les présences et ne modifie pas le planning de travail des agents.</div>
    </div>
  </main>;
}
