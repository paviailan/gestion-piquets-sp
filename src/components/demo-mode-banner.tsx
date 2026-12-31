export default function DemoModeBanner() {
  if (process.env.NEXT_PUBLIC_DEMO_MODE !== "true") return null;

  return (
    <div
      role="status"
      className="sticky top-0 z-[100] flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-b border-amber-300 bg-amber-100 px-4 py-2 text-center text-xs font-bold tracking-wide text-amber-950 sm:text-sm"
    >
      <span aria-hidden="true">🧪</span>
      ENVIRONNEMENT DE TEST — PERSONNELS ET DONNÉES FICTIFS
      <span className="font-medium">Modifications partagées entre visiteurs. Ne pas utiliser pour une garde réelle.</span>
    </div>
  );
}
