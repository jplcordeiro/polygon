/// <reference types="vitest/config" />
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => ({
  server: {
    port: 3000,
    strictPort: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    mode === "lan" && basicSsl(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        globIgnores: [
          "**/react-pdf*.js",
          "**/Escala*Pdf*.js",
          "**/fontes*.js",
          "**/Rodape*.js",
          "**/Cabecalho*.js",
          "**/pdf-*.js",
          "**/pdf.worker*",
          "**/imagem*.js",
        ],
      },
      manifest: {
        name: "polygon",
        short_name: "polygon",
        description: "Territórios de campo da congregação",
        theme_color: "#33507d",
        display: "standalone",
        start_url: "/",
      },
    }),
  ],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/setupTests.ts"],
  },
}));
