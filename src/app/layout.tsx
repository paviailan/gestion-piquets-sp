import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Piquets SP — Gestion des affectations",
  description: "Outil de répartition et de suivi des piquets opérationnels.",
  applicationName: "Piquets SP"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
