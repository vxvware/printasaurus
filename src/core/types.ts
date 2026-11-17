export type Box = [number, number, number, number];
export type Crop = { left: number; top: number; right: number; bottom: number };
export const FULL_CROP: Crop = { left: 0, top: 0, right: 1, bottom: 1 };
export type PageInfo = {
  box: Box;
  rotation: number;
  userUnit: number;
  width: number;
  height: number;
};
export type Source = {
  id: string;
  name: string;
  bytes: Uint8Array;
  pages: PageInfo[];
  kind: "pdf" | "image";
  pixels?: [number, number];
};
export type PageEntry = {
  id: string;
  sourceId?: string;
  pageIndex: number;
  rotation: number;
  crop?: Crop;
  role?: "front" | "back";
  fit?: "fit" | "fill";
};
export type CropRules = {
  default?: Crop;
  odd?: Crop;
  even?: Crop;
  perPage: Record<number, Crop>;
};
export type PrinterProfile = {
  name: string;
  reverseBacks: boolean;
  frontRotation: 0 | 180;
  backRotation: 0 | 180;
  reinsertion: string;
};
export type Settings = {
  paper: "letter" | "a4";
  mode: "duplex" | "simplex" | "onesided";
  margin: number;
  gutter: number;
  sectionSheets: number;
  profile: PrinterProfile;
};
export type Project = {
  pages: PageEntry[];
  rules: Record<string, CropRules>;
  settings: Settings;
};
export type LogicalPage = {
  entry: PageEntry | null;
  number: number;
  reason?: string;
};
export type SheetSide = {
  section: number;
  sheet: number;
  side: "front" | "back";
  pages: LogicalPage[];
};
export type Layout = {
  sections: LogicalPage[][];
  sides: SheetSide[];
  blanks: number;
  sheets: number;
};
export const DEFAULT_SETTINGS: Settings = {
  paper: "letter",
  mode: "duplex",
  margin: 5,
  gutter: 5,
  sectionSheets: 0,
  profile: {
    name: "My printer",
    reverseBacks: false,
    frontRotation: 0,
    backRotation: 0,
    reinsertion:
      "Use the two-sheet calibration to record which face and edge to reinsert.",
  },
};
export const emptyProject = (): Project => ({
  pages: [],
  rules: {},
  settings: structuredClone(DEFAULT_SETTINGS),
});
export const id = () => crypto.randomUUID();
export function effectiveCrop(entry: PageEntry, project: Project): Crop {
  const rules = entry.sourceId ? project.rules[entry.sourceId] : undefined;
  return (
    entry.crop ??
    rules?.perPage[entry.pageIndex] ??
    (entry.pageIndex % 2 ? rules?.even : rules?.odd) ??
    rules?.default ??
    FULL_CROP
  );
}
export function sourceLabel(entry: PageEntry | null, sources: Source[]) {
  if (!entry) return "Padding blank";
  if (!entry.sourceId) return "Blank page";
  const source = sources.find((s) => s.id === entry.sourceId);
  return `${source?.name ?? "Document"} · ${entry.pageIndex + 1}`;
}
