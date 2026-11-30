import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Upload,
  Plus,
  X,
  Check,
  FileText,
  ImagePlus,
  Crop as CropIcon,
  BookOpen,
  Printer,
  Download,
  RotateCw,
  Undo2,
  Redo2,
  Trash2,
  Copy,
  Leaf,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Settings2,
  Scissors,
  RefreshCw,
  CircleHelp,
  GripVertical,
  Sparkles,
} from "lucide-react";
import { BookBuddy } from "./components/BookBuddy";
import { Guides } from "./components/Guides";
import { SiteFooter } from "./components/SiteFooter";
import { useSitePage } from "./site-navigation";
import { CropEditor } from "./components/CropEditor";
import { PdfCanvas } from "./components/PdfCanvas";
import {
  applyCrop,
  clearSourceCrops,
  swapParity,
  type CropScope,
} from "./core/edits";
import { layoutBooklet } from "./core/layout";
import { cropBox, mm, pageSlot, placement } from "./core/geometry";
import { parseRange } from "./core/ranges";
import {
  DEFAULT_SETTINGS,
  emptyProject,
  effectiveCrop,
  FULL_CROP,
  id,
  sourceLabel,
  type Crop,
  type PageEntry,
  type PrinterProfile,
  type Project,
  type Source,
} from "./core/types";
import {
  cancelAndRestore,
  generate,
  loadFile,
  loadSample,
} from "./worker-client";
import { scanResolution } from "./raster-quality";

type Output = {
  id: string;
  bytes: Uint8Array;
  name: string;
  label: string;
  pages: number;
};
type History = { past: Project[]; present: Project; future: Project[] };
const STEPS = ["Import", "Crop margins", "Arrange pages", "Print & export"];
function readProfiles(): PrinterProfile[] {
  try {
    const value = JSON.parse(
      localStorage.getItem("printasaurus.profiles") || "[]",
    );
    return Array.isArray(value)
      ? value.filter(
          (p) =>
            typeof p.name === "string" &&
            typeof p.reverseBacks === "boolean" &&
            [0, 180].includes(p.frontRotation) &&
            [0, 180].includes(p.backRotation) &&
            typeof p.reinsertion === "string",
        )
      : [];
  } catch {
    return [];
  }
}
function initialProject() {
  const project = emptyProject();
  try {
    const prefs = JSON.parse(
      localStorage.getItem("printasaurus.preferences") || "{}",
    );
    if (["letter", "a4"].includes(prefs.paper))
      project.settings.paper = prefs.paper;
    if (Array.isArray(readProfiles()) && readProfiles()[0])
      project.settings.profile = {
        ...DEFAULT_SETTINGS.profile,
        ...readProfiles()[0],
      };
  } catch {
    /* Storage may be unavailable in private browsing. */
  }
  return project;
}
function Dino({ small = false }: { small?: boolean }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={small ? "dino small" : "dino"}
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M7 39c8 1 13-4 17-10l7-11c2-4 5-6 10-6h10c4 0 7 3 7 7v10H45v6h9v5H41l-5 7v10h-7v-9h-7v9h-7V45C9 45 5 42 3 37z"
      />
      <circle cx="47" cy="20" r="2" fill="#f8f6ec" />
      <path
        d="M28 21l-5-2 2 8M22 29l-5-1 2 7M16 36l-5-2 1 6"
        fill="currentColor"
      />
    </svg>
  );
}
function download(output: Output) {
  const url = URL.createObjectURL(
    new Blob([output.bytes.slice().buffer as ArrayBuffer], {
      type: "application/pdf",
    }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = output.name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export default function App() {
  const sitePage = useSitePage();
  const [history, setHistory] = useState<History>(() => ({
    past: [],
    present: initialProject(),
    future: [],
  }));
  const project = history.present;
  const [sources, setSources] = useState<Source[]>([]),
    [selected, setSelected] = useState("");
  const [step, setStep] = useState(1),
    [draft, setDraft] = useState<Crop>(FULL_CROP),
    [scope, setScope] = useState<CropScope>("source");
  const [cropRange, setCropRange] = useState(""),
    [range, setRange] = useState(""),
    [units, setUnits] = useState<"mm" | "in">("mm");
  const [zoom, setZoom] = useState(1),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(""),
    [progress, setProgress] = useState(0),
    [outputs, setOutputs] = useState<Output[]>([]);
  const [outputIndex, setOutputIndex] = useState(0),
    [outputPage, setOutputPage] = useState(0),
    [preview, setPreview] = useState<"reading" | "sheets">("reading");
  const [section, setSection] = useState(0),
    [pending, setPending] = useState<Source[]>([]),
    [insertRange, setInsertRange] = useState("");
  const [position, setPosition] = useState<
      "after" | "start" | "end" | "front" | "back"
    >("after"),
    [insideBlank, setInsideBlank] = useState(false);
  const [profiles, setProfiles] = useState<PrinterProfile[]>(readProfiles),
    [resetOpen, setResetOpen] = useState(false),
    [dragOver, setDragOver] = useState(false);
  const [scanPixelsPerUnit, setScanPixelsPerUnit] = useState<number | null>(
    null,
  );
  const inputRef = useRef<HTMLInputElement>(null),
    operation = useRef(0),
    dragging = useRef("");
  const active =
    project.pages.find((p) => p.id === selected) ?? project.pages[0];
  const source = sources.find((s) => s.id === active?.sourceId),
    info = source?.pages[active?.pageIndex];
  const currentCrop = active ? effectiveCrop(active, project) : FULL_CROP;
  const layout = useMemo(
    () => layoutBooklet(project.pages, project.settings),
    [project.pages, project.settings],
  );
  const sourceCount = project.pages.filter(
    (p) => p.sourceId === source?.id,
  ).length;
  const currentOutput = outputs[outputIndex];
  const mixed = source
    ? new Set(
        source.pages.map(
          (p) => `${Math.round(p.width)}x${Math.round(p.height)}`,
        ),
      ).size > 1
    : false;
  useEffect(() => {
    setDraft({ ...currentCrop });
  }, [
    active?.id,
    currentCrop.left,
    currentCrop.top,
    currentCrop.right,
    currentCrop.bottom,
  ]);
  useEffect(() => {
    setRange("");
    setCropRange("");
  }, [source?.id]);
  useEffect(() => {
    let cancelled = false;
    setScanPixelsPerUnit(null);
    if (source?.kind === "pdf" && active && info && step >= 2)
      void scanResolution(source, active.pageIndex, info)
        .then((value) => {
          if (!cancelled) setScanPixelsPerUnit(value);
        })
        .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [source?.id, active?.pageIndex, step]);
  useEffect(() => {
    if (currentOutput && window.innerWidth <= 850)
      requestAnimationFrame(() =>
        document
          .querySelector(".export-preview")
          ?.scrollIntoView({ block: "start" }),
      );
  }, [currentOutput?.id]);
  useEffect(() => {
    if (!pending.length && !resetOpen && !busy) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const focusable = () =>
      [
        ...(dialog?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]',
        ) ?? []),
      ].filter((el) => el.offsetParent !== null);
    focusable()[0]?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        setPending([]);
        setResetOpen(false);
      }
      if (event.key !== "Tab") return;
      const list = focusable(),
        first = list[0],
        last = list.at(-1);
      if (
        event.shiftKey &&
        (document.activeElement === first ||
          !dialog?.contains(document.activeElement))
      ) {
        event.preventDefault();
        last?.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          !dialog?.contains(document.activeElement))
      ) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.removeEventListener("keydown", trap);
      previous?.focus();
    };
  }, [pending.length, resetOpen, busy]);
  useEffect(() => {
    if (!project.pages.length) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [project.pages.length]);
  useEffect(() => {
    try {
      localStorage.setItem(
        "printasaurus.preferences",
        JSON.stringify({ paper: project.settings.paper }),
      );
    } catch {
      /* Optional storage */
    }
  }, [project.settings.paper]);
  function commit(next: Project) {
    setHistory((h) => ({
      past: [...h.past.slice(-39), h.present],
      present: next,
      future: [],
    }));
    setOutputs([]);
    setOutputPage(0);
    setSection(0);
    setError("");
  }
  function updateSettings(change: Partial<Project["settings"]>) {
    commit({ ...project, settings: { ...project.settings, ...change } });
  }
  function updateProfile(change: Partial<PrinterProfile>) {
    updateSettings({ profile: { ...project.settings.profile, ...change } });
  }
  function undo() {
    if (!history.past.length) return;
    setHistory((h) => ({
      past: h.past.slice(0, -1),
      present: h.past.at(-1)!,
      future: [h.present, ...h.future],
    }));
    setOutputs([]);
  }
  function redo() {
    if (!history.future.length) return;
    setHistory((h) => ({
      past: [...h.past, h.present],
      present: h.future[0],
      future: h.future.slice(1),
    }));
    setOutputs([]);
  }
  async function run(
    label: string,
    work: (isCurrent: () => boolean) => Promise<void>,
  ) {
    const token = ++operation.current;
    setBusy(label);
    setProgress(0);
    setError("");
    setNotice("");
    try {
      await work(() => operation.current === token);
    } catch (e) {
      if (operation.current === token)
        setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (operation.current === token) setBusy("");
    }
  }
  async function importFiles(files: File[]) {
    if (!files.length) return;
    await run("Reading your pages…", async (isCurrent) => {
      const loaded: Source[] = [];
      for (const file of files) {
        if (!/\.(pdf|png|jpe?g)$/i.test(file.name))
          throw new Error("Choose a PDF, PNG, or JPEG file.");
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (!isCurrent()) return;
        loaded.push(await loadFile(bytes, file.name, id()));
        if (!isCurrent()) return;
      }
      if (
        !project.pages.length &&
        loaded.length === 1 &&
        loaded[0].kind === "pdf"
      )
        openSource(loaded[0]);
      else {
        setPending(loaded);
        setInsertRange("");
        setPosition(project.pages.length ? "after" : "start");
        setInsideBlank(false);
      }
    });
  }
  function openSource(newSource: Source) {
    const pages = newSource.pages.map((_, pageIndex) => ({
      id: id(),
      sourceId: newSource.id,
      pageIndex,
      rotation: 0,
    }));
    setSources((s) => [...s, newSource]);
    commit({ ...project, pages });
    setSelected(pages[0].id);
    setStep(1);
    setNotice(`${pages.length} pages ready. Choose the area you want to keep.`);
  }
  function addPending() {
    try {
      const additions: PageEntry[] = pending.flatMap((s) =>
        parseRange(pending.length === 1 ? insertRange : "", s.pages.length).map(
          (pageIndex) => ({ id: id(), sourceId: s.id, pageIndex, rotation: 0 }),
        ),
      );
      if (!additions.length) throw new Error("Select at least one page.");
      let pages = [...project.pages];
      if (position === "front") {
        pages = pages.map((p) => ({
          ...p,
          role: p.role === "front" ? undefined : p.role,
        }));
        additions[0].role = "front";
      }
      if (position === "back") {
        pages = pages.map((p) => ({
          ...p,
          role: p.role === "back" ? undefined : p.role,
        }));
        additions[additions.length - 1].role = "back";
      }
      if (position === "front" && insideBlank)
        additions.splice(1, 0, { id: id(), pageIndex: 0, rotation: 0 });
      const start = ["start", "front"].includes(position)
        ? 0
        : ["end", "back"].includes(position)
          ? pages.length
          : Math.max(0, pages.findIndex((p) => p.id === active?.id) + 1);
      pages.splice(start, 0, ...additions);
      // Cover roles are positional; keep a designated back cover last after insertion.
      const back = pages.find((p) => p.role === "back");
      if (back) pages = [...pages.filter((p) => p.id !== back.id), back];
      setSources((s) => [...s, ...pending]);
      commit({ ...project, pages });
      setSelected(additions[0].id);
      setPending([]);
      setStep(2);
      setNotice(
        `${additions.length} page${additions.length === 1 ? "" : "s"} added. Imported pages keep their own crop settings.`,
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function applyRange() {
    if (!source) return;
    try {
      const indices = parseRange(range, source.pages.length),
        start = project.pages.findIndex((p) => p.sourceId === source.id);
      const pages = project.pages.filter((p) => p.sourceId !== source.id);
      const selectedPages = indices.map(
        (pageIndex) =>
          project.pages.find(
            (p) => p.sourceId === source.id && p.pageIndex === pageIndex,
          ) ?? { id: id(), sourceId: source.id, pageIndex, rotation: 0 },
      );
      pages.splice(Math.max(0, start), 0, ...selectedPages);
      commit({ ...project, pages });
      setSelected(selectedPages[0].id);
      setNotice(`${indices.length} source pages included.`);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function saveCrop() {
    if (!active) return;
    try {
      let bounds: [number, number] = [1, Infinity];
      if (scope === "range") {
        const nums = parseRange(cropRange, source!.pages.length);
        bounds = [Math.min(...nums) + 1, Math.max(...nums) + 1];
        if (nums.length !== bounds[1] - bounds[0] + 1)
          throw new Error(
            "Use one continuous range for cropping, such as 13-20.",
          );
      }
      commit(applyCrop(project, active.id, draft, scope, bounds));
      setNotice(
        scope === "page"
          ? "Crop saved for this page."
          : "Crop applied. Check the reading preview for any clipped content.",
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function editEntry(change: Partial<PageEntry>) {
    if (active)
      commit({
        ...project,
        pages: project.pages.map((p) =>
          p.id === active.id ? { ...p, ...change } : p,
        ),
      });
  }
  function movePage(entryId: string, to: number) {
    const pages = [...project.pages],
      from = pages.findIndex((p) => p.id === entryId);
    if (from < 0) return;
    const [entry] = pages.splice(from, 1);
    pages.splice(Math.max(0, Math.min(pages.length, to)), 0, entry);
    // Moving a cover away from its edge makes it an ordinary inserted page.
    commit({
      ...project,
      pages: pages.map((p, i) => ({
        ...p,
        role:
          (p.role === "front" && i !== 0) ||
          (p.role === "back" && i !== pages.length - 1)
            ? undefined
            : p.role,
      })),
    });
  }
  function addBlank() {
    const pages = [...project.pages],
      entry = { id: id(), pageIndex: 0, rotation: 0 };
    let at = pages.findIndex((p) => p.id === active?.id) + 1;
    if (pages.at(-1)?.role === "back") at = Math.min(at, pages.length - 1);
    pages.splice(at, 0, entry);
    commit({ ...project, pages });
    setSelected(entry.id);
  }
  function duplicate() {
    if (!active) return;
    const pages = [...project.pages],
      copy = { ...active, id: id(), role: undefined };
    const at = pages.findIndex((p) => p.id === active.id);
    pages.splice(active.role === "back" ? at : at + 1, 0, copy);
    commit({ ...project, pages });
    setSelected(copy.id);
  }
  function remove() {
    if (!active) return;
    const i = project.pages.findIndex((p) => p.id === active.id),
      pages = project.pages.filter((p) => p.id !== active.id);
    commit({ ...project, pages });
    setSelected(pages[Math.min(i, pages.length - 1)]?.id ?? "");
  }
  async function makeOutput(calibration = false) {
    await run(
      calibration
        ? "Preparing the two-sheet test…"
        : "Making your print-ready PDF…",
      async (isCurrent) => {
        let target = project;
        if (calibration) {
          const sample = await loadSample(true);
          if (!isCurrent()) return;
          target = {
            ...emptyProject(),
            settings: {
              ...project.settings,
              sectionSheets: 0,
              mode:
                project.settings.mode === "onesided"
                  ? "duplex"
                  : project.settings.mode,
            },
            pages: sample.pages.map((_, pageIndex) => ({
              id: `test-${pageIndex}`,
              sourceId: sample.id,
              pageIndex,
              rotation: 0,
            })),
          };
        }
        const targetLayout = layoutBooklet(target.pages, target.settings),
          chosenSection = calibration ? 0 : section;
        const passes =
          target.settings.mode === "simplex"
            ? (["front", "back"] as const)
            : (["all"] as const);
        const results: Output[] = [];
        for (const pass of passes) {
          const bytes = await generate(
            { project: target, pass, section: chosenSection },
            setProgress,
          );
          if (!isCurrent()) return;
          const sideCount = targetLayout.sides.filter(
            (s) =>
              (!chosenSection || s.section === chosenSection) &&
              (pass === "all" || s.side === pass),
          ).length;
          const prefix = calibration ? "calibration" : "printasaurus",
            suffix = chosenSection ? `-section-${chosenSection}` : "";
          results.push({
            id: id(),
            bytes,
            name: `${prefix}${suffix}-${pass === "all" ? (target.settings.mode === "onesided" ? "pages" : "booklet") : pass + "s"}.pdf`,
            label:
              pass === "front"
                ? "Fronts"
                : pass === "back"
                  ? "Backs"
                  : calibration
                    ? "Calibration"
                    : "Booklet",
            pages: sideCount,
          });
        }
        setOutputs(results);
        setOutputIndex(0);
        setOutputPage(0);
        setPreview("sheets");
        setStep(3);
        setNotice(
          calibration
            ? "Two-sheet test ready. Print, fold, and check that pages 1–8 read upright and in order."
            : "Your PDF is ready. This preview shows the actual exported file.",
        );
      },
    );
  }
  function saveProfile() {
    if (!project.settings.profile.name.trim()) {
      setError("Give this printer profile a name.");
      return;
    }
    const next = [
      ...profiles.filter((p) => p.name !== project.settings.profile.name),
      project.settings.profile,
    ];
    try {
      localStorage.setItem("printasaurus.profiles", JSON.stringify(next));
      setProfiles(next);
      setNotice("Printer profile saved on this device.");
    } catch {
      setError(
        "This browser did not allow saving preferences. Your current settings still work.",
      );
    }
  }
  async function reset() {
    await cancelAndRestore([]);
    setSources([]);
    setHistory({ past: [], present: initialProject(), future: [] });
    setSelected("");
    setOutputs([]);
    setResetOpen(false);
    setError("");
    setNotice("");
  }
  const currentIndex = active
    ? project.pages.findIndex((p) => p.id === active.id)
    : 0;
  const hasPages = project.pages.length > 0;
  const lowDpi =
    source?.pixels && info && active
      ? (() => {
          const box = cropBox(currentCrop, info),
            pos = placement(
              box,
              info.rotation + active.rotation,
              pageSlot(project.settings, 0),
              active.fit === "fill",
            );
          return Math.round(72 / pos.scale);
        })()
      : null;
  const scannedDpi =
    scanPixelsPerUnit !== null && info && active
      ? Math.round(
          (scanPixelsPerUnit * 72) /
            placement(
              cropBox(currentCrop, info),
              info.rotation + active.rotation,
              pageSlot(project.settings, 0),
              active.fit === "fill",
            ).scale,
        )
      : null;
  const croppedSize = info
    ? `${Math.round((info.width * (draft.right - draft.left) * 25.4) / 72)} × ${Math.round((info.height * (draft.bottom - draft.top) * 25.4) / 72)} mm`
    : "";

  return (
    <div
      className="app"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          if (sitePage === "booklet") setDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node))
          setDragOver(false);
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          if (sitePage !== "booklet") return;
          setDragOver(false);
          if (!busy) void importFiles([...e.dataTransfer.files]);
        }
      }}
    >
      <header className="topbar">
        <a
          className="brand"
          href="#/"
          onClick={(e) => {
            if (sitePage !== "booklet") return;
            e.preventDefault();
            if (hasPages) setResetOpen(true);
          }}
        >
          <Dino small />
          <span>
            printasaurus<span className="brand-dot">.</span>
          </span>
        </a>
        <span className="tagline">a tiny book-making workshop</span>
        <nav className="site-nav" aria-label="Main navigation">
          <a
            href="#/"
            aria-current={sitePage === "booklet" ? "page" : undefined}
          >
            Make a booklet
          </a>
          <a
            href="#/guides"
            aria-current={sitePage !== "booklet" ? "page" : undefined}
          >
            <BookOpen size={16} aria-hidden="true" /> Guides
          </a>
        </nav>
        <div className="privacy">
          <ShieldCheck size={15} />
          <span>Your files stay on your device</span>
        </div>
      </header>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg"
        multiple
        className="visually-hidden"
        aria-label="Choose PDF or image files"
        onChange={(e) => {
          void importFiles([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
      {dragOver && (
        <div className="drop-screen">
          <Upload size={42} />
          <strong>Drop your pages here</strong>
          <span>PDF, PNG, or JPEG</span>
        </div>
      )}
      {sitePage !== "booklet" && (
        <Guides article={sitePage === "duplex-guide"} />
      )}
      <fieldset
        className="app-content"
        disabled={!!busy}
        hidden={sitePage !== "booklet"}
      >
        {!hasPages ? (
          <main className="welcome">
            <section className="intro">
              <div className="eyebrow welcome-eyebrow">
                <Sparkles size={16} /> FOR CURIOUS MINDS & PAPER PEOPLE
              </div>
              <h1>
                Big ideas.
                <br />
                <em>Little booklets.</em>
              </h1>
              <p>
                That paper you want to read? Give it a little book of its own.
                Trim the margins, add a cover, and print something you can hold.
              </p>
              <div className="welcome-points">
                <span>
                  <CropIcon size={17} /> Crop it
                </span>
                <span>
                  <ImagePlus size={17} /> Make it yours
                </span>
                <span>
                  <BookOpen size={17} /> Fold & enjoy
                </span>
              </div>
              <div
                className="upload-zone"
                onClick={() => inputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    inputRef.current?.click();
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label="Upload a PDF"
              >
                <div className="upload-icon">
                  <Upload size={24} />
                </div>
                <div className="upload-copy">
                  <strong>Drop your PDF here</strong>
                  <span>
                    or <u>choose a file</u> to get started
                  </span>
                  <small>Books, papers, notes. All welcome here.</small>
                </div>
              </div>
              <button
                className="sample-button"
                onClick={() =>
                  void run("Opening the sample booklet…", async () =>
                    openSource(await loadSample()),
                  )
                }
              >
                <BookOpen size={17} /> Try a sample booklet{" "}
                <ArrowRight size={16} />
              </button>
              <p className="sample-hint">
                No PDF handy? Take it for a little spin.
              </p>
            </section>
            <section
              className="welcome-art"
              role="img"
              aria-label="A handmade booklet with a friendly dinosaur reading a tiny book"
            >
              <div className="art-caption">a new home for your big ideas</div>
              <div className="art-sheet sheet-back">
                <FileText size={25} />
                <div className="fake-lines" />
                <div className="fake-lines short" />
                <span>01</span>
              </div>
              <div className="art-sheet sheet-middle">
                <div className="fake-lines" />
                <div className="fake-lines short" />
              </div>
              <div className="art-book">
                <div className="book-spine" />
                <span className="book-edition">THE CURIOUS READER’S CLUB</span>
                <strong>
                  Small book.
                  <br />
                  Big adventure.
                </strong>
                <BookBuddy />
                <div className="book-footer">
                  <span>PRINT / FOLD / KEEP</span>
                  <span>
                    VOL. 01 <Sparkles size={14} />
                  </span>
                </div>
              </div>
              <span className="art-sticker">
                100%
                <br />
                <b>bookish.</b>
              </span>
              <Sparkles className="art-sparkle" size={44} aria-hidden="true" />
              <div className="art-note">
                Just add a fold
                <br />& a little curiosity.
                <svg viewBox="0 0 80 45" aria-hidden="true">
                  <path d="M4 8Q60 0 66 35m-13-8 13 8 6-14" />
                </svg>
              </div>
            </section>
            <section
              className="how-it-works"
              aria-label="From PDF to a little book"
            >
              <div className="how-heading">
                <span>A LITTLE PAPER MAGIC</span>
                <span>Three small steps. One lovely booklet.</span>
              </div>
              <ol className="making-steps">
                <li>
                  <span className="making-number">1</span>
                  <div>
                    <h2>Keep the good bits</h2>
                    <p>Crop one page. Apply it to the rest.</p>
                  </div>
                  <Scissors size={26} aria-hidden="true" />
                </li>
                <li>
                  <span className="making-number">2</span>
                  <div>
                    <h2>Give it some personality</h2>
                    <p>Add a cover, a picture, or an extra page.</p>
                  </div>
                  <ImagePlus size={26} aria-hidden="true" />
                </li>
                <li>
                  <span className="making-number">3</span>
                  <div>
                    <h2>Meet your new little book</h2>
                    <p>Print the arranged pages, fold, and read.</p>
                  </div>
                  <BookOpen size={26} aria-hidden="true" />
                </li>
              </ol>
            </section>
            <div className="welcome-footer">
              <span>
                <Dino small /> Free to use. Yours to keep.
              </span>
              <span>
                Works with duplex & single-sided printers <Check size={14} />
              </span>
            </div>
          </main>
        ) : (
          <>
            <nav className="workflow" aria-label="Workflow steps">
              {STEPS.map((name, i) => (
                <button
                  key={name}
                  className={step === i ? "step active" : "step"}
                  onClick={() => setStep(i)}
                >
                  <span className="step-number">
                    {i < step ? <Check size={13} /> : `0${i + 1}`}
                  </span>
                  {name}
                  {i < 3 && <ChevronRight size={14} className="step-chevron" />}
                </button>
              ))}
              <div className="history">
                <button
                  className="icon-button"
                  onClick={undo}
                  disabled={!history.past.length}
                  aria-label="Undo"
                >
                  <Undo2 size={17} />
                </button>
                <button
                  className="icon-button"
                  onClick={redo}
                  disabled={!history.future.length}
                  aria-label="Redo"
                >
                  <Redo2 size={17} />
                </button>
                <button
                  className="text-button"
                  onClick={() => setResetOpen(true)}
                >
                  New project
                </button>
              </div>
            </nav>
            <div className="workspace">
              <aside className="page-sidebar">
                <div className="sidebar-heading">
                  <span>
                    YOUR PAGES <b>{project.pages.length}</b>
                  </span>
                  <button
                    className="icon-button"
                    onClick={() => inputRef.current?.click()}
                    aria-label="Add pages"
                  >
                    <Plus size={17} />
                  </button>
                </div>
                <div className="thumbnail-list">
                  {project.pages.map((entry, index) => {
                    const s = sources.find((s) => s.id === entry.sourceId),
                      cropped = effectiveCrop(entry, project);
                    return (
                      <button
                        key={entry.id}
                        className={`thumbnail-card ${entry.id === active?.id ? "selected" : ""}`}
                        onClick={() => setSelected(entry.id)}
                        aria-label={`Select booklet page ${index + 1}`}
                        draggable
                        onDragStart={() => {
                          dragging.current = entry.id;
                        }}
                        onDragOver={(e) => {
                          if (!e.dataTransfer.types.includes("Files"))
                            e.preventDefault();
                        }}
                        onDrop={(e) => {
                          if (dragging.current) {
                            e.preventDefault();
                            movePage(dragging.current, index);
                            dragging.current = "";
                          }
                        }}
                      >
                        <div className="thumbnail-paper">
                          {s ? (
                            <PdfCanvas
                              source={s}
                              pageIndex={entry.pageIndex}
                              width={94}
                              crop={cropped}
                              turn={entry.rotation}
                            />
                          ) : (
                            <span className="blank-label">Blank</span>
                          )}
                        </div>
                        <span className="thumbnail-caption">
                          <b>{String(index + 1).padStart(2, "0")}</b>
                          <span>
                            {entry.role
                              ? `${entry.role} cover`
                              : s
                                ? `Source ${entry.pageIndex + 1}`
                                : "Blank"}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <button
                  className="sidebar-add"
                  onClick={() => inputRef.current?.click()}
                >
                  <Plus size={15} /> Add pages
                </button>
              </aside>
              <main className="editor-area">
                <div className="editor-heading">
                  <div>
                    <div className="eyebrow">
                      {step === 0
                        ? "START WITH YOUR DOCUMENT"
                        : step === 1
                          ? "A LITTLE LESS WHITESPACE"
                          : step === 2
                            ? "EVERY PAGE IN ITS PLACE"
                            : "READY FOR THE REAL WORLD"}
                    </div>
                    <h1>
                      {
                        [
                          "Your document",
                          "Keep the good stuff.",
                          "Make it your own.",
                          "Paper, meet possibility.",
                        ][step]
                      }
                    </h1>
                    <p>
                      {
                        [
                          "Choose the pages you want to bring to paper.",
                          "Draw around the content. Leave the extra margins behind.",
                          "Add a cover, move a page, make room for a note.",
                          "Check the layout, then make a little book of your own.",
                        ][step]
                      }
                    </p>
                  </div>
                  {step < 3 && (
                    <button
                      className="button next-button"
                      onClick={() => setStep(step + 1)}
                    >
                      Next <ArrowRight size={16} />
                    </button>
                  )}
                </div>
                {step === 0 && (
                  <div className="document-view">
                    <div className="document-card">
                      <div className="document-icon">
                        <FileText size={34} />
                      </div>
                      <h2>{source?.name ?? "Blank page"}</h2>
                      <p>
                        {source
                          ? `${source.pages.length} pages · ${(source.bytes.byteLength / 1024 / 1024).toFixed(1)} MB`
                          : "An empty page you added to the booklet."}
                      </p>
                      {source && (
                        <>
                          <label>
                            Include source pages
                            <input
                              aria-label="Include source pages"
                              value={range}
                              onChange={(e) => setRange(e.target.value)}
                              placeholder={`All pages (1–${source.pages.length})`}
                            />
                          </label>
                          <small>
                            Use ranges such as 1–8, 12, 15–20 (with a hyphen).
                          </small>
                          <button className="button" onClick={applyRange}>
                            Apply page selection
                          </button>
                        </>
                      )}
                      <div className="document-notice">
                        <ShieldCheck size={18} /> Processing happens in your
                        browser. Your original file stays unchanged.
                      </div>
                    </div>
                    <button
                      className="add-card"
                      onClick={() => inputRef.current?.click()}
                    >
                      <Plus />
                      <strong>Add another PDF or image</strong>
                      <span>A cover, an appendix, a page of your own.</span>
                    </button>
                  </div>
                )}
                {step === 1 && (
                  <>
                    <div className="canvas-toolbar">
                      <span>
                        <FileText size={14} />
                        {source?.name ?? "Blank page"}
                        {active?.sourceId && <b>Page {active.pageIndex + 1}</b>}
                      </span>
                      <div>
                        <button
                          className="icon-button"
                          aria-label="Zoom out"
                          onClick={() => setZoom((z) => Math.max(0.5, z - 0.1))}
                        >
                          <ZoomOut size={16} />
                        </button>
                        <span>{Math.round(zoom * 100)}%</span>
                        <button
                          className="icon-button"
                          aria-label="Zoom in"
                          onClick={() => setZoom((z) => Math.min(1.6, z + 0.1))}
                        >
                          <ZoomIn size={16} />
                        </button>
                      </div>
                    </div>
                    <div className="canvas-stage">
                      {source && active ? (
                        <CropEditor
                          key={`${source.id}:${active.pageIndex}`}
                          source={source}
                          pageIndex={active.pageIndex}
                          crop={draft}
                          onChange={setDraft}
                          zoom={zoom}
                        />
                      ) : (
                        <div className="empty-page">
                          <FileText />
                          <span>This is a blank page.</span>
                        </div>
                      )}
                    </div>
                    <div className="editor-bottom">
                      <span>
                        <CropIcon size={14} /> Drag to draw. Drag corners to
                        resize. Numeric margins work too.
                      </span>
                      <div>
                        <button
                          className="icon-button"
                          aria-label="Previous page"
                          disabled={currentIndex === 0}
                          onClick={() =>
                            setSelected(project.pages[currentIndex - 1].id)
                          }
                        >
                          <ChevronLeft size={18} />
                        </button>
                        <span>
                          {currentIndex + 1} / {project.pages.length}
                        </span>
                        <button
                          className="icon-button"
                          aria-label="Next page"
                          disabled={currentIndex === project.pages.length - 1}
                          onClick={() =>
                            setSelected(project.pages[currentIndex + 1].id)
                          }
                        >
                          <ChevronRight size={18} />
                        </button>
                      </div>
                    </div>
                  </>
                )}
                {(step === 2 || step === 3) && (
                  <>
                    <div className="canvas-toolbar">
                      <div className="segmented">
                        <button
                          className={preview === "reading" ? "active" : ""}
                          onClick={() => setPreview("reading")}
                        >
                          <BookOpen size={14} /> Reading order
                        </button>
                        <button
                          className={preview === "sheets" ? "active" : ""}
                          onClick={() => setPreview("sheets")}
                        >
                          <Printer size={14} /> Print sheets
                        </button>
                      </div>
                      <span>
                        {layout.sheets}{" "}
                        {project.settings.mode === "onesided"
                          ? "pages"
                          : "sheets"}{" "}
                        · {layout.blanks} padding blanks
                      </span>
                    </div>
                    {preview === "reading" ? (
                      <div className="reading-grid">
                        {layout.sections.map((group, si) => (
                          <section className="reading-section" key={si}>
                            <div className="section-label">
                              {layout.sections.length > 1
                                ? `SECTION ${si + 1}`
                                : "YOUR BOOKLET"}
                              <span>{group.length} pages</span>
                            </div>
                            <div className="page-grid">
                              {group.map((logical) => {
                                const entry = logical.entry,
                                  s = sources.find(
                                    (s) => s.id === entry?.sourceId,
                                  );
                                return (
                                  <button
                                    key={logical.number}
                                    className={`reading-card ${entry?.id === active?.id ? "selected" : ""}`}
                                    disabled={!entry}
                                    onClick={() =>
                                      entry && setSelected(entry.id)
                                    }
                                    draggable={!!entry}
                                    onDragStart={() => {
                                      dragging.current = entry?.id ?? "";
                                    }}
                                    onDragOver={(e) => {
                                      if (
                                        !e.dataTransfer.types.includes("Files")
                                      )
                                        e.preventDefault();
                                    }}
                                    onDrop={(e) => {
                                      if (entry && dragging.current) {
                                        e.preventDefault();
                                        movePage(
                                          dragging.current,
                                          project.pages.findIndex(
                                            (p) => p.id === entry.id,
                                          ),
                                        );
                                        dragging.current = "";
                                      }
                                    }}
                                  >
                                    <div className="reading-paper">
                                      {s && entry ? (
                                        <PdfCanvas
                                          source={s}
                                          pageIndex={entry.pageIndex}
                                          crop={effectiveCrop(entry, project)}
                                          turn={entry.rotation}
                                          width={150}
                                        />
                                      ) : (
                                        <span className="blank-label">
                                          {entry
                                            ? "Blank page"
                                            : "Padding blank"}
                                        </span>
                                      )}
                                    </div>
                                    <div className="reading-caption">
                                      <b>{logical.number}</b>
                                      <span>
                                        {entry?.role
                                          ? `${entry.role} cover`
                                          : s
                                            ? `Source page ${entry!.pageIndex + 1}`
                                            : "Blank"}
                                      </span>
                                      {entry && <GripVertical size={12} />}
                                    </div>
                                    {!entry && <small>{logical.reason}</small>}
                                  </button>
                                );
                              })}
                            </div>
                          </section>
                        ))}
                      </div>
                    ) : currentOutput ? (
                      <div className="export-preview">
                        <div className="output-navigation">
                          <div className="segmented">
                            {outputs.map((out, i) => (
                              <button
                                key={out.id}
                                className={outputIndex === i ? "active" : ""}
                                onClick={() => {
                                  setOutputIndex(i);
                                  setOutputPage(0);
                                }}
                              >
                                {out.label}
                              </button>
                            ))}
                          </div>
                          <span>Actual exported PDF</span>
                          <div>
                            <button
                              className="icon-button"
                              aria-label="Previous output page"
                              disabled={!outputPage}
                              onClick={() => setOutputPage((p) => p - 1)}
                            >
                              <ChevronLeft size={18} />
                            </button>
                            <span>
                              {outputPage + 1} / {currentOutput.pages}
                            </span>
                            <button
                              className="icon-button"
                              aria-label="Next output page"
                              disabled={outputPage >= currentOutput.pages - 1}
                              onClick={() => setOutputPage((p) => p + 1)}
                            >
                              <ChevronRight size={18} />
                            </button>
                          </div>
                        </div>
                        <div className="export-paper">
                          <PdfCanvas
                            source={currentOutput}
                            pageIndex={outputPage}
                            width={Math.min(720, window.innerWidth - 90)}
                          />
                        </div>
                        <div className="export-caption">
                          <Check size={14} /> This is the file you will
                          download.
                        </div>
                      </div>
                    ) : (
                      <div className="sheet-plan">
                        {layout.sides
                          .filter((s) => !section || s.section === section)
                          .map((side, i) => (
                            <div className="sheet-card" key={i}>
                              <div className="section-label">
                                {layout.sections.length > 1 &&
                                  `SECTION ${side.section} · `}
                                SHEET {side.sheet}
                                <span>{side.side}</span>
                              </div>
                              <div
                                className={`sheet-diagram ${project.settings.mode === "onesided" ? "one-sided" : ""}`}
                              >
                                {side.pages.map((logical, j) => (
                                  <div key={j} className="sheet-slot">
                                    <strong>
                                      {logical.entry ? logical.number : "—"}
                                    </strong>
                                    <span>
                                      {logical.entry
                                        ? sourceLabel(logical.entry, sources)
                                        : "Padding blank"}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        <div className="preview-reminder">
                          <CircleHelp size={17} /> This is the page-order map.
                          Generate the PDF to inspect the exact printed result.
                        </div>
                      </div>
                    )}
                  </>
                )}
              </main>
              <aside className="control-panel">
                {step === 0 && (
                  <>
                    <div className="panel-title">
                      <FileText size={18} />
                      <h2>Document details</h2>
                    </div>
                    <div className="stat-row">
                      <span>Included pages</span>
                      <b>{project.pages.length}</b>
                    </div>
                    <div className="stat-row">
                      <span>Source files</span>
                      <b>{sources.length}</b>
                    </div>
                    <p className="helper">
                      Choose a thumbnail to inspect a different source. Page
                      ranges always use the source PDF's page numbers.
                    </p>
                    <div className="tip">
                      <Leaf size={18} />
                      <div>
                        <strong>Start small.</strong>
                        <p>
                          Try a chapter first to find the crop and print
                          settings you like.
                        </p>
                      </div>
                    </div>
                  </>
                )}
                {step === 1 && (
                  <>
                    <div className="panel-title">
                      <CropIcon size={18} />
                      <h2>Crop margins</h2>
                      <select
                        aria-label="Margin units"
                        value={units}
                        onChange={(e) =>
                          setUnits(e.target.value as "mm" | "in")
                        }
                      >
                        <option value="mm">mm</option>
                        <option value="in">in</option>
                      </select>
                    </div>
                    <p className="helper">
                      Trim away whitespace from the source. Your original PDF is
                      untouched.
                    </p>
                    <div className="margin-grid">
                      {(["top", "bottom", "left", "right"] as const).map(
                        (edge) => {
                          const dimension = info
                            ? ["top", "bottom"].includes(edge)
                              ? info.height
                              : info.width
                            : 1;
                          const fraction =
                              edge === "right" || edge === "bottom"
                                ? 1 - draft[edge]
                                : draft[edge],
                            factor = units === "mm" ? 25.4 / 72 : 1 / 72;
                          return (
                            <label key={edge}>
                              {edge}
                              <div className="unit-input">
                                <input
                                  type="number"
                                  aria-label={`${edge} crop margin`}
                                  min="0"
                                  step={units === "mm" ? ".5" : ".01"}
                                  value={Number(
                                    (fraction * dimension * factor).toFixed(2),
                                  )}
                                  disabled={!source}
                                  onChange={(e) => {
                                    if (!e.target.value) return;
                                    const value =
                                      Number(e.target.value) /
                                      (dimension * factor);
                                    const next = {
                                      ...draft,
                                      [edge]:
                                        edge === "right" || edge === "bottom"
                                          ? 1 - value
                                          : value,
                                    };
                                    if (
                                      next.left >= 0 &&
                                      next.top >= 0 &&
                                      next.right <= 1 &&
                                      next.bottom <= 1 &&
                                      next.right - next.left >= 0.01 &&
                                      next.bottom - next.top >= 0.01
                                    )
                                      setDraft(next);
                                  }}
                                />
                                <span>{units}</span>
                              </div>
                            </label>
                          );
                        },
                      )}
                    </div>
                    <div className="crop-size">
                      <span>Area to keep</span>
                      <b>{croppedSize || "—"}</b>
                    </div>
                    <button
                      className="text-button reset-crop"
                      onClick={() => setDraft({ ...FULL_CROP })}
                    >
                      <RefreshCw size={14} /> Reset selection
                    </button>
                    <div className="panel-divider" />
                    <label>
                      Apply crop to
                      <select
                        aria-label="Crop scope"
                        value={scope}
                        onChange={(e) => setScope(e.target.value as CropScope)}
                      >
                        <option value="source">
                          All included pages from this source
                        </option>
                        <option value="page">This page only (override)</option>
                        <option value="odd">Odd source pages</option>
                        <option value="even">Even source pages</option>
                        <option value="range">A source page range</option>
                      </select>
                    </label>
                    {scope === "range" && (
                      <label>
                        Source page range
                        <input
                          value={cropRange}
                          onChange={(e) => setCropRange(e.target.value)}
                          placeholder="e.g. 13-20"
                        />
                      </label>
                    )}
                    <p className="scope-note">
                      {scope === "source"
                        ? `${sourceCount} included pages from ${source?.name ?? "this source"}. Inserted files are unaffected; existing overrides take priority.`
                        : "Page parity and ranges use original source page numbers."}
                    </p>
                    <button
                      className="button primary full"
                      onClick={saveCrop}
                      disabled={!source}
                    >
                      <Check size={16} /> Apply crop
                    </button>
                    <div className="panel-actions">
                      <button
                        className="text-button"
                        disabled={!source}
                        onClick={() => {
                          if (source) {
                            commit(swapParity(project, source.id));
                            setNotice(
                              "Odd/even source crop rules swapped. Individual overrides are unchanged.",
                            );
                          }
                        }}
                      >
                        Swap odd / even crops
                      </button>
                      <button
                        className="text-button"
                        disabled={!source}
                        onClick={() => {
                          if (source) {
                            commit(clearSourceCrops(project, source.id));
                            setNotice(
                              "All crop rules and overrides for this source cleared.",
                            );
                          }
                        }}
                      >
                        Clear source crops & overrides
                      </button>
                    </div>
                    {mixed && (
                      <div className="warning">
                        Mixed page sizes: the crop applies proportionally.
                        Review every size in reading order.
                      </div>
                    )}
                    {active?.rotation !== 0 && (
                      <p className="helper">
                        Crop in the source orientation. Your {active?.rotation}°
                        page rotation is applied afterward.
                      </p>
                    )}
                    <div className="tip">
                      <Scissors size={18} />
                      <div>
                        <strong>A little breathing room.</strong>
                        <p>
                          Keep page numbers, footnotes, and figures inside the
                          selection.
                        </p>
                      </div>
                    </div>
                  </>
                )}
                {step === 2 && (
                  <>
                    <div className="panel-title">
                      <BookOpen size={18} />
                      <h2>Arrange pages</h2>
                    </div>
                    <p className="helper">
                      Drag thumbnails to reorder, or use the move buttons below.
                    </p>
                    <div className="selected-detail">
                      <strong>Booklet page {currentIndex + 1}</strong>
                      <span>{active ? sourceLabel(active, sources) : ""}</span>
                    </div>
                    <div className="action-grid">
                      <button
                        onClick={() => movePage(active.id, currentIndex - 1)}
                        disabled={currentIndex === 0}
                      >
                        <ArrowUp size={16} /> Move earlier
                      </button>
                      <button
                        onClick={() => movePage(active.id, currentIndex + 1)}
                        disabled={currentIndex === project.pages.length - 1}
                      >
                        <ArrowDown size={16} /> Move later
                      </button>
                      <button
                        onClick={() =>
                          editEntry({ rotation: (active.rotation + 90) % 360 })
                        }
                      >
                        <RotateCw size={16} /> Rotate 90°
                      </button>
                      <button onClick={duplicate}>
                        <Copy size={16} /> Duplicate
                      </button>
                      <button onClick={addBlank}>
                        <FileText size={16} /> Add blank
                      </button>
                      <button className="danger-text" onClick={remove}>
                        <Trash2 size={16} /> Remove
                      </button>
                    </div>
                    {source?.kind === "image" && (
                      <>
                        <label>
                          Image placement
                          <select
                            aria-label="Image placement"
                            value={active.fit ?? "fit"}
                            onChange={(e) =>
                              editEntry({
                                fit: e.target.value as "fit" | "fill",
                              })
                            }
                          >
                            <option value="fit">
                              Fit without cutting off edges
                            </option>
                            <option value="fill">
                              Fill printable area (crops edges)
                            </option>
                          </select>
                        </label>
                        {lowDpi !== null && lowDpi < 150 && (
                          <div className="warning">
                            About {lowDpi} pixels per printed inch. This image
                            may look soft at this size.
                          </div>
                        )}
                      </>
                    )}
                    <div className="panel-divider" />
                    <button
                      className="button primary full"
                      onClick={() => inputRef.current?.click()}
                    >
                      <ImagePlus size={16} /> Add a cover or pages
                    </button>
                    <p className="helper">
                      PDF, PNG, or JPEG. Add pages anywhere, or designate a
                      front or back cover.
                    </p>
                    <div className="tip">
                      <BookOpen size={18} />
                      <div>
                        <strong>Blanks have a purpose.</strong>
                        <p>
                          Each folded sheet holds four pages. Padding blanks are
                          added automatically, before a back cover.
                        </p>
                      </div>
                    </div>
                  </>
                )}
                {step === 3 && (
                  <>
                    <div className="panel-title">
                      <Printer size={18} />
                      <h2>Print setup</h2>
                    </div>
                    <label>
                      Printing mode
                      <select
                        aria-label="Printing mode"
                        value={project.settings.mode}
                        onChange={(e) =>
                          updateSettings({
                            mode: e.target.value as Project["settings"]["mode"],
                          })
                        }
                      >
                        <option value="duplex">
                          Booklet · automatic duplex
                        </option>
                        <option value="simplex">
                          Booklet · single-sided printer
                        </option>
                        <option value="onesided">
                          Regular one-sided pages
                        </option>
                      </select>
                    </label>
                    <label>
                      Paper size
                      <select
                        aria-label="Paper size"
                        value={project.settings.paper}
                        onChange={(e) =>
                          updateSettings({
                            paper: e.target.value as "a4" | "letter",
                          })
                        }
                      >
                        <option value="letter">US Letter · 8.5 × 11 in</option>
                        <option value="a4">A4 · 210 × 297 mm</option>
                      </select>
                    </label>
                    <div className="margin-grid">
                      <label>
                        Outer margin
                        <div className="unit-input">
                          <input
                            type="number"
                            aria-label="Print outer margin"
                            min="0"
                            max="40"
                            value={project.settings.margin}
                            onChange={(e) =>
                              updateSettings({
                                margin: Math.min(
                                  40,
                                  Math.max(0, Number(e.target.value)),
                                ),
                              })
                            }
                          />
                          <span>mm</span>
                        </div>
                      </label>
                      {project.settings.mode !== "onesided" && (
                        <label>
                          At the fold
                          <div className="unit-input">
                            <input
                              type="number"
                              aria-label="Fold margin"
                              min="0"
                              max="40"
                              value={project.settings.gutter}
                              onChange={(e) =>
                                updateSettings({
                                  gutter: Math.min(
                                    40,
                                    Math.max(0, Number(e.target.value)),
                                  ),
                                })
                              }
                            />
                            <span>mm</span>
                          </div>
                        </label>
                      )}
                    </div>
                    {project.settings.mode !== "onesided" && (
                      <>
                        <label>
                          Folded sections
                          <select
                            aria-label="Folded sections"
                            value={project.settings.sectionSheets}
                            onChange={(e) =>
                              updateSettings({
                                sectionSheets: Number(e.target.value),
                              })
                            }
                          >
                            <option value={0}>One booklet</option>
                            <option value={2}>
                              2 sheets / 8 pages per section
                            </option>
                            <option value={4}>
                              4 sheets / 16 pages per section
                            </option>
                            <option value={8}>
                              8 sheets / 32 pages per section
                            </option>
                          </select>
                        </label>
                        {layout.sections.length > 1 && (
                          <>
                            <p className="helper">
                              Fold each section separately, then assemble or
                              bind them in order.
                            </p>
                            <label>
                              Export section
                              <select
                                aria-label="Export section"
                                value={section}
                                onChange={(e) => {
                                  setSection(Number(e.target.value));
                                  setOutputs([]);
                                }}
                              >
                                <option value={0}>All sections</option>
                                {layout.sections.map((_, i) => (
                                  <option key={i} value={i + 1}>
                                    Section {i + 1}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </>
                        )}
                        {!project.settings.sectionSheets &&
                          project.pages.length > 32 && (
                            <div className="warning">
                              This booklet may be bulky. Try smaller folded
                              sections.
                            </div>
                          )}
                      </>
                    )}
                    {project.settings.mode !== "onesided" && (
                      <details className="advanced">
                        <summary>
                          <Settings2 size={15} /> Printer adjustments
                        </summary>
                        {profiles.length > 0 && (
                          <label>
                            Saved printer
                            <select
                              aria-label="Saved printer"
                              value={
                                profiles.some(
                                  (p) =>
                                    p.name === project.settings.profile.name,
                                )
                                  ? project.settings.profile.name
                                  : ""
                              }
                              onChange={(e) => {
                                const profile = profiles.find(
                                  (p) => p.name === e.target.value,
                                );
                                if (profile)
                                  updateSettings({ profile: { ...profile } });
                              }}
                            >
                              <option value="" disabled>
                                Choose a profile
                              </option>
                              {profiles.map((p) => (
                                <option key={p.name}>{p.name}</option>
                              ))}
                            </select>
                          </label>
                        )}
                        {project.settings.mode === "simplex" && (
                          <label className="checkbox-label">
                            <input
                              type="checkbox"
                              checked={project.settings.profile.reverseBacks}
                              onChange={(e) =>
                                updateProfile({
                                  reverseBacks: e.target.checked,
                                })
                              }
                            />{" "}
                            Reverse back-stack order
                          </label>
                        )}
                        <label>
                          Front rotation
                          <select
                            aria-label="Front rotation"
                            value={project.settings.profile.frontRotation}
                            onChange={(e) =>
                              updateProfile({
                                frontRotation: Number(e.target.value) as
                                  0 | 180,
                              })
                            }
                          >
                            <option value={0}>0° · upright</option>
                            <option value={180}>180° · upside down</option>
                          </select>
                        </label>
                        <label>
                          Back rotation
                          <select
                            aria-label="Back rotation"
                            value={project.settings.profile.backRotation}
                            onChange={(e) =>
                              updateProfile({
                                backRotation: Number(e.target.value) as 0 | 180,
                              })
                            }
                          >
                            <option value={0}>0° · upright</option>
                            <option value={180}>180° · upside down</option>
                          </select>
                        </label>
                        <label>
                          Printer profile name
                          <input
                            aria-label="Printer profile name"
                            value={project.settings.profile.name}
                            onChange={(e) =>
                              updateProfile({ name: e.target.value })
                            }
                          />
                        </label>
                        <label>
                          How to reinsert the stack
                          <textarea
                            aria-label="Reinsertion notes"
                            value={project.settings.profile.reinsertion}
                            onChange={(e) =>
                              updateProfile({ reinsertion: e.target.value })
                            }
                          />
                        </label>
                        <button className="button full" onClick={saveProfile}>
                          Save printer profile
                        </button>
                      </details>
                    )}
                    {((scannedDpi !== null && scannedDpi < 150) ||
                      (lowDpi !== null && lowDpi < 150)) && (
                      <div className="warning">
                        Selected page: about {scannedDpi ?? lowDpi} pixels per
                        printed inch. It may look soft at this size. Other pages
                        may have different resolutions.
                      </div>
                    )}
                    <button
                      className="button primary full generate-button"
                      onClick={() => void makeOutput()}
                    >
                      <Printer size={17} /> Generate{" "}
                      {project.settings.mode === "simplex"
                        ? "front & back PDFs"
                        : "print-ready PDF"}
                    </button>
                    {outputs.length > 0 && (
                      <div className="downloads">
                        {outputs.map((output) => (
                          <button
                            className="button full"
                            key={output.id}
                            onClick={() => download(output)}
                          >
                            <Download size={16} /> Download{" "}
                            {outputs.length > 1
                              ? output.label.toLowerCase()
                              : "PDF"}
                            <small>
                              {(output.bytes.byteLength / 1024 / 1024).toFixed(
                                1,
                              )}{" "}
                              MB
                            </small>
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="print-guide">
                      <strong>Before you press print</strong>
                      <ol>
                        <li>
                          {project.settings.paper === "letter"
                            ? "US Letter"
                            : "A4"}{" "}
                          paper ·{" "}
                          {project.settings.mode === "onesided"
                            ? "portrait"
                            : "landscape"}
                        </li>
                        <li>Actual size / 100% · one PDF page per side</li>
                        <li>Turn off extra booklet / multi-page layout</li>
                        {project.settings.mode === "duplex" ? (
                          <li>
                            Duplex · flip on short edge; verify with the test
                          </li>
                        ) : project.settings.mode === "simplex" ? (
                          <>
                            <li>
                              Print fronts single-sided; reinsert the stack
                            </li>
                            <li>
                              Print backs single-sided in the exported order
                            </li>
                          </>
                        ) : (
                          <li>Single-sided printing</li>
                        )}
                      </ol>
                      {project.settings.mode === "duplex" && (
                        <a
                          className="print-guide-link"
                          href="#/guides/duplex-booklet"
                        >
                          Full duplex printing guide <ArrowRight size={14} />
                        </a>
                      )}
                      {project.settings.mode === "simplex" && (
                        <p className="reinsertion-note">
                          {project.settings.profile.reinsertion}
                        </p>
                      )}
                    </div>
                    {project.settings.mode !== "onesided" && (
                      <button
                        className="text-button calibration"
                        onClick={() => void makeOutput(true)}
                      >
                        <CircleHelp size={15} /> Make a two-sheet printer test
                      </button>
                    )}
                  </>
                )}
              </aside>
            </div>
            <footer className="workspace-footer">
              <span>
                <ShieldCheck size={13} /> Local processing. Your files stay
                yours.
              </span>
              <span>Edits last until this tab is closed or reloaded.</span>
            </footer>
          </>
        )}
      </fieldset>
      <SiteFooter />
      {(error || notice) && (
        <div
          className={`toast ${error ? "error" : ""}`}
          role={error ? "alert" : "status"}
        >
          {error ? <CircleHelp size={19} /> : <Check size={19} />}
          <span>{error || notice}</span>
          <button
            className="icon-button"
            aria-label="Dismiss message"
            onClick={() => {
              setError("");
              setNotice("");
            }}
          >
            <X size={17} />
          </button>
        </div>
      )}
      {busy && (
        <div className="modal-backdrop">
          <div
            className="busy-modal"
            role="dialog"
            aria-modal="true"
            aria-label="PDF processing"
          >
            <div className="spinner" />
            <h2>{busy}</h2>
            <p>Your document is being processed on this device.</p>
            {progress > 0 && <progress value={progress} max={100} />}
            <button
              className="button"
              disabled={busy === "Cancelling…"}
              onClick={async () => {
                operation.current++;
                setBusy("Cancelling…");
                await cancelAndRestore(sources);
                setBusy("");
                setNotice("Cancelled. Your editing session is still here.");
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {!!pending.length && (
        <div className="modal-backdrop">
          <div
            className="insert-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="insert-title"
          >
            <button
              className="icon-button modal-close"
              aria-label="Cancel adding pages"
              onClick={() => setPending([])}
            >
              <X size={19} />
            </button>
            <div className="eyebrow">SOMETHING EXTRA</div>
            <h2 id="insert-title">Make room for your pages.</h2>
            <p>{pending.map((s) => s.name).join(", ")}</p>
            {pending.length === 1 && pending[0].pages.length > 1 && (
              <label>
                Pages to add
                <input
                  aria-label="Pages to add"
                  value={insertRange}
                  onChange={(e) => setInsertRange(e.target.value)}
                  placeholder={`All ${pending[0].pages.length} pages`}
                />
                <small>For example: 1-3, 8</small>
              </label>
            )}
            <label>
              Where should they go?
              <select
                aria-label="Insert position"
                value={position}
                onChange={(e) => setPosition(e.target.value as typeof position)}
              >
                <option value="after">After the selected page</option>
                <option value="start">At the beginning</option>
                <option value="end">At the end</option>
                <option value="front">Use first page as front cover</option>
                <option value="back">Use last page as back cover</option>
              </select>
            </label>
            {position === "front" && (
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={insideBlank}
                  onChange={(e) => setInsideBlank(e.target.checked)}
                />{" "}
                Add a blank inside cover
              </label>
            )}
            <p className="helper">
              These pages start uncropped. You can adjust them separately.
            </p>
            <button className="button primary full" onClick={addPending}>
              <Plus size={16} /> Insert pages
            </button>
          </div>
        </div>
      )}
      {resetOpen && (
        <div className="modal-backdrop">
          <div
            className="insert-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-title"
          >
            <h2 id="reset-title">Start a new booklet?</h2>
            <p>
              This clears the current editing session. Download any PDFs you
              want to keep first.
            </p>
            <div className="dialog-buttons">
              <button className="button" onClick={() => setResetOpen(false)}>
                Keep editing
              </button>
              <button className="button primary" onClick={() => void reset()}>
                Start new booklet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
