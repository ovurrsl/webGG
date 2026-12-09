import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { buildSecurityHeaders } from "../../config/security-headers.mjs";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    headers: buildSecurityHeaders({ isDev: true }),
  },
  preview: {
    port: 4173,
    strictPort: true,
    headers: buildSecurityHeaders({ isDev: false }),
  },
  worker: {
    format: "es",
  },
});
