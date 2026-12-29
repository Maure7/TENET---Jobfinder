import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // App local: tudo dinâmico, lido do SQLite a cada requisição.
  serverExternalPackages: ["better-sqlite3", "playwright-core", "googleapis"],
  devIndicators: false,
  poweredByHeader: false,
  // O painel mostra dados pessoais: nenhum outro site pode colocá-lo dentro de uma página nem ler o que ele serve.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'self'; base-uri 'self'; form-action 'self'" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
      ],
    },
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
