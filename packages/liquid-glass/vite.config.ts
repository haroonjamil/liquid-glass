import { readFile } from "node:fs/promises";
import { defineConfig, type Plugin } from "vite-plus";

// A space between two operator characters stays: removing it could form another token (`- -`).
const OPERATOR = /[-+*/%<>=!&|^]/;
const PUNCTUATION = /[-+*/%<>=!&|^,;:?.(){}[\]]/;

/** One run of GLSL code on one line, with a space only where two tokens need one. */
function squeeze(code: string): string {
  return code
    .replace(/\s+/g, " ")
    .replace(/ (?=(.))/g, (space, after: string, at: number, all: string) => {
      const before = all[at - 1] ?? "";
      if (OPERATOR.test(before) && OPERATOR.test(after)) return space;
      return PUNCTUATION.test(before) || PUNCTUATION.test(after) ? "" : space;
    });
}

/**
 * GLSL without comments, indentation or line breaks, for the published build. Preprocessor
 * lines keep a line of their own.
 */
function minifyGlslSource(source: string): string {
  const lines = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "").split(/\r?\n/);
  let out = "";
  let code: string[] = [];
  const flush = () => {
    const squeezed = squeeze(code.join(" ").trim());
    if (squeezed) out += `${squeezed}\n`;
    code = [];
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("#")) {
      code.push(trimmed);
      continue;
    }
    flush();
    out += `${trimmed}\n`;
  }
  flush();
  return out;
}

/** `*.glsl?raw` imports as minified strings. Dev keeps the source, so compile errors name its lines. */
function minifyGlsl(): Plugin {
  return {
    name: "liquid-glass:minify-glsl",
    apply: "build",
    enforce: "pre",
    async load(id) {
      const [file, query] = id.split("?");
      if (query !== "raw" || !file?.endsWith(".glsl")) return null;
      this.addWatchFile(file);
      return `export default ${JSON.stringify(minifyGlslSource(await readFile(file, "utf8")))};`;
    },
  };
}

export default defineConfig({
  // `*.glsl?raw` imports become strings; the worker is inlined with `?worker&inline`
  // so apps need no bundler setup to load it.
  plugins: [minifyGlsl()],
  worker: { format: "es", plugins: () => [minifyGlsl()] },
  build: {
    target: "es2023",
    lib: {
      entry: {
        index: "src/index.ts",
        react: "src/react/index.ts",
      },
      formats: ["es"],
    },
    rolldownOptions: {
      external: (id) => /^(react|react-dom)(\/|$)/.test(id),
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name]-[hash].js",
        // Name the shared chunks for what they hold instead of after one of their modules.
        // Keep the CSS, small control springs and value helpers available to React without
        // pulling in the capture and rendering engine before the first scene mounts.
        codeSplitting: {
          groups: [
            {
              name: "styles",
              test: /\/src\/(scene\/(styles|ios\/(forecast|glide|panel))|motion\/(range|menu|constants|lift)|core\/(spring|geometry|rubber-band))\.ts$/,
              priority: 2,
            },
            {
              name: "scene",
              test: /\/src\/(core|scene|motion)\/|\/src\/react\/engine\.ts$/,
              priority: 1,
            },
          ],
        },
        banner: (chunk) => (chunk.name === "react" ? '"use client";' : ""),
      },
    },
  },
});
