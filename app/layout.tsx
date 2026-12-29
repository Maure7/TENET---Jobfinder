import type { Metadata } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import "./globals.css";
import { Nav } from "./_components/Nav";
import { Tooltips } from "./_components/Tooltips";

const heading = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-heading", display: "swap" });
const body = Figtree({ subsets: ["latin"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: "TENET",
  description: "Bot pessoal de busca e candidatura a vagas",
};

// Aplica o tema salvo antes da pintura, para não piscar.
const THEME_BOOT = `try{var t=JSON.parse(localStorage.getItem("tenet-theme")||"{}");var d=document.documentElement;d.dataset.mode=t.mode||(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");d.dataset.accent=t.accent||"purple";}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" data-mode="dark" data-accent="purple" className={`${heading.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="relative min-h-dvh">
        <div className="relative z-10 flex min-h-dvh">
          <Nav />
          <main className="min-w-0 flex-1 px-5 pt-6 pb-16 md:px-10 md:pt-9">
            <div className="mx-auto max-w-[1180px]">{children}</div>
          </main>
        </div>
        <Tooltips />
      </body>
    </html>
  );
}
