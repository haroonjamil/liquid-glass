import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";
import type { Plugin } from "vite";
import { COMPONENT_IDS } from "./src/site";

const library = (path: string) =>
  fileURLToPath(new URL(`../../packages/liquid-glass/${path}`, import.meta.url));

const useDist = process.env.LG_DIST === "1";

/** GitHub Pages serves files, not routes: each page gets a copy of the app, so a direct link
    answers 200 with or without a trailing slash. 404.html catches the rest. */
function emitRoutePages(): Plugin {
  const engineChunks = new Set<string>();
  const routes = [
    "polarity",
    ...[...COMPONENT_IDS].map((id) => (id === "overview" ? "liquid-glass" : `liquid-glass/${id}`)),
  ];
  return {
    name: "route-pages",
    generateBundle(_, bundle) {
      // Fetch the glass modules alongside the app on direct links. Other routes
      // still pay nothing for the renderer until there's intent to visit a demo.
      for (const chunk of Object.values(bundle)) {
        if (
          chunk.type === "chunk" &&
          chunk.isDynamicEntry &&
          ["client", "capture", "engine"].includes(chunk.name)
        ) {
          engineChunks.add(chunk.fileName);
        }
      }
    },
    closeBundle() {
      const dist = fileURLToPath(new URL("./dist", import.meta.url));
      const index = resolve(dist, "index.html");
      if (!existsSync(index)) return;
      copyFileSync(index, resolve(dist, "404.html"));
      const html = readFileSync(index, "utf8");
      const hints = [...engineChunks]
        .map((file) => `<link rel="modulepreload" crossorigin href="/${file}">`)
        .join("\n    ");
      const libraryPage = html.replace("</head>", `  ${hints}\n  </head>`);
      for (const route of routes) {
        mkdirSync(resolve(dist, route), { recursive: true });
        const page = route.startsWith("liquid-glass") ? libraryPage : html;
        writeFileSync(resolve(dist, `${route}.html`), page);
        writeFileSync(resolve(dist, route, "index.html"), page);
      }
    },
  };
}

export default defineConfig({
  base: "/",
  plugins: [react(), emitRoutePages()],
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
