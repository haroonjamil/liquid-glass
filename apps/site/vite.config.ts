import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";
import type { Plugin } from "vite";
import { COMPONENT_IDS, EXAMPLE_IDS } from "./src/site";

const library = (path: string) =>
  fileURLToPath(new URL(`../../packages/liquid-glass/${path}`, import.meta.url));

const useDist = process.env.LG_DIST === "1";

const ORIGIN = "https://moerat.dev";

/** What a link to the library unfurls into on Discord, X, Slack and the like. */
const LIBRARY_CARD = {
  title: "Liquid Glass",
  description:
    "Liquid Glass components for React and the web. Glass bends, frosts and catches light from the page behind it, and stretches and springs when you press or drag it.",
  image: `${ORIGIN}/og/liquid-glass.jpg`,
  imageAlt: "A glass panel with a switch, a slider and a segmented control over sand dunes",
  imageWidth: 1044,
  imageHeight: 547,
};

function withCard(html: string, route: string): string {
  const card = LIBRARY_CARD;
  const tags = [
    ["property", "og:type", "website"],
    ["property", "og:site_name", "moerat"],
    ["property", "og:title", card.title],
    ["property", "og:description", card.description],
    ["property", "og:url", `${ORIGIN}/${route}`],
    ["property", "og:image", card.image],
    ["property", "og:image:width", String(card.imageWidth)],
    ["property", "og:image:height", String(card.imageHeight)],
    ["property", "og:image:alt", card.imageAlt],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", card.title],
    ["name", "twitter:description", card.description],
    ["name", "twitter:image", card.image],
    ["name", "twitter:image:alt", card.imageAlt],
  ]
    .map(([key, name, value]) => `<meta ${key}="${name}" content="${value}" />`)
    .join("\n    ");
  return html
    .replace(
      /<meta name="description" content="[^"]*" \/>/,
      `<meta name="description" content="${card.description}" />\n    ${tags}`,
    )
    .replace(/<title>[^<]*<\/title>/, `<title>${card.title} · moerat</title>`);
}

/** GitHub Pages serves files, not routes: each page gets a copy of the app, so a direct link
    answers 200 with or without a trailing slash. 404.html catches the rest. */
function emitRoutePages(): Plugin {
  const engineChunks = new Set<string>();
  const routes = [
    "polarity",
    ...[...COMPONENT_IDS].map((id) => (id === "overview" ? "liquid-glass" : `liquid-glass/${id}`)),
    "liquid-glass/examples",
    ...[...EXAMPLE_IDS].map((id) => `liquid-glass/examples/${id}`),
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
        const page = route.startsWith("liquid-glass") ? withCard(libraryPage, route) : html;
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
