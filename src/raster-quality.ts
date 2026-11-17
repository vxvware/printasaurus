import { acquireDocument, pdfjs } from "./pdf-viewer";
import type { PageInfo, Source } from "./core/types";

type Matrix = [number, number, number, number, number, number];
const identity = (): Matrix => [1, 0, 0, 1, 0, 0];
function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}
// Estimate only straightforward raster-dominant pages. Complex image groups and
// tiled scans are left unclassified rather than assigned misleading resolution.
export async function scanResolution(
  source: Source,
  pageIndex: number,
  info: PageInfo,
): Promise<number | null> {
  const handle = acquireDocument(source);
  try {
    const page = await (await handle.promise).getPage(pageIndex + 1),
      operators = await page.getOperatorList();
    const stack: Matrix[] = [];
    let ctm = identity(),
      best: number | null = null;
    const area = (info.box[2] - info.box[0]) * (info.box[3] - info.box[1]);
    const ops = pdfjs.OPS;
    for (let i = 0; i < operators.fnArray.length; i++) {
      const fn = operators.fnArray[i],
        args = operators.argsArray[i];
      if (fn === ops.save) stack.push([...ctm]);
      else if (fn === ops.restore) ctm = stack.pop() ?? identity();
      else if (fn === ops.transform) ctm = multiply(ctm, args as Matrix);
      else if (fn === ops.paintFormXObjectBegin) {
        stack.push([...ctm]);
        if (args[0]) ctm = multiply(ctm, args[0]);
      } else if (fn === ops.paintFormXObjectEnd)
        ctm = stack.pop() ?? identity();
      else if (
        fn === ops.paintImageXObject ||
        fn === ops.paintInlineImageXObject
      ) {
        const w = fn === ops.paintImageXObject ? args[1] : args[0].width,
          h = fn === ops.paintImageXObject ? args[2] : args[0].height;
        const physicalW = Math.hypot(ctm[0], ctm[1]),
          physicalH = Math.hypot(ctm[2], ctm[3]);
        if (w > 0 && h > 0 && physicalW * physicalH >= area * 0.6) {
          const pixelsPerUnit = Math.min(w / physicalW, h / physicalH);
          best = best === null ? pixelsPerUnit : Math.min(best, pixelsPerUnit);
        }
      }
    }
    return best;
  } finally {
    handle.release();
  }
}
