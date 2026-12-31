"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export default function SignInPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const demoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
  const [demoError, setDemoError] = useState("");
  const loadingRef = useRef(false);

  const startDemo = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setDemoError("");
    try {
      const response = await fetch("/api/demo-session", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Session de démonstration indisponible.");
      // Preserve direct links (statistics, objectives, duty sheets) without
      // accepting external callback destinations.
      const callback = new URLSearchParams(window.location.search).get("callbackURL") || "/";
      const destination = new URL(callback, window.location.origin);
      const allowed = destination.origin === window.location.origin &&
        (destination.pathname === "/" || /^\/(?:personnel|settings|objectives|sheet|history|statistics)(?:\/|$)/.test(destination.pathname));
      window.location.replace(allowed ? destination.pathname + destination.search : "/");
    } catch {
      setDemoError("Le mode démonstration ne répond pas. Réessayez dans quelques instants.");
      loadingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!demoMode) return;
    void startDemo();
  }, [demoMode, startDemo]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = mode === "signin"
        ? await authClient.signIn.email({ email, password, callbackURL: "/" })
        : await authClient.signUp.email({ name, email, password, callbackURL: "/" });
      if (result.error) {
        setError(result.error.message || "Connexion impossible. Vérifiez vos informations.");
      } else {
        router.replace("/");
        router.refresh();
      }
    } catch {
      setError("Une erreur est survenue. Réessayez dans quelques instants.");
    } finally {
      setBusy(false);
    }
  }

  if (demoMode) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#f4f5f7] px-4 py-10 text-slate-900">
        <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl">
          <div className="mb-4 inline-flex rounded-xl bg-orange-600 px-3 py-2 text-sm font-black tracking-widest text-white">PIQUETS SP</div>
          <h1 className="text-2xl font-bold">Mode démonstration</h1>
          {demoError ? <>
            <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{demoError}</p>
            <button type="button" onClick={() => void startDemo()} className="mt-4 w-full rounded-xl bg-orange-600 px-4 py-3 font-bold text-white">Réessayer</button>
          </> : <>
            <span aria-hidden="true" className="mx-auto mt-6 block h-8 w-8 animate-spin rounded-full border-4 border-orange-100 border-t-orange-600" />
            <p role="status" className="mt-4 text-sm text-slate-600">Ouverture de votre session de test…</p>
          </>}
          <p className="mt-5 text-xs text-slate-500">Aucune inscription ni mot de passe à saisir. Les données de test sont fictives et partagées.</p>
          <a href="https://gestion-piquets-sp.vercel.app" className="mt-6 inline-block text-sm font-semibold text-slate-600 hover:text-orange-700">Retour à l’espace opérationnel</a>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#f4f5f7] px-4 py-10 text-slate-900">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl">
        <div className="mb-8">
          <div className="mb-3 inline-flex rounded-xl bg-orange-600 px-3 py-2 text-sm font-black tracking-widest text-white">PIQUETS SP</div>
          <h1 className="text-2xl font-bold">{mode === "signin" ? "Connexion" : "Créer le premier compte"}</h1>
          <p className="mt-2 text-sm text-slate-500">Accès à l’espace de gestion opérationnelle.</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          {mode === "signup" && <label className="block text-sm font-semibold">Nom complet<input required value={name} onChange={e => setName(e.target.value)} autoComplete="name" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal outline-none focus:border-orange-600" /></label>}
          <label className="block text-sm font-semibold">Adresse e-mail<input required type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal outline-none focus:border-orange-600" /></label>
          <label className="block text-sm font-semibold">Mot de passe<input required type="password" minLength={12} value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-3 font-normal outline-none focus:border-orange-600" /><span className="mt-1 block text-xs font-normal text-slate-500">12 caractères minimum.</span></label>
          {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-orange-600 px-4 py-3 font-bold text-white transition hover:bg-orange-700 disabled:opacity-60">{busy ? "Patientez…" : mode === "signin" ? "Se connecter" : "Créer le compte"}</button>
        </form>
        <button type="button" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(""); }} className="mt-5 w-full text-sm font-semibold text-slate-600 hover:text-orange-700">{mode === "signin" ? "Première utilisation ? Créer le compte administrateur" : "Déjà un compte ? Se connecter"}</button>
        <p className="mt-6 text-center text-xs text-slate-400">Accès réservé aux personnes autorisées.</p>
      </section>
    </main>
  );
}
