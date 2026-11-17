import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { Source } from "./core/types";
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
type Record = {
  task: ReturnType<typeof pdfjs.getDocument>;
  refs: number;
  timer?: ReturnType<typeof setTimeout>;
};
const docs = new Map<string, Record>();
export function acquireDocument(source: Pick<Source, "id" | "bytes">) {
  let record = docs.get(source.id);
  if (!record) {
    record = {
      refs: 0,
      task: pdfjs.getDocument({
        data: source.bytes.slice(),
        cMapUrl: "/pdfjs/cmaps/",
        cMapPacked: true,
        standardFontDataUrl: "/pdfjs/standard_fonts/",
        wasmUrl: "/pdfjs/wasm/",
      }),
    };
    docs.set(source.id, record);
  }
  clearTimeout(record.timer);
  record.refs++;
  const current = record;
  return {
    promise: current.task.promise,
    release() {
      current.refs--;
      if (!current.refs)
        current.timer = setTimeout(() => {
          if (!current.refs) {
            void current.task.destroy();
            docs.delete(source.id);
          }
        }, 1500);
    },
  };
}

export { pdfjs };
