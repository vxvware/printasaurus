import { effectiveCrop, FULL_CROP, type Crop, type Project } from "./types";
import { validateCrop } from "./geometry";

export type CropScope = "source" | "page" | "odd" | "even" | "range";
export function applyCrop(
  project: Project,
  entryId: string,
  crop: Crop,
  scope: CropScope,
  range: [number, number] = [1, Infinity],
): Project {
  validateCrop(crop);
  const next = structuredClone(project),
    entry = next.pages.find((p) => p.id === entryId);
  if (!entry?.sourceId) return next;
  if (scope === "page") {
    entry.crop = crop;
    return next;
  }
  const rules = next.rules[entry.sourceId] ?? { perPage: {} };
  if (scope === "source") rules.default = crop;
  else if (scope === "odd" || scope === "even") {
    rules[scope] = crop;
    for (const key of Object.keys(rules.perPage))
      if ((Number(key) % 2 === 0) === (scope === "odd"))
        delete rules.perPage[Number(key)];
  } else
    for (const page of next.pages.filter(
      (p) => p.sourceId === entry.sourceId,
    )) {
      const n = page.pageIndex + 1;
      if (n >= range[0] && n <= range[1]) rules.perPage[page.pageIndex] = crop;
    }
  next.rules[entry.sourceId] = rules;
  return next;
}
export function swapParity(project: Project, sourceId: string): Project {
  const next = structuredClone(project),
    rule = next.rules[sourceId];
  if (!rule) return next;
  // Swap mirrored rules without changing source parity, ranges, or individual exceptions.
  [rule.odd, rule.even] = [rule.even, rule.odd];
  return next;
}
export function clearSourceCrops(project: Project, sourceId: string) {
  const next = structuredClone(project);
  delete next.rules[sourceId];
  next.pages = next.pages.map((p) =>
    p.sourceId === sourceId ? { ...p, crop: undefined } : p,
  );
  return next;
}
export function cropIsFull(project: Project, id: string) {
  const page = project.pages.find((p) => p.id === id);
  return (
    page &&
    JSON.stringify(effectiveCrop(page, project)) === JSON.stringify(FULL_CROP)
  );
}
