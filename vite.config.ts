import tailwind from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: path.join(here, "ui"),
  plugins: [react(), tailwind()],
  resolve: { alias: { "@engine": path.join(here, "src"), "@video": path.join(here, "remotion"), "@": path.join(here, "ui") } },
  build: { outDir: path.join(here, "dist"), emptyOutDir: true, chunkSizeWarningLimit: 2000 },
  // While working on the interface: run "npm start" in one terminal and "npm run dev" in another.
  server: { proxy: { "/api": { target: "http://localhost:4310", headers: { origin: "http://localhost:4310" } }, "/media": "http://localhost:4310" } },
});
