import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Aicha Shop — Turkey Product Order Portal",
  description:
    "Browse product photos from Turkey, enter the exact number of pieces needed, and save your order quantities.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans selection:bg-brand-200 selection:text-brand-900">
        {children}
      </body>
    </html>
  );
}
