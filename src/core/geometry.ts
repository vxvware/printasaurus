import type { Box, Crop, PageInfo, Settings } from "./types";

export const mm = (value: number) => (value * 72) / 25.4;
export const rotation = (value: number) => ((value % 360) + 360) % 360;
export function validateCrop(crop: Crop) {
  const { left, right, top, bottom } = crop;
  if (
    ![left, right, top, bottom].every(Number.isFinite) ||
    left < 0 ||
    top < 0 ||
    right > 1 ||
    bottom > 1 ||
    right - left < 0.005 ||
    bottom - top < 0.005
  )
    throw new Error("The crop must keep a non-empty area inside the page.");
}
// Coordinates are fractions of the upright source viewport (top-left origin).
// Source /Rotate is clockwise. PDF coordinates have a bottom-left origin.
export function uprightToPdf(
  u: number,
  v: number,
  info: PageInfo,
): [number, number] {
  const [x0, y0, x1, y1] = info.box,
    w = x1 - x0,
    h = y1 - y0;
  switch (rotation(info.rotation)) {
    case 0:
      return [x0 + u * w, y1 - v * h];
    case 90:
      return [x0 + v * w, y0 + u * h];
    case 180:
      return [x1 - u * w, y0 + v * h];
    case 270:
      return [x1 - v * w, y1 - u * h];
    default:
      throw new Error("Page rotation must be a multiple of 90 degrees.");
  }
}
export function pdfToUpright(
  x: number,
  y: number,
  info: PageInfo,
): [number, number] {
  const [x0, y0, x1, y1] = info.box,
    u = (x - x0) / (x1 - x0),
    v = (y - y0) / (y1 - y0);
  switch (rotation(info.rotation)) {
    case 0:
      return [u, 1 - v];
    case 90:
      return [v, u];
    case 180:
      return [1 - u, v];
    case 270:
      return [1 - v, 1 - u];
    default:
      throw new Error("Unsupported rotation.");
  }
}
export function cropBox(crop: Crop, info: PageInfo): Box {
  validateCrop(crop);
  const a = uprightToPdf(crop.left, crop.top, info),
    b = uprightToPdf(crop.right, crop.bottom, info);
  return [
    Math.min(a[0], b[0]),
    Math.min(a[1], b[1]),
    Math.max(a[0], b[0]),
    Math.max(a[1], b[1]),
  ];
}
export function paperSize(settings: Settings): [number, number] {
  const portrait: [number, number] =
    settings.paper === "a4" ? [mm(210), mm(297)] : [612, 792];
  return settings.mode === "onesided" ? portrait : [portrait[1], portrait[0]];
}
export type Rect = { x: number; y: number; width: number; height: number };
export function pageSlot(settings: Settings, slot: number): Rect {
  const [w, h] = paperSize(settings),
    m = mm(settings.margin),
    g = mm(settings.gutter);
  const rect =
    settings.mode === "onesided"
      ? { x: m, y: m, width: w - m * 2, height: h - m * 2 }
      : {
          x: slot === 0 ? m : w / 2 + g,
          y: m,
          width: w / 2 - m - g,
          height: h - m * 2,
        };
  if (
    ![m, g].every(Number.isFinite) ||
    m < 0 ||
    g < 0 ||
    rect.width <= 0 ||
    rect.height <= 0
  )
    throw new Error("The print margins leave no room for the page.");
  return rect;
}
export function placement(box: Box, angle: number, slot: Rect, fill = false) {
  const w = box[2] - box[0],
    h = box[3] - box[1],
    r = rotation(angle);
  const uprightW = r % 180 ? h : w,
    uprightH = r % 180 ? w : h;
  const scale = (fill ? Math.max : Math.min)(
    slot.width / uprightW,
    slot.height / uprightH,
  );
  const left = slot.x + (slot.width - uprightW * scale) / 2,
    bottom = slot.y + (slot.height - uprightH * scale) / 2;
  const x = left + (r === 180 ? w * scale : r === 270 ? h * scale : 0);
  const y = bottom + (r === 90 ? w * scale : r === 180 ? h * scale : 0);
  return {
    x,
    y,
    width: w * scale,
    height: h * scale,
    rotation: -r,
    scale,
    uprightW: uprightW * scale,
    uprightH: uprightH * scale,
  };
}
