// @ts-check
import { defineConfig } from "astro/config";
import tailwind from "@astrojs/tailwind";

import react from "@astrojs/react";
import { VitePWA } from "vite-plugin-pwa";

import netlify from "@astrojs/netlify";
import node from "@astrojs/node";

const isNodeDeployment = process.env.ASTRO_ADAPTER === "node";
const publicSupabaseUrl =
  process.env.PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const publicSupabaseAnonKey =
  process.env.PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

export default defineConfig({
  output: "server",

  integrations: [react(), tailwind()],
  adapter: isNodeDeployment ? node({ mode: "standalone" }) : netlify(),

  vite: {
    define: {
      ...(publicSupabaseUrl && {
        "import.meta.env.PUBLIC_SUPABASE_URL": JSON.stringify(publicSupabaseUrl),
      }),
      ...(publicSupabaseAnonKey && {
        "import.meta.env.PUBLIC_SUPABASE_ANON_KEY": JSON.stringify(
          publicSupabaseAnonKey,
        ),
      }),
    },
    plugins: [
      VitePWA({
        registerType: "autoUpdate",
        injectRegister: "auto",
        includeAssets: ["favicon.svg"],
        manifest: {
          name: "Galero App",
          short_name: "Galero",
          description:
            "Aplicatie pentru organizarea echipelor, confirmarii si statisticilor Galero.",
          start_url: "/",
          scope: "/",
          display: "standalone",
          theme_color: "#0f172a",
          background_color: "#0b1724",
          orientation: "portrait",
          icons: [
            {
              src: "/icons/icon-192.svg",
              sizes: "192x192",
              type: "image/svg+xml",
              purpose: "any",
            },
            {
              src: "/icons/icon-512.svg",
              sizes: "512x512",
              type: "image/svg+xml",
              purpose: "any",
            },
          ],
        },
        workbox: {
          globPatterns: ["**/*.{js,css,html,ico,png,svg,webmanifest}"],
        },
      }),
    ],
  },
});
