"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, CalendarDays, ClipboardList, Flame, LayoutDashboard, Settings2, Target, Users } from "lucide-react";
import type { ReactNode } from "react";

const links = [
  { href: "/", label: "Accueil", icon: LayoutDashboard },
  { href: "/sheet", label: "Feuille de garde", icon: ClipboardList },
  { href: "/personnel", label: "Personnel", icon: Users },
  { href: "/objectives", label: "Objectifs", icon: Target },
  { href: "/statistics", label: "Statistiques", icon: BarChart3 },
  { href: "/history", label: "Historique", icon: CalendarDays },
  { href: "/settings", label: "Paramètres", icon: Settings2 },
];

export default function WorkspaceNavigation({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const active = links.find(link => link.href !== "/" && (pathname === link.href || pathname?.startsWith(link.href + "/")));
  if (!active) return <>{children}</>;
  return <div className="workspace-page">
    <header className="workspace-nav print:hidden">
      <Link href="/" className="workspace-brand"><span className="brand-mark"><Flame size={20}/></span> PIQUETS SP</Link>
      <nav aria-label="Navigation principale">
        {links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={active.href === href ? "page" : undefined}><Icon size={16}/> {label}</Link>)}
      </nav>
    </header>
    {children}
  </div>;
}
