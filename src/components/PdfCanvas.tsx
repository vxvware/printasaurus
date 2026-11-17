import { useEffect, useRef, useState } from "react";
import { acquireDocument } from "../pdf-viewer";
import { FULL_CROP, type Crop, type Source } from "../core/types";
import { rotation } from "../core/geometry";

type Props = {
  source: Pick<Source, "id" | "bytes">;
  pageIndex: number;
  width?: number;
  crop?: Crop;
  turn?: number;
  label?: string;
  onReady?: () => void;
};
export function PdfCanvas({
  source,
  pageIndex,
  width = 500,
  crop = FULL_CROP,
  turn = 0,
  label = "PDF page preview",
  onReady,
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null),
    host = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false),
    [error, setError] = useState(""),
    [ready, setReady] = useState(false);
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { rootMargin: "100px" },
    );
    if (host.current) observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!visible) return;
    let cancelled = false,
      task: { cancel: () => void } | undefined;
    const handle = acquireDocument(source);
    setError("");
    setReady(false);
    void (async () => {
      const doc = await handle.promise,
        page = await doc.getPage(pageIndex + 1);
      if (cancelled || !ref.current) return;
      const base = page.getViewport({ scale: 1 });
      const cw = base.width * (crop.right - crop.left),
        ch = base.height * (crop.bottom - crop.top),
        angle = rotation(turn);
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const scale = Math.min(
        (width * pixelRatio) / (angle % 180 ? ch : cw),
        Math.sqrt(6_000_000 / (base.width * base.height)),
      );
      const viewport = page.getViewport({ scale });
      const buffer = document.createElement("canvas");
      buffer.width = Math.ceil(viewport.width);
      buffer.height = Math.ceil(viewport.height);
      const render = page.render({ canvas: buffer, viewport });
      task = render;
      await render.promise;
      if (cancelled || !ref.current) return;
      const canvas = ref.current,
        ctx = canvas.getContext("2d")!;
      const croppedW = cw * scale,
        croppedH = ch * scale;
      canvas.width = Math.max(1, Math.round(angle % 180 ? croppedH : croppedW));
      canvas.height = Math.max(
        1,
        Math.round(angle % 180 ? croppedW : croppedH),
      );
      canvas.style.width = `${width}px`;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((angle * Math.PI) / 180);
      ctx.drawImage(
        buffer,
        crop.left * viewport.width,
        crop.top * viewport.height,
        croppedW,
        croppedH,
        -croppedW / 2,
        -croppedH / 2,
        croppedW,
        croppedH,
      );
      buffer.width = 0;
      buffer.height = 0;
      setReady(true);
      readyRef.current?.();
    })().catch((e) => {
      if (!cancelled && e?.name !== "RenderingCancelledException")
        setError("Preview unavailable. Try reimporting this PDF.");
    });
    return () => {
      cancelled = true;
      task?.cancel();
      handle.release();
    };
  }, [
    visible,
    source.id,
    source.bytes,
    pageIndex,
    width,
    crop.left,
    crop.top,
    crop.right,
    crop.bottom,
    turn,
  ]);
  return (
    <div
      ref={host}
      className="pdf-canvas"
      style={{ width, maxWidth: "100%" }}
      data-ready={ready}
    >
      <canvas ref={ref} aria-label={label} role="img" />
      {visible && !ready && !error && (
        <span className="canvas-loading">Rendering preview…</span>
      )}
      {error && <span className="canvas-error">{error}</span>}
    </div>
  );
}
