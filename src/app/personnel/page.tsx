"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

type Agent = {
  id: string;
  matricule: string | null;
  firstName: string;
  lastName: string;
  grade: string;
  regime: "12h" | "24h";
  active: boolean;
};

const grades = [
  ["sapeur", "Sapeur"], ["caporal", "Caporal"], ["caporal_chef", "Caporal-chef"],
  ["sergent", "Sergent"], ["sergent_chef", "Sergent-chef"], ["adjudant", "Adjudant"],
  ["adjudant_chef", "Adjudant-chef"], ["lieutenant", "Lieutenant"],
  ["capitaine", "Capitaine"], ["commandant", "Commandant"], ["autre", "Autre"]
];

export default function PersonnelPage() {
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [matricule, setMatricule] = useState("");
  const [grade, setGrade] = useState("caporal");
  const [regime, setRegime] = useState<"12h" | "24h">("24h");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const isAdmin = (session?.user as (typeof session.user & { role?: string }) | undefined)?.role === "admin";

  const loadAgents = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/agents", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Chargement impossible.");
      setAgents(result.data);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Erreur de chargement.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (session) void loadAgents(); }, [session, loadAgents]);

  async function addAgent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName, lastName, matricule: matricule || null, grade, regime })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Création impossible.");
      setFirstName(""); setLastName(""); setMatricule("");
      setMessage("Agent ajouté au personnel.");
      await loadAgents();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Erreur.");
    } finally {
      setSaving(false);
    }
  }

  async function archiveAgent(agent: Agent) {
    if (!window.confirm(`Archiver ${agent.firstName} ${agent.lastName} ?`)) return;
    const response = await fetch(`/api/agents/${agent.id}`, { method: "DELETE" });
    const result = await response.json();
    if (!response.ok) { setMessage(result.error || "Archivage impossible."); return; }
    setMessage("Agent archivé. Son historique est conservé.");
    await loadAgents();
  }

  if (sessionPending || loading && session) return <main className="min-h-screen bg-slate-50 p-8 text-slate-600">Chargement du personnel…</main>;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div><Link href="/" className="text-sm font-semibold text-orange-700">← Tableau de bord</Link><h1 className="mt-3 text-3xl font-black">Gestion du personnel</h1><p className="mt-1 text-slate-500">Référentiel des agents, grades et régimes de garde.</p></div>
          <button onClick={() => authClient.signOut().then(() => location.assign("/sign-in"))} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold">Déconnexion</button>
        </div>
        {message && <p role="status" className="mb-5 rounded-xl bg-orange-50 p-3 text-sm text-orange-900">{message}</p>}
        {isAdmin && <form onSubmit={addAgent} className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-bold">Ajouter un agent</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-sm font-semibold">Prénom<input required value={firstName} onChange={e => setFirstName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"/></label>
            <label className="text-sm font-semibold">Nom<input required value={lastName} onChange={e => setLastName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"/></label>
            <label className="text-sm font-semibold">Matricule<input value={matricule} onChange={e => setMatricule(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"/></label>
            <label className="text-sm font-semibold">Grade<select value={grade} onChange={e => setGrade(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal">{grades.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label className="text-sm font-semibold">Régime<select value={regime} onChange={e => setRegime(e.target.value as "12h" | "24h")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"><option value="12h">12 heures</option><option value="24h">24 heures</option></select></label>
          </div>
          <button disabled={saving} className="mt-4 rounded-xl bg-orange-600 px-5 py-2.5 font-bold text-white disabled:opacity-60">{saving ? "Enregistrement…" : "Ajouter l’agent"}</button>
        </form>}
        {!isAdmin && <p className="mb-5 rounded-xl bg-blue-50 p-3 text-sm text-blue-900">Compte en lecture seule. Seul un administrateur peut modifier le personnel.</p>}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4"><h2 className="font-bold">Agents actifs</h2><span className="text-sm text-slate-500">{agents.length} agent(s)</span></div>
          {agents.length === 0 ? <p className="p-8 text-center text-slate-500">{loading ? "Chargement…" : "Aucun agent enregistré pour le moment."}</p> : <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Agent</th><th className="px-5 py-3">Matricule</th><th className="px-5 py-3">Grade</th><th className="px-5 py-3">Régime</th>{isAdmin && <th className="px-5 py-3">Action</th>}</tr></thead><tbody>{agents.map(agent => <tr key={agent.id} className="border-t border-slate-100"><td className="px-5 py-3 font-semibold">{agent.firstName} {agent.lastName}</td><td className="px-5 py-3 text-slate-500">{agent.matricule || "—"}</td><td className="px-5 py-3">{grades.find(([value]) => value === agent.grade)?.[1] || agent.grade}</td><td className="px-5 py-3">{agent.regime}</td>{isAdmin && <td className="px-5 py-3"><button onClick={() => void archiveAgent(agent)} className="font-semibold text-red-700 hover:underline">Archiver</button></td>}</tr>)}</tbody></table></div>}
        </section>
      </div>
    </main>
  );
}
