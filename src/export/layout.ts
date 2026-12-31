import type { Cutout, LngLat } from '../map/cutout';

/**
 * Export maths. Styles and object sizes are designed in CSS pixels at 96 dpi, so an export is
 * rendered at its physical size in CSS px with `pixelRatio = dpi / 96`: lines and labels keep
 * their printed size at every dpi, and a higher dpi only adds detail.
 */

export const CSS_DPI = 96;
export const MM_PER_INCH = 25.4;

export type Unit = 'mm' | 'in' | 'px';

export const PRINT_DPIS = [300, 600, 1200] as const;
export type PrintDpi = (typeof PRINT_DPIS)[number];
/** Presentations: a fixed, common screen density, so lines and labels look as on screen. */
export const SCREEN_DPI = 150;

/** What the export is for. Print sizes and the presentation fit the map into their box. */
export const TARGETS = [
  'a5p',
  'a5l',
  'a4p',
  'a4l',
  'a3p',
  'a3l',
  'a2p',
  'a2l',
  'presentation',
  'custom',
] as const;
export type Target = (typeof TARGETS)[number];

/** Paper sizes in mm (width × height). */
export const PAPER_MM: Record<Exclude<Target, 'presentation' | 'custom'>, [number, number]> = {
  a5p: [148, 210],
  a5l: [210, 148],
  a4p: [210, 297],
  a4l: [297, 210],
  a3p: [297, 420],
  a3l: [420, 297],
  a2p: [420, 594],
  a2l: [594, 420],
};
export const PRESENTATION_PX: [number, number] = [1920, 1080];

export function isPrint(t: Target): t is keyof typeof PAPER_MM {
  return t in PAPER_MM;
}

export type ExportSize = {
  /** Output size in device pixels. */
  width: number;
  height: number;
  dpi: number;
  /** pixelRatio handed to MapLibre. */
  pixelRatio: number;
};

export function toInches(value: number, unit: Unit, dpi: number): number {
  if (unit === 'mm') return value / MM_PER_INCH;
  if (unit === 'in') return value;
  return value / dpi;
}

export function fromInches(inches: number, unit: Unit, dpi: number): number {
  if (unit === 'mm') return inches * MM_PER_INCH;
  if (unit === 'in') return inches;
  return inches * dpi;
}

/** Pixel size of an export of `width` (in `unit`), with the height taken from the cutout. */
export function exportSize(cut: Cutout, width: number, unit: Unit, dpi: number): ExportSize {
  const d = Math.max(1, Math.round(dpi));
  const w = Math.max(1, Math.round(toInches(width, unit, d) * d));
  const h = Math.max(1, Math.round((w * cut.h) / cut.w));
  return { width: w, height: h, dpi: d, pixelRatio: d / CSS_DPI };
}

/** The largest export of the cutout's shape that fits into `maxW` × `maxH` device px. */
export function fitSize(cut: Cutout, maxW: number, maxH: number, dpi: number): ExportSize {
  const r = cut.w / cut.h;
  const d = Math.max(1, Math.round(dpi));
  let w = Math.max(1, Math.floor(Math.min(maxW, maxH * r)));
  let h = Math.max(1, Math.round(w / r));
  if (h > maxH) {
    h = Math.floor(maxH);
    w = Math.max(1, Math.round(h * r));
  }
  return { width: w, height: h, dpi: d, pixelRatio: d / CSS_DPI };
}

export type SizeChoice = {
  target: Target;
  printDpi: PrintDpi;
  /** Custom size only. */
  width: number;
  unit: Unit;
  dpi: number;
};

/** The pixel size of an export of this cutout for the chosen target. */
export function sizeFor(cut: Cutout, c: SizeChoice): ExportSize {
  if (c.target === 'custom') return exportSize(cut, c.width, c.unit, c.dpi);
  if (c.target === 'presentation') return fitSize(cut, ...PRESENTATION_PX, SCREEN_DPI);
  const [wmm, hmm] = PAPER_MM[c.target];
  const px = (mm: number) => Math.round((mm / MM_PER_INCH) * c.printDpi);
  return fitSize(cut, px(wmm), px(hmm), c.printDpi);
}

/** Zoom at which the cutout is `cssWidth` CSS px wide (512 px world at zoom 0). */
export function exportZoom(cut: Cutout, cssWidth: number): number {
  return Math.log2(cssWidth / (cut.w * 512));
}

const R = 1 / (2 * Math.PI);

/** Web Mercator, world width 1. */
export function toWorld([lng, lat]: LngLat): { x: number; y: number } {
  const s = Math.sin((lat * Math.PI) / 180);
  return { x: lng / 360 + 0.5, y: 0.5 - R * 0.5 * Math.log((1 + s) / (1 - s)) };
}

export function fromWorld({ x, y }: { x: number; y: number }): LngLat {
  const lng = (x - 0.5) * 360;
  const lat = (Math.atan(Math.sinh((0.5 - y) * 2 * Math.PI)) * 180) / Math.PI;
  return [lng, lat];
}

/**
 * Projects a place into the export image (device px). The map is turned by the cutout's
 * bearing, like on screen: screen = rotate(-bearing) · (world − center).
 */
export function imageProjector(
  cut: Cutout,
  size: ExportSize,
): (ll: LngLat) => { x: number; y: number } {
  const c = toWorld(cut.center);
  const scale = size.width / cut.w; // device px per world unit
  const b = (-cut.bearing * Math.PI) / 180;
  const cos = Math.cos(b);
  const sin = Math.sin(b);
  return (ll) => {
    const p = toWorld(ll);
    const dx = (p.x - c.x) * scale;
    const dy = (p.y - c.y) * scale;
    return { x: size.width / 2 + dx * cos - dy * sin, y: size.height / 2 + dx * sin + dy * cos };
  };
}

/** The place shown at an image point (device px): the inverse of `imageProjector`. */
export function imageUnprojector(
  cut: Cutout,
  size: ExportSize,
): (p: { x: number; y: number }) => LngLat {
  const c = toWorld(cut.center);
  const scale = size.width / cut.w;
  const b = (cut.bearing * Math.PI) / 180;
  const cos = Math.cos(b);
  const sin = Math.sin(b);
  return ({ x, y }) => {
    const dx = (x - size.width / 2) / scale;
    const dy = (y - size.height / 2) / scale;
    return fromWorld({ x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos });
  };
}

export type Tile = {
  /** Top-left corner in the image, device px. */
  x: number;
  y: number;
  /** Map viewport in CSS px; times pixelRatio it is a whole number of device px. */
  cssW: number;
  cssH: number;
};

export type TilePlan = {
  /** Rows of tiles; each row is encoded as one strip of the PNG. */
  rows: { y: number; height: number; tiles: Tile[] }[];
  tileW: number;
  tileH: number;
  /** Pixel ratio of the render (see `renderRatio`). */
  pixelRatio: number;
};

/** Largest canvas side used for one render; MapLibre's own default limit, safe on most GPUs. */
export const MAX_TILE = 4096;
/** Pixel budget for one strip canvas; iOS refuses canvases above ~16.7 MP. */
export const MAX_STRIP_PIXELS = 16_000_000;

export type Region = { x: number; y: number; width: number; height: number };

export const fullRegion = (size: ExportSize): Region => ({
  x: 0,
  y: 0,
  width: size.width,
  height: size.height,
});

/**
 * The pixel ratio the map is rendered with: the print ratio (dpi / 96), divided by the detail
 * factor 2^detail (a higher zoom drawn with fewer pixels per CSS px). As a fraction, so tile
 * sizes can be chosen to be whole pixels.
 */
export function renderRatio(size: ExportSize, detail = 0): { num: number; den: number } {
  const up = 2 ** Math.max(0, detail);
  const down = 2 ** Math.max(0, -detail);
  return { num: size.dpi * down, den: CSS_DPI * up };
}

/** Smallest CSS step whose device size is a whole number at this ratio. */
function cssStep({ num, den }: { num: number; den: number }): number {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  return den / gcd(num, den);
}

/**
 * Splits a region of the image into tiles small enough for the GPU, grouped in horizontal strips
 * small enough for a 2D canvas. Tile sizes are whole device pixels, so tiles meet without seams.
 */
export function planTiles(
  size: ExportSize,
  detail = 0,
  region: Region = fullRegion(size),
  maxTile = MAX_TILE,
  maxStrip = MAX_STRIP_PIXELS,
): TilePlan {
  const ratio = renderRatio(size, detail);
  const step = cssStep(ratio);
  const pr = ratio.num / ratio.den;
  const fitSize = (devicePx: number, limit: number) => {
    const cssMax = Math.max(step, Math.floor(limit / pr / step) * step);
    const cssNeeded = Math.ceil(devicePx / pr / step) * step;
    return Math.min(cssMax, cssNeeded);
  };
  const cssW = fitSize(region.width, maxTile);
  const cssH = fitSize(
    region.height,
    Math.min(maxTile, Math.max(1, Math.floor(maxStrip / region.width))),
  );
  const tileW = Math.round(cssW * pr);
  const tileH = Math.round(cssH * pr);
  const rows: TilePlan['rows'] = [];
  const bottom = region.y + region.height;
  const right = region.x + region.width;
  for (let y = region.y; y < bottom; y += tileH) {
    const tiles: Tile[] = [];
    for (let x = region.x; x < right; x += tileW) tiles.push({ x, y, cssW, cssH });
    rows.push({ y, height: Math.min(tileH, bottom - y), tiles });
  }
  return { rows, tileW, tileH, pixelRatio: pr };
}
