/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import path from "node:path";
import type { Connect, Plugin } from "vite";

/** Sert les fonctions de /api en local (développement et prévisualisation), comme sur Vercel. */
function localApi(): Plugin {
  const mount = async (middlewares: Connect.Server) => {
    const { nodeHandler } = await import("./server/vercel");
    const core = await import("./server/core");
    const docs = await import("./server/docs");
    const routes: Record<string, ReturnType<typeof nodeHandler>> = {
      "/api/unlock": nodeHandler(core.handleUnlock),
      "/api/session": nodeHandler(core.handleSession),
      "/api/sync": nodeHandler(core.handleSync),
      "/api/docsearch": nodeHandler(docs.handleDocSearch),
      "/api/docfetch": nodeHandler((r, e, q) => docs.handleDocFetch(r, e, q)),
      "/api/health": nodeHandler((_r, env, q) => core.handleHealth(env, q)),
    };
    middlewares.use((req, res, next) => {
      const route = routes[(req.url ?? "").split("?")[0]];
      if (route) void route(req, res);
      else next();
    });
  };
  return {
    name: "local-api",
    configureServer: (server) => mount(server.middlewares),
    configurePreviewServer: (server) => mount(server.middlewares),
  };
}

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  plugins: [
    localApi(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg", "icon-192.png", "icon-512.png", "apple-touch-icon.png"],
      manifest: {
        name: "MECHANICAL INSPECTOR",
        short_name: "Inspector",
        description: "Assistant personnel de préparation des inspections mécaniques",
        lang: "fr",
        theme_color: "#202329",
        background_color: "#202329",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2,mjs}"],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            // Moteur OCR (tesseract.js) : téléchargé une fois puis disponible hors connexion.
            urlPattern: ({ url }) => url.hostname === "cdn.jsdelivr.net" || url.hostname === "tessdata.projectnaptha.com",
            handler: "CacheFirst",
            options: { cacheName: "ocr-engine", expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
          {
            urlPattern: ({ url }) => url.hostname.endsWith("tile.openstreetmap.org"),
            handler: "StaleWhileRevalidate",
            options: { cacheName: "map-tiles", expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 } },
          },
        ],
      },
    }),
  ],
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
  },
});
