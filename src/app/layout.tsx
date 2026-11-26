import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
import "./globals.css";

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Graveyard — Resurrect abandoned npm packages",
  description:
    "Graveyard diagnoses why an npm package died, proposes a justified plan, performs safe repairs in a sandbox, and hands back a fork with a forensic changelog.",
  keywords: ["npm", "package", "resurrection", "dependencies", "dead", "abandoned"],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${geistMono.variable} h-full`}>
      <body className="min-h-full bg-zinc-950 text-zinc-100 antialiased">
        {children}
      </body>
    </html>
  );
}
