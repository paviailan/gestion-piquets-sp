import type { Metadata } from "next";
import "./globals.css";
import WorkspaceNavigation from "@/components/workspace-navigation";
import DemoModeBanner from "@/components/demo-mode-banner";

export const metadata: Metadata = {
  title: "Piquets SP — Gestion des affectations",
  description: "Outil de répartition et de suivi des piquets opérationnels.",
  applicationName: "Piquets SP"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body><DemoModeBanner /><WorkspaceNavigation>{children}</WorkspaceNavigation></body>
    </html>
  );
}
