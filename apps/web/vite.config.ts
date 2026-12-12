import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { buildSecurityHeaders } from "../../config/security-headers.mjs";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "script-defer",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "webGG — Saf WebHID Donanım Merkezi",
        short_name: "webGG",
        description: "Sıfır arka plan servisi ile SteelSeries WebHID kontrol paneli.",
        theme_color: "#0b0e14",
        background_color: "#0b0e14",
        display: "standalone",
        start_url: "/",
        icons: [
          {
            src: "/icon.svg",
            sizes: "any",
            type: "image/svg+xml",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,webp,png,jpg,woff2,webmanifest}"],
        globIgnores: ["**/onnx/**", "**/models/**"],
        runtimeCaching: [
          {
            urlPattern: /\/(onnx|models)\//,
            handler: "CacheFirst",
            options: {
              cacheName: "webgg-onnx-models",
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
        ],
      },
    }),
  ],
  server: {
    host: true,
    port: 5174,
    strictPort: true,
    headers: buildSecurityHeaders({ isDev: true }),
  },
  preview: {
    port: 4174,
    strictPort: true,
    headers: buildSecurityHeaders({ isDev: false }),
  },
  worker: {
    format: "es",
  },
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes("node_modules/react/") ||
            id.includes("node_modules/react-dom/") ||
            id.includes("node_modules/react-aria-components/")
          ) {
            return "react-vendor";
          }
          if (id.includes("node_modules/lucide-react/")) {
            return "icons-vendor";
          }
          if (id.includes("/packages/ui/src/hardware/")) {
            return "ui-hardware";
          }
          return undefined;
        },
      },
    },
  },
});
