"use client";

import { useState } from "react";
import { ChevronDown, Info, ShieldCheck } from "lucide-react";
import type { AssignmentExplanation } from "@/lib/assignment-explanation";

const fmt = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const signed = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + fmt(Math.abs(n));
const clamp = (n: number) => Math.max(0, Math.min(100, n));

function explanationSummary(e: AssignmentExplanation): string {
  if (e.eligibleCount === 1) return "Seul candidat admissible parmi les présents non réservés à un poste protégé.";
  if (e.higherPriorityCount > 0) {
    if (e.higherPriorityOtherPostsCount === e.higherPriorityCount)
      return "Les candidats mieux placés pour ce poste pris isolément sont retenus sur d’autres piquets. Le moteur optimise toute la feuille.";
    return "Choix issu de la répartition globale. Certains candidats sont mieux placés pour ce poste pris isolément : la priorité individuelle n’est pas le seul critère de remplissage.";
  }
  if (e.objective?.enabled && e.objective.gap !== null && e.objective.gap < 0)
    return "Agent parmi les candidats prioritaires sur ce poste ; cette affectation contribue au rattrapage de son objectif.";
  if (e.objective?.enabled && e.objective.gap !== null && e.objective.gap >= 0)
    return "Agent déjà à la cible ou au-dessus. Le poste reste nécessaire pour équilibrer et pourvoir l’ensemble de la garde.";
  return "Agent admissible retenu par la répartition globale ; le moteur prend aussi en compte les règles de rotation.";
}

export default function AssignmentWhy({ id, explanation, manual, locked, agentId, family }: {
  id: string;
  explanation: AssignmentExplanation | null | undefined;
  manual: boolean;
  locked: boolean;
  agentId: string;
  family: string;
}) {
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const visible = pinned || hovered;
  // Never attribute another agent's historical snapshot to a manual replacement.
  const e = !manual && explanation?.version === 1 && explanation.agentId === agentId && explanation.family === family
    ? explanation : null;
  const objective = e?.objective;
  const percentGoal = objective?.mode === "percentage";
  const label = e ? (e.actualPercent === null ? "Pas encore de données" : fmt(e.actualPercent) + " %") +
    (objective?.enabled && percentGoal ? " / " + fmt(objective.target) + " %" : "") : "";
  const panelId = "why-" + id;

  return <div
    className="relative mt-3 print:hidden"
    onPointerEnter={event => { if (event.pointerType === "mouse") setHovered(true); }}
    onPointerLeave={event => { if (event.pointerType === "mouse") setHovered(false); }}
    onKeyDown={event => { if (event.key === "Escape") { setPinned(false); setHovered(false); } }}
  >
    <button type="button" aria-expanded={visible} aria-controls={panelId}
      onClick={() => setPinned(value => !value)}
      className="flex w-full flex-wrap items-center justify-between gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-left text-sm font-bold text-brand-800 hover:border-brand-400 hover:bg-brand-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500">
      <span className="inline-flex items-center gap-1.5"><Info size={15} className="text-brand-700"/> Pourquoi ce choix ?</span>
      <span className="inline-flex items-center gap-1 font-bold text-brand-800 tabular-nums">{label}<ChevronDown size={14} className={visible ? "rotate-180" : ""}/></span>
    </button>
    {visible && <div id={panelId} role="region" aria-label="Justification de l’affectation" className="pt-2 sm:absolute sm:left-0 sm:right-0 sm:top-full sm:z-30">
      <div className="rounded-xl border border-slate-300 bg-white p-4 text-sm leading-relaxed text-slate-700 shadow-xl">
        {manual ? <p><strong>Affectation manuelle.</strong> Le choix a été effectué par un utilisateur, pas par le moteur de génération.</p> :
          !e ? <p><strong>Justification non enregistrée.</strong> Cette affectation date d’avant cette fonctionnalité{locked ? " ou provient d’un poste conservé." : ". Relance la génération si la feuille est en brouillon."}</p> :
          <>
            <div className="mb-2 flex items-center gap-1.5 font-bold text-emerald-800"><ShieldCheck size={15}/> Compétence requise vérifiée</div>
            <p className="font-semibold text-slate-900">{explanationSummary(e)}</p>
            <div className="mt-3 rounded-lg bg-slate-50 p-2.5">
              <div className="flex items-center justify-between gap-2"><strong>{e.family} · {e.year}</strong><span className="text-slate-500">{e.familyAssignments} / {e.presences} gardes</span></div>
              <div className="mt-1 flex items-end justify-between gap-2">
                <div><p className="text-[11px] text-slate-500">Taux avant la garde</p><p className="text-2xl font-black tabular-nums text-slate-900">{e.actualPercent === null ? "—" : fmt(e.actualPercent) + " %"}</p></div>
                <div className="text-right"><p className="text-[11px] text-slate-500">Cible annuelle</p><p className="text-xl font-bold tabular-nums">{!objective ? "Non définie" : !objective.enabled ? "Désactivée" : fmt(objective.target)+(percentGoal ? " %" : " gardes")}</p></div>
              </div>
              {percentGoal && objective?.enabled && <div className="mt-2">
                <div className="relative h-3 rounded-full bg-slate-200" aria-label={e.actualPercent === null ? "Pas encore de taux" : "Taux actuel : " + fmt(e.actualPercent) + " pour cent, cible : " + fmt(objective.target) + " pour cent"}>
                  <div className={"h-full rounded-full "+(objective.gap===null?"bg-slate-500":objective.gap<0?"bg-rose-700":objective.gap===0?"bg-emerald-700":"bg-amber-600")} style={{ width: clamp(e.actualPercent ?? 0) + "%" }}/>
                  <span className="absolute -top-1 h-5 w-0.5 rounded-full bg-slate-800" style={{ left: "calc(" + clamp(objective.target) + "% - 1px)" }}/>
                </div>
                <div className="mt-2 text-right text-xs text-slate-600">Repère noir : cible</div>
              </div>}
              {objective?.enabled && objective.gap !== null && <p className={"mt-1 font-bold " + (objective.gap < 0 ? "text-rose-700" : objective.gap === 0 ? "text-emerald-700" : "text-amber-700")}>Écart : {signed(objective.gap)} {percentGoal ? "points" : "garde(s)"}</p>}
              {e.actualPercent === null && <p className="mt-1 text-slate-500">Aucune présence validée antérieure cette année.</p>}
              <p className="mt-2 border-t border-slate-200 pt-2 font-semibold text-emerald-800">Après validation : {fmt(e.projectedPercent)} % ({e.familyAssignments + 1} / {e.presences + 1})</p>
              {objective?.enabled && objective.mode === "count" && <p className="font-semibold text-emerald-800">{e.familyAssignments + 1} / {objective.target} gardes visées</p>}
            </div>
            <ul className="mt-3 list-disc space-y-0.5 pl-4">
              <li>{e.eligibleCount} candidat(s) admissible(s), dont {e.otherPostsCount} autre(s) retenu(s) sur un autre piquet.</li>
              {e.higherPriorityCount > 0 && <li>{e.higherPriorityCount} mieux classé(s) sur les critères 24 h et objectifs, dont {e.higherPriorityOtherPostsCount} affecté(s) ailleurs.</li>}
              {e.lastFamilies.length > 0 && <li>Dernière garde : {e.lastFamilies.join(", ")}.</li>}
              {e.nightVsavCount !== null && <li>Historique VSAV de nuit : {e.nightVsavCount} garde(s).</li>}
              {e.doubleVsav && <li className="font-semibold text-amber-800">Double VSAV sur 24 h : pénalité prise en compte.</li>}
            </ul>
            {e.searchLimitReached && <p className="mt-2 rounded-md bg-amber-50 p-2 text-amber-900">{e.optimizer==="min_cost_max_flow"?"Limite de calcul atteinte : couverture maximale garantie, optimisation des préférences non démontrée.":"Limite de recherche atteinte : meilleure répartition trouvée, sans garantie d’optimalité."}</p>}
            {e.optimizer==="min_cost_max_flow"&&!e.searchLimitReached&&<p className="mt-2 text-xs font-semibold text-slate-600">Répartition globale optimale pour les postes générés, selon les critères du moteur à cette date.</p>}
            <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-500">Données de la génération du {new Intl.DateTimeFormat("fr-FR", {dateStyle:"short", timeStyle:"short", timeZone:"Europe/Paris"}).format(new Date(e.generatedAt))}, avant cette garde. Jour et nuit cumulés, toutes fonctions confondues.</p>
          </>}
      </div>
    </div>}
  </div>;
}
