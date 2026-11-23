import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Aicha Shop — Commande de produits",
  description:
    "Parcourez les photos des produits, indiquez le nombre de pièces souhaité et envoyez votre commande.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body className="min-h-screen font-sans selection:bg-brand-200 selection:text-brand-900">
        {children}
      </body>
    </html>
  );
}
