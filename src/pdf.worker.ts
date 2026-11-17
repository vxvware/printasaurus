import { exportPdf, importSource, makeSample } from "./core/pdf";
import type { Source } from "./core/types";
const sources = new Map<string, Source>();
self.onmessage = async ({ data }) => {
  const { job, action } = data;
  try {
    if (action === "import" || action === "sample") {
      const source =
        action === "sample"
          ? await makeSample(data.calibration)
          : await importSource(data.bytes, data.name, data.id);
      sources.set(source.id, source);
      // A separate transfer copy is needed: the worker retains input bytes for future exports.
      const copy = { ...source, bytes: source.bytes.slice() };
      self.postMessage(
        { job, result: copy },
        { transfer: [copy.bytes.buffer] },
      );
    } else if (action === "sync") {
      sources.clear();
      for (const source of data.sources) sources.set(source.id, source);
      self.postMessage({ job, result: true });
    } else if (action === "export") {
      const bytes = await exportPdf(
        { ...data.request, sources: [...sources.values()] },
        (value) => self.postMessage({ job, progress: value }),
      );
      self.postMessage({ job, result: bytes }, { transfer: [bytes.buffer] });
    }
  } catch (error) {
    self.postMessage({
      job,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
