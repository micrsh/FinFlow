import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  build: {
    cssTarget: "chrome87",
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: [
        "icons/icon.svg",
        "icons/icon-192.png",
        "icons/icon-512.png",
      ],
      manifest: {
        name: "FinFlow — Quản lý Chi tiêu & Tiết kiệm",
        short_name: "FinFlow",
        description:
          "Quản lý chi tiêu siêu nhanh, đa ví & thẻ tín dụng, 6 chiếc hũ và tiết kiệm sinh lời theo ngày.",
        theme_color: "#059669",
        background_color: "#0f172a",
        display: "standalone",
        orientation: "portrait",
        lang: "vi",
        start_url: "/",
        scope: "/",
        icons: [
          {
            src: "icons/icon-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
          {
            src: "icons/icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any",
          },
        ],
      },
    }),
  ],
});
