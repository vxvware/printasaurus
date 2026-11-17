import { useRef, useState, type PointerEvent } from "react";
import type { Crop, Source } from "../core/types";
import { PdfCanvas } from "./PdfCanvas";

type Handle = "draw" | "move" | "nw" | "ne" | "sw" | "se";
export function CropEditor({
  source,
  pageIndex,
  crop,
  onChange,
  zoom,
}: {
  source: Source;
  pageIndex: number;
  crop: Crop;
  onChange: (crop: Crop) => void;
  zoom: number;
}) {
  const overlay = useRef<HTMLDivElement>(null),
    drag = useRef<{ x: number; y: number; crop: Crop; mode: Handle } | null>(
      null,
    );
  const [ready, setReady] = useState(false);
  const info = source.pages[pageIndex];
  const width = Math.min(510, (640 * info.width) / info.height) * zoom;
  const point = (event: PointerEvent) => {
    const box = overlay.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)),
      y: Math.max(0, Math.min(1, (event.clientY - box.top) / box.height)),
    };
  };
  const down = (event: PointerEvent, mode: Handle) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    overlay.current?.setPointerCapture(event.pointerId);
    drag.current = { ...point(event), crop: { ...crop }, mode };
  };
  const move = (event: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = point(event),
      dx = p.x - d.x,
      dy = p.y - d.y,
      next = { ...d.crop };
    if (d.mode === "draw") {
      next.left = Math.min(d.x, p.x);
      next.right = Math.max(d.x, p.x);
      next.top = Math.min(d.y, p.y);
      next.bottom = Math.max(d.y, p.y);
    } else if (d.mode === "move") {
      const mx = Math.max(-d.crop.left, Math.min(1 - d.crop.right, dx)),
        my = Math.max(-d.crop.top, Math.min(1 - d.crop.bottom, dy));
      next.left += mx;
      next.right += mx;
      next.top += my;
      next.bottom += my;
    } else {
      if (d.mode.includes("w")) next.left = Math.min(p.x, next.right - 0.01);
      if (d.mode.includes("e")) next.right = Math.max(p.x, next.left + 0.01);
      if (d.mode.includes("n")) next.top = Math.min(p.y, next.bottom - 0.01);
      if (d.mode.includes("s")) next.bottom = Math.max(p.y, next.top + 0.01);
    }
    if (next.right - next.left >= 0.01 && next.bottom - next.top >= 0.01)
      onChange(next);
  };
  return (
    <div
      className="crop-paper"
      style={{ width, aspectRatio: `${info.width} / ${info.height}` }}
    >
      <PdfCanvas
        source={source}
        pageIndex={pageIndex}
        width={width}
        onReady={() => setReady(true)}
      />
      {ready && (
        <div
          ref={overlay}
          className="crop-overlay"
          data-testid="crop-overlay"
          onPointerDown={(e) => down(e, "draw")}
          onPointerMove={move}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
        >
          <div
            className="crop-selection"
            data-testid="crop-selection"
            style={{
              left: `${crop.left * 100}%`,
              top: `${crop.top * 100}%`,
              width: `${(crop.right - crop.left) * 100}%`,
              height: `${(crop.bottom - crop.top) * 100}%`,
            }}
            onPointerDown={(e) =>
              down(
                e,
                (crop.left === 0 &&
                  crop.top === 0 &&
                  crop.right === 1 &&
                  crop.bottom === 1) ||
                  e.shiftKey
                  ? "draw"
                  : "move",
              )
            }
          >
            <span className="crop-tag">KEEP THIS AREA</span>
            {(["nw", "ne", "sw", "se"] as const).map((handle) => (
              <span
                key={handle}
                className={`crop-handle ${handle}`}
                onPointerDown={(e) => down(e, handle)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
