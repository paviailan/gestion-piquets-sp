"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

type Template = {
  shift: "jour" | "nuit";
  vehicle: string;
  family: "VSAV" | "FPT" | "EPC" | "VLPC";
  functionName: "chef" | "conducteur" | "equipier";
  competencyCode: string;
  sortOrder: number;
};
type Competency = { code: string; label: string; family: string | null; functionName: string };

const familyOptions = ["VSAV", "FPT", "EPC", "VLPC"] as const;
const functionOptions = [
  ["chef", "Chef"], ["conducteur", "Conducteur"], ["equipier", "Équipier"]
] as const;

export default function SettingsPage() {
  const { data: session, isPending } = authClient.useSession();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [competencies, setCompetencies] = useState<Competency[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const isAdmin = (session?.user as { role?: string } | undefined)?.role === "admin";

  useEffect(() => {
    if (!session) return;
    void Promise.all([
      fetch("/api/post-templates", { cache: "no-store" }).then(async r => {
        const d = await r.json(); if (!r.ok) throw new Error(d.error || "Chargement des postes impossible."); return d.data as Template[];
      }),
      fetch("/api/competencies", { cache: "no-store" }).then(async r => {
        const d = await r.json(); if (!r.ok) throw new Error(d.error || "Chargement des compétences impossible."); return d.data as Competency[];
      })
    ]).then(([rows, skills]) => { setTemplates(rows); setCompetencies(skills); })
      .catch(error => setMessage(error instanceof Error ? error.message : "Erreur de chargement."))
      .finally(() => setLoading(false));
  }, [session]);

  function update(index: number, patch: Partial<Template>) {
    setTemplates(current => current.map((item, i) => i === index ? { ...item, ...patch } : item));
  }

  function addTemplate(shift: "jour" | "nuit") {
    const family = "VSAV";
    const competency = competencies.find(c => c.family === family);
    setTemplates(current => [...current, {
      shift, vehicle: "Nouveau véhicule", family, functionName: "chef",
      competencyCode: competency?.code || "", sortOrder: current.filter(x => x.shift === shift).length + 1
    }]);
  }

  async function save() {
    setSaving(true); setMessage("");
    try {
      const response = await fetch("/api/post-templates", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templates })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Enregistrement impossible.");
      setMessage(`Paramétrage enregistré : ${result.count} postes.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Erreur d'enregistrement.");
    } finally { setSaving(false); }
  }

  if (isPending || loading && session) return <main className="min-h-screen bg-slate-50 p-8">Chargement du paramétrage…</main>;

  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-8">
    <div className="mx-auto max-w-6xl">
      <Link href="/" className="text-sm font-semibold text-orange-700">← Tableau de bord</Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl font-black">Paramétrage des piquets</h1><p className="mt-1 text-slate-500">Configurez séparément les postes de jour et de nuit.</p></div>
        {isAdmin && <button onClick={() => void save()} disabled={saving || templates.length === 0} className="rounded-xl bg-orange-600 px-5 py-3 font-bold text-white disabled:opacity-50">{saving ? "Enregistrement…" : "Enregistrer le paramétrage"}</button>}
      </div>
      {message && <p role="status" className="mt-5 rounded-xl bg-orange-50 p-3 text-sm text-orange-900">{message}</p>}
      {!isAdmin && <p className="mt-5 rounded-xl bg-blue-50 p-3 text-sm text-blue-900">Consultation seule : seul un administrateur peut modifier les postes.</p>}
      {(["jour", "nuit"] as const).map(shift => <section key={shift} className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4"><div><h2 className="text-lg font-bold">{shift === "jour" ? "Garde de jour" : "Garde de nuit"}</h2><p className="text-sm text-slate-500">{templates.filter(t => t.shift === shift).length} postes configurés</p></div>{isAdmin && <button onClick={() => addTemplate(shift)} className="rounded-lg border border-orange-200 px-3 py-2 text-sm font-semibold text-orange-700">+ Ajouter un poste</button>}</div>
        <div className="divide-y divide-slate-100">
          {templates.map((item, index) => item.shift !== shift ? null : <div key={index} className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_1.5fr_auto] lg:items-end">
            <label className="text-xs font-bold uppercase text-slate-500">Véhicule<input disabled={!isAdmin} value={item.vehicle} onChange={e => update(index, { vehicle: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal normal-case"/></label>
            <label className="text-xs font-bold uppercase text-slate-500">Famille<select disabled={!isAdmin} value={item.family} onChange={e => { const family = e.target.value as Template["family"]; const match = competencies.find(c => c.family === family && c.functionName === item.functionName); update(index, { family, competencyCode: match?.code || item.competencyCode }); }} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal normal-case">{familyOptions.map(f => <option key={f}>{f}</option>)}</select></label>
            <label className="text-xs font-bold uppercase text-slate-500">Fonction<select disabled={!isAdmin} value={item.functionName} onChange={e => { const functionName = e.target.value as Template["functionName"]; const match = competencies.find(c => c.family === item.family && c.functionName === functionName); update(index, { functionName, competencyCode: match?.code || item.competencyCode }); }} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal normal-case">{functionOptions.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <label className="text-xs font-bold uppercase text-slate-500">Compétence requise<select disabled={!isAdmin} value={item.competencyCode} onChange={e => update(index, { competencyCode: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal normal-case">{competencies.map(c => <option key={c.code} value={c.code}>{c.label}</option>)}</select></label>
            {isAdmin && <button onClick={() => setTemplates(current => current.filter((_, i) => i !== index))} className="rounded-lg px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">Supprimer</button>}
          </div>)}
          {templates.filter(t => t.shift === shift).length === 0 && <p className="p-6 text-center text-sm text-slate-500">Aucun poste configuré pour cette garde.</p>}
        </div>
      </section>)}
      <p className="mt-6 text-sm text-slate-500">Les compétences disponibles proviennent du référentiel de compétences. Une modification de ce paramétrage ne change pas les affectations déjà enregistrées.</p>
    </div>
  </main>;
}
