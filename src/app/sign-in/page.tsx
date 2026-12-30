"use client";

import { FormEvent, useState } from "react";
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
