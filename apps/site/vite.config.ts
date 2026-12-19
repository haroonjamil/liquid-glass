import { copyFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

const library = (path: string) =>
  fileURLToPath(new URL(`../../packages/liquid-glass/${path}`, import.meta.url));

const useDist = process.env.LG_DIST === "1";

function copySpaFallback() {
  return {
    name: "spa-404-fallback",
    closeBundle() {
      const dist = resolve(fileURLToPath(new URL("./dist", import.meta.url)));
      const index = resolve(dist, "index.html");
      if (existsSync(index)) copyFileSync(index, resolve(dist, "404.html"));
    },
  };
}

export default defineConfig({
  base: "/",
  plugins: [react(), copySpaFallback()],
  worker: { format: "es" },
  server: { host: true, port: 5174 },
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: useDist
      ? []
      : [
          { find: /^@moerat\/liquid-glass\/react$/, replacement: library("src/react/index.ts") },
          { find: /^@moerat\/liquid-glass$/, replacement: library("src/index.ts") },
        ],
  },
  build: { target: "es2023", outDir: "dist", emptyOutDir: true },
});
