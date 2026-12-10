import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { PRODUCT_NAME } from "./src/config/product.ts";

export default defineConfig({
  // GitHub Pages serves the app from /<repo-name>/, not from the site root.
  // The deploy workflow sets BASE_PATH. Locally it stays "/".
  base: process.env.BASE_PATH ?? "/",
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // "prompt" rather than "autoUpdate": a new version must never reload the
      // page under a writer in mid-sentence. An update applies the next time
      // the app is opened after all its windows were closed.
      registerType: "prompt",
      injectRegister: "auto",
      manifest: {
        name: PRODUCT_NAME,
        short_name: PRODUCT_NAME,
        description: "A screenwriting app that works offline and keeps your script on your own computer.",
        start_url: ".",
        scope: ".",
        display: "standalone",
        background_color: "#fbfaf7",
        theme_color: "#2f4a7a",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Fonts are stored with the app so the script renders offline. Only
        // woff2: every supported browser reads it, and the older woff copies
        // would double the download for nothing.
        globPatterns: ["**/*.{js,css,html,woff2,png,svg,ttf}"],
      },
    }),
  ],
});