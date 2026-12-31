"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity, ArrowDownToLine, ArrowRight, BarChart3, CalendarDays, CheckCircle2,
  ChevronDown, ClipboardList, FileSpreadsheet, FileUp, Flame, LayoutDashboard,
  Settings2, ShieldCheck, Users, WandSparkles, Clock3, Menu, X
} from "lucide-react";

type Shift = "jour" | "nuit";

const dayPosts = [
  ["VSAV 1", "Chef", "Conducteur", "Équipier"],
  ["VSAV 2", "Chef", "Conducteur", "Équipier"],
  ["EPC", "Chef", "Conducteur", "Équipier"],
  ["VLPC", "—", "Conducteur", "—"],
  ["FPT", "Chef", "Conducteur", "Équipier"]
];

const nightPosts = [
  ["VSAV 1", "Chef", "Conducteur", "Équipier"],
  ["VSAV 2", "Chef", "Conducteur", "Équipier"],
  ["EPC", "Chef", "Conducteur", "Équipier"]
];

const navItems = [
  { label: "Vue d’ensemble", icon: LayoutDashboard },
  { label: "Feuille de garde", icon: ClipboardList },
  { label: "Personnel", icon: Users },
  { label: "Objectifs annuels", icon: BarChart3 },
  { label: "Historique", icon: CalendarDays },
  { label: "Statistiques", icon: BarChart3 },
  { label: "Paramètres", icon: Settings2 }
];

export default function Home() {
  const router = useRouter();
  const [shift, setShift] = useState<Shift>("jour");
  const [active, setActive] = useState("Vue d’ensemble");
  const [mobileOpen, setMobileOpen] = useState(false);
  const positions = useMemo(() => shift === "jour" ? dayPosts : nightPosts, [shift]);
  const total = shift === "jour" ? 13 : 9;
  const year = new Date().getFullYear();
  const [metrics, setMetrics] = useState<{agents:number|null;targets:number|null;validatedAssignments:number|null}>({agents:null,targets:null,validatedAssignments:null});
  const [metricsLoading, setMetricsLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    async function read(path: string) {
      const response = await fetch(path, { cache: "no-store" });
      if (!response.ok) throw new Error("Chargement impossible");
      return response.json();
    }
    void Promise.allSettled([read("/api/agents"), read("/api/annual-targets?year="+year), read("/api/statistics?year="+year)]).then(([staff,targets,stats]) => {
      if (cancelled) return;
      setMetrics({
        agents: staff.status==="fulfilled" ? staff.value.count : null,
        targets: targets.status==="fulfilled" ? targets.value.data.length : null,
        validatedAssignments: stats.status==="fulfilled" ? stats.value.summary.assignments : null,
      });
      setMetricsLoading(false);
    });
    return () => { cancelled = true; };
  }, [year]);

  return (
    <main className="app-shell">
      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><Flame size={23} strokeWidth={2.3} /></div>
          <div><strong>PIQUETS <span>SP</span></strong><small>GESTION OPÉRATIONNELLE</small></div>
          <button className="mobile-close" onClick={() => setMobileOpen(false)} aria-label="Fermer"><X size={20}/></button>
        </div>
        <div className="station-label">ESPACE DE TRAVAIL</div>
        <nav>
          {navItems.map(({ label, icon: Icon }) => (
            <button key={label} className={`nav-link ${active === label ? "active" : ""}`} onClick={() => { setActive(label); setMobileOpen(false); if (label === "Personnel") router.push("/personnel"); if (label === "Paramètres") router.push("/settings"); if (label === "Objectifs annuels") router.push("/objectives"); if (label === "Feuille de garde") router.push("/sheet"); if (label === "Historique") router.push("/history"); if (label === "Statistiques") router.push("/statistics"); }}>
              <Icon size={18}/><span>{label}</span>{label === "Feuille de garde" && <span className="nav-dot"/>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="security-note"><ShieldCheck size={17}/><span>Données protégées<br/><small>Accès sécurisé</small></span></div>
          <div className="profile"><div className="avatar">SP</div><div><strong>Administrateur</strong><small>Gestion du centre</small></div><ChevronDown size={16}/></div>
        </div>
      </aside>

      {mobileOpen && <button className="scrim" onClick={() => setMobileOpen(false)} aria-label="Fermer le menu"/>}
      <section className="main-area">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Ouvrir le menu"><Menu/></button>
          <div className="breadcrumb">Espace opérationnel <span>/</span> <b>{active}</b></div>
          <div className="topbar-right"><span className="status-pill"><i/> Système prêt</span><div className="top-avatar">SP</div></div>
        </header>

        <div className="page-content">
          <div className="welcome-row">
            <div><div className="eyebrow"><span className="eyebrow-line"/> PILOTAGE DES AFFECTATIONS</div><h1>Vue d’ensemble</h1><p className="subtitle">Préparez, répartissez et suivez vos équipes en quelques instants.</p></div>
            <div className="date-chip"><CalendarDays size={16}/> <span>{new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date())}</span></div>
          </div>

          <div className="hero-card">
            <div className="hero-copy"><div className="hero-kicker"><WandSparkles size={15}/> RÉPARTITION INTELLIGENTE</div><h2>La bonne personne,<br/><em>au bon piquet.</em></h2><p>Une répartition pensée pour les compétences, l’équité et la rotation de vos équipes.</p><button className="hero-button" onClick={() => router.push("/sheet")}>Préparer une feuille de garde <ArrowRight size={17}/></button></div>
            <div className="hero-graphic" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="hero-emblem"><Flame size={54}/></div><div className="float-card float-top"><CheckCircle2 size={16}/> Compétences vérifiées</div><div className="float-card float-bottom"><Activity size={16}/> Rotation équilibrée</div><div className="graphic-dot dot-one"/><div className="graphic-dot dot-two"/></div>
          </div>

          <div className="section-heading"><div><h3>Activité du jour</h3><p>Accès rapide aux opérations courantes</p></div><span className="muted-label">APERÇU DU TABLEAU DE BORD</span></div>
          <div className="stats-grid">
            <div className="stat-card"><div className="stat-icon orange"><Users size={19}/></div><div className="stat-label">Agents référencés</div><div className="stat-value">{metrics.agents ?? (metricsLoading ? "…" : "—")}</div><div className="stat-foot">{metrics.agents===null ? (metricsLoading ? "Chargement…" : "Personnel indisponible") : "Agents actifs référencés"}</div></div>
            <div className="stat-card"><div className="stat-icon green"><ClipboardList size={19}/></div><div className="stat-label">Piquets à produire</div><div className="stat-value">13 <small>jour</small><span className="stat-divider">/</span> 9 <small>nuit</small></div><div className="stat-foot">{metrics.validatedAssignments===null ? "22 postes par cycle complet" : metrics.validatedAssignments+" affectations validées en "+year}</div></div>
            <div className="stat-card"><div className="stat-icon blue"><BarChart3 size={19}/></div><div className="stat-label">Objectifs annuels</div><div className="stat-value">{metrics.targets ?? (metricsLoading ? "…" : "—")}</div><div className="stat-foot">{metrics.targets===null ? (metricsLoading ? "Chargement…" : "Objectifs indisponibles") : "Objectifs configurés · "+year}</div></div>
          </div>

          <div className="work-grid">
            <section className="panel sheet-panel">
              <div className="panel-heading"><div><div className="panel-icon"><FileSpreadsheet size={18}/></div><div><h3>Feuille de garde</h3><p>Importez les présents puis préparez les piquets.</p></div></div><button className="text-action" onClick={() => router.push("/sheet")}>Ouvrir <ArrowRight size={15}/></button></div>
              <div className="shift-tabs"><button className={shift === "jour" ? "selected" : ""} onClick={() => setShift("jour")}>☀ Jour <span>13 piquets</span></button><button className={shift === "nuit" ? "selected" : ""} onClick={() => setShift("nuit")}>☾ Nuit <span>9 piquets</span></button></div>
              <button type="button" className="upload-zone w-full" onClick={() => router.push("/sheet")}><span className="upload-icon"><FileUp size={21}/></span><strong>Importer la liste des agents présents</strong><small>Ouvrir le module de vérification et d’import</small><span className="upload-formats">CSV · EXPORT EXCEL</span></button>
              <div className="panel-footer"><span><ShieldCheck size={15}/> Vérification avant génération</span><button className="primary-button" onClick={() => router.push("/sheet")}>Importer la feuille <ArrowRight size={16}/></button></div>
            </section>

            <section className="panel positions-panel"><div className="panel-heading simple"><div><h3>Structure des piquets</h3><p>Configuration actuelle · {shift === "jour" ? "Jour" : "Nuit"}</p></div><span className="count-badge">{total} postes</span></div><div className="position-list">{positions.map(([vehicle, chef, driver, crew]) => <div className="vehicle-row" key={vehicle}><div className="vehicle-name"><span className="vehicle-symbol">{vehicle.startsWith("VSAV") ? "✚" : vehicle === "EPC" ? "▰" : vehicle === "FPT" ? "▥" : "◇"}</span><strong>{vehicle}</strong></div><div className="role-chips">{[chef, driver, crew].filter(x => x !== "—").map((role, i) => <span key={i}>{role}</span>)}</div></div>)}</div><div className="position-note"><CheckCircle2 size={15}/> Les postes seront ajustables par l’administrateur.</div></section>
          </div>

          <div className="bottom-note"><div className="note-icon"><Clock3 size={17}/></div><div><strong>Un outil au service de l’équité opérationnelle</strong><p>Chaque affectation validée alimentera l’historique pour améliorer les rotations et le suivi des objectifs.</p></div><span className="version">VERSION 0.1 · SOCLE INITIAL</span></div>
        </div>
      </section>
    </main>
  );
}
