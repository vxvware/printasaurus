import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

// Keep PDF.js fonts, CMaps and WASM local, including in production.
function copyPdfAssets() {
  return {
    name: "local-pdf-assets",
    buildStart() {
      mkdirSync("public/pdfjs", { recursive: true });
      for (const dir of ["cmaps", "standard_fonts", "wasm"])
        cpSync(`node_modules/pdfjs-dist/${dir}`, `public/pdfjs/${dir}`, {
          recursive: true,
        });
    },
  };
}

// Style previews: /1/ … /10/ serve the unchanged app with one extra stylesheet
// from public/themes/. The root page never loads any of this.
const THEMES = [
  "Blueprint",
  "Broadsheet",
  "Swiss",
  "Terminal",
  "Riso zine",
  "Midnight library",
  "Bubblegum",
  "Desktop 95",
  "Field notes",
  "Clean studio",
];
function themePreviews() {
  return {
    name: "theme-previews",
    apply: "build" as const,
    closeBundle() {
      const html = readFileSync("dist/index.html", "utf8");
      THEMES.forEach((name, index) => {
        const n = index + 1;
        const previous = n === 1 ? THEMES.length : n - 1;
        const next = n === THEMES.length ? 1 : n + 1;
        const head = `    <meta name="robots" content="noindex" />
    <link rel="stylesheet" href="/themes/base.css" />
    <link rel="stylesheet" href="/themes/${n}.css" />
  </head>`;
        const switcher = `    <nav class="theme-switcher" aria-label="Style previews">
      <a href="/${previous}/" aria-label="Previous style">&#8249;</a>
      <span><b>${n}</b> / ${THEMES.length} &middot; ${name}</span>
      <a href="/${next}/" aria-label="Next style">&#8250;</a>
      <a href="/">Original</a>
    </nav>
    <script>
      // Keep the current page (booklet or guide) when switching styles.
      document.querySelector(".theme-switcher").addEventListener("click", (e) => {
        const a = e.target.closest("a");
        if (a) a.hash = location.hash;
      });
    </script>
  </body>`;
        mkdirSync(`dist/${n}`, { recursive: true });
        writeFileSync(
          `dist/${n}/index.html`,
          html
            .replace(/<meta name="theme-color"[^>]*>\s*/, "")
            .replace("</head>", head.trimStart())
            .replace("</body>", switcher.trimStart()),
        );
      });
    },
  };
}
export default defineConfig({
  plugins: [react(), copyPdfAssets(), themePreviews()],
  optimizeDeps: { include: ["@cantoo/pdf-lib"] },
  worker: { format: "es" },
});
