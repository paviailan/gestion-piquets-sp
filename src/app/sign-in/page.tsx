"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, ExternalLink, FlaskConical, ShieldCheck } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export default function SignInPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"choice" | "signin" | "signup">("choice");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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

  if (mode === "choice") {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#f4f5f7] px-4 py-10 text-slate-900">
        <section className="w-full max-w-3xl rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-10">
          <div className="mb-8">
            <div className="mb-4 inline-flex rounded-xl bg-orange-600 px-3 py-2 text-sm font-black tracking-widest text-white">PIQUETS SP</div>
            <h1 className="text-2xl font-bold sm:text-3xl">Choisissez votre espace</h1>
            <p className="mt-2 text-sm text-slate-500">Gestion des affectations et des feuilles de garde.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <button type="button" onClick={() => setMode("signin")} className="group flex flex-col items-start rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-[#29483b] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#29483b]">
              <span className="mb-4 flex size-12 items-center justify-center rounded-xl bg-[#e6f4eb] text-[#244a3a]"><ShieldCheck size={24} aria-hidden="true" /></span>
              <h2 className="text-lg font-bold">Espace opérationnel</h2>
              <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">Accédez aux agents, feuilles de garde et données de votre service.</p>
              <span className="mt-5 flex w-full items-center justify-between rounded-xl bg-[#29483b] px-4 py-3 text-sm font-bold text-white">Se connecter <ArrowRight size={17} aria-hidden="true" /></span>
            </button>
            <a href="https://gestion-piquets-sp-git-demo-mode-test-paviailan96-6242.vercel.app" target="_blank" rel="noopener noreferrer" className="group flex flex-col items-start rounded-2xl border border-orange-200 bg-orange-50 p-5 text-left no-underline transition hover:border-orange-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600">
              <span className="mb-4 flex size-12 items-center justify-center rounded-xl bg-orange-100 text-orange-700"><FlaskConical size={24} aria-hidden="true" /></span>
              <h2 className="text-lg font-bold text-slate-900">Mode démonstration</h2>
              <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">Testez les piquets avec 30 agents fictifs, sans modifier les données réelles.</p>
              <span className="mt-5 flex w-full items-center justify-between rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white">Ouvrir la démo <ExternalLink size={17} aria-hidden="true" /></span>
            </a>
          </div>
          <p className="mt-6 text-center text-xs text-slate-500">Les deux espaces utilisent des données et des comptes séparés.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#f4f5f7] px-4 py-10 text-slate-900">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl">
        <button type="button" onClick={() => { setMode("choice"); setError(""); setPassword(""); }} className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-orange-700"><ArrowLeft size={16} aria-hidden="true" /> Choisir un autre espace</button>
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
