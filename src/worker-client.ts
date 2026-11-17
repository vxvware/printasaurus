import type { ExportRequest } from "./core/pdf";
import type { Source } from "./core/types";
let worker: Worker | undefined;
let counter = 0;
const registered = new Map<string, Source>();
const pending = new Map<
  number,
  {
    resolve: (value: any) => void;
    reject: (error: Error) => void;
    progress?: (n: number) => void;
  }
>();
function getWorker() {
  if (!worker) {
    worker = new Worker(new URL("./pdf.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }) => {
      const task = pending.get(data.job);
      if (!task) return;
      if (data.progress !== undefined) {
        task.progress?.(data.progress);
        return;
      }
      pending.delete(data.job);
      data.error
        ? task.reject(new Error(data.error))
        : task.resolve(data.result);
    };
    worker.onerror = () => {
      for (const task of pending.values())
        task.reject(
          new Error(
            "PDF processing stopped. Your edits are still here; try a smaller document or reload and reimport.",
          ),
        );
      pending.clear();
      worker?.terminate();
      worker = undefined;
    };
    if (registered.size)
      worker.postMessage({
        job: 0,
        action: "sync",
        sources: [...registered.values()],
      });
  }
  return worker;
}
function call<T>(
  action: string,
  data: object,
  progress?: (n: number) => void,
  transfer: Transferable[] = [],
) {
  return new Promise<T>((resolve, reject) => {
    const job = ++counter;
    pending.set(job, { resolve, reject, progress });
    getWorker().postMessage({ ...data, action, job }, transfer);
  });
}
export const loadFile = (bytes: Uint8Array, name: string, id: string) =>
  call<Source>("import", { bytes, name, id }, undefined, [
    bytes.buffer as ArrayBuffer,
  ]).then((source) => {
    registered.set(source.id, source);
    return source;
  });
export const loadSample = (calibration = false) =>
  call<Source>("sample", { calibration }).then((source) => {
    registered.set(source.id, source);
    return source;
  });
export const generate = (
  request: Omit<ExportRequest, "sources">,
  progress?: (n: number) => void,
) => call<Uint8Array>("export", { request }, progress);
export async function cancelAndRestore(sources: Source[]) {
  worker?.terminate();
  worker = undefined;
  for (const task of pending.values())
    task.reject(new Error("Cancelled. Your edits have been kept."));
  pending.clear();
  registered.clear();
  await call("sync", { sources });
  for (const source of sources) registered.set(source.id, source);
}
