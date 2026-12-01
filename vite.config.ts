import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cpSync, mkdirSync } from "node:fs";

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
export default defineConfig({
  plugins: [react(), copyPdfAssets()],
  optimizeDeps: { include: ["@cantoo/pdf-lib"] },
  worker: { format: "es" },
});
