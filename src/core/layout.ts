import type {
  Layout,
  LogicalPage,
  PageEntry,
  Settings,
  SheetSide,
} from "./types";

export function layoutBooklet(
  entries: PageEntry[],
  settings: Settings,
): Layout {
  if (!entries.length) return { sections: [], sides: [], blanks: 0, sheets: 0 };
  if (settings.mode === "onesided") {
    const pages = entries.map((entry, i) => ({ entry, number: i + 1 }));
    return {
      sections: [pages],
      sides: pages.map((page, i) => ({
        section: 1,
        sheet: i + 1,
        side: "front",
        pages: [page],
      })),
      blanks: 0,
      sheets: pages.length,
    };
  }
  if (!Number.isInteger(settings.sectionSheets) || settings.sectionSheets < 0)
    throw new Error("Sheets per section must be a whole number.");
  const capacity = settings.sectionSheets
    ? settings.sectionSheets * 4
    : Math.ceil(entries.length / 4) * 4;
  const sections: LogicalPage[][] = [],
    sides: SheetSide[] = [];
  let blanks = 0,
    number = 1,
    sheet = 1;
  for (let offset = 0; offset < entries.length; offset += capacity) {
    const group: (PageEntry | null)[] = entries.slice(
      offset,
      offset + capacity,
    );
    const padding = (4 - (group.length % 4)) % 4;
    const position =
      group.at(-1)?.role === "back" ? group.length - 1 : group.length;
    group.splice(position, 0, ...Array(padding).fill(null));
    blanks += padding;
    const pages = group.map((entry) => ({
      entry,
      number: number++,
      ...(!entry
        ? { reason: "Added so this section folds in groups of four pages." }
        : {}),
    }));
    sections.push(pages);
    for (let i = 0; i < pages.length / 4; i++) {
      const n = pages.length;
      sides.push({
        section: sections.length,
        sheet,
        side: "front",
        pages: [pages[n - 1 - i * 2], pages[i * 2]],
      });
      sides.push({
        section: sections.length,
        sheet,
        side: "back",
        pages: [pages[i * 2 + 1], pages[n - 2 - i * 2]],
      });
      sheet++;
    }
  }
  return { sections, sides, blanks, sheets: sheet - 1 };
}
export function exportSides(
  layout: Layout,
  settings: Settings,
  pass: "all" | "front" | "back" = "all",
  section = 0,
) {
  const sides = layout.sides.filter(
    (s) =>
      (!section || s.section === section) &&
      (pass === "all" || s.side === pass),
  );
  return pass === "back" && settings.profile.reverseBacks
    ? [...sides].reverse()
    : sides;
}
