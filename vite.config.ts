import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

/**
 * Bibliotheken in eigene, stabile Pakete: nach einem neuen Deploy lädt das Handy
 * nur den geänderten App-Code neu, React und Supabase kommen aus dem Cache.
 * Nur Pakete ohne gemeinsame Kleinst-Abhängigkeiten zuordnen: Rollup zieht die
 * Abhängigkeiten mit in das Paket, und das Start-Paket würde es sonst sofort laden.
 */
function vendorChunk(id: string): string | undefined {
  // Gemeinsame Helfer (auch von Radix im Start-Paket genutzt) zu React, sonst lädt Supabase sofort mit.
  if (id.includes("commonjsHelpers") || id.includes("/node_modules/tslib/")) return "vendor-react";
  if (!id.includes("/node_modules/")) return undefined;
  if (/\/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@remix-run\/router)\//.test(id)) return "vendor-react";
  if (/\/node_modules\/@supabase\//.test(id)) return "vendor-supabase";
  return undefined;
}

export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: vendorChunk,
      },
    },
  },
}));
