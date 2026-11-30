import { useEffect, useRef, useState } from "react";

export type SitePage = "booklet" | "guides" | "duplex-guide";

function readPage(): SitePage {
  if (location.hash === "#/guides/duplex-booklet") return "duplex-guide";
  if (location.hash === "#/guides") return "guides";
  return "booklet";
}

// Hash links work on GitHub Pages without reloading an in-progress booklet.
export function useSitePage(): SitePage {
  const [page, setPage] = useState(readPage);
  const previous = useRef(page);
  useEffect(() => {
    const navigate = () => setPage(readPage());
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  useEffect(() => {
    document.title =
      page === "duplex-guide"
        ? "Your first duplex booklet — Printasaurus"
        : page === "guides"
          ? "Guides — Printasaurus"
          : "Printasaurus — Big ideas. Little booklets.";
    if (previous.current === page) return;
    previous.current = page;
    const frame = requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      const main = document.querySelector<HTMLElement>(
        page === "booklet" ? ".app-content main" : ".guides-page",
      );
      if (main) {
        main.tabIndex = -1;
        main.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [page]);
  return page;
}
