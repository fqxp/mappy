/**
 * The cutout: the part of the map that gets exported. It is anchored to the map (not the screen),
 * so panning and zooming the view never changes it.
 *
 * Size is stored in Web Mercator units, where the whole world is 1 wide. That keeps the cutout's
 * shape identical at every zoom level and makes the export maths simple.
 */
export type LngLat = [number, number];

export type Cutout = {
  center: LngLat;
  /** Width and height in Web Mercator units (world width = 1). */
  w: number;
  h: number;
  /** Rotation in degrees, clockwise from north. The map is shown rotated so the cutout stays upright. */
  bearing: number;
};

export const RATIOS = ['free', '16:9', '4:3', '3:2', '1:1', 'a-landscape', 'a-portrait'] as const;
export type Ratio = (typeof RATIOS)[number];

export function ratioValue(ratio: Ratio): number | null {
  switch (ratio) {
    case 'free':
      return null;
    case 'a-landscape':
      return Math.SQRT2;
    case 'a-portrait':
      return Math.SQRT1_2;
    default: {
      const [a, b] = ratio.split(':').map(Number);
      return (a as number) / (b as number);
    }
  }
}

/** Applies a fixed ratio by adjusting the height, keeping width and center. */
export function withRatio(cut: Cutout, ratio: Ratio): Cutout {
  const r = ratioValue(ratio);
  return r ? { ...cut, h: cut.w / r } : cut;
}

/** MapLibre's world size in pixels at a zoom level (512 px tiles). */
export function worldSize(zoom: number): number {
  return 512 * 2 ** zoom;
}

const EARTH_CIRCUMFERENCE = 40_075_016.686;

/** Approximate ground size of the cutout in meters, measured at its center. */
export function groundSize(cut: Cutout): { w: number; h: number } {
  const perUnit = EARTH_CIRCUMFERENCE * Math.cos((cut.center[1] * Math.PI) / 180);
  return { w: cut.w * perUnit, h: cut.h * perUnit };
}

export type Point = { x: number; y: number };

/** The parts of a MapLibre map the cutout maths needs (screen px relative to the map container). */
export type Camera = {
  project: (ll: LngLat) => Point;
  unproject: (p: Point) => LngLat;
  getZoom: () => number;
};

export type ScreenRect = { cx: number; cy: number; w: number; h: number };

/** Where the cutout is on screen. The map's bearing equals the cutout's, so it is axis-aligned. */
export function screenRect(cam: Camera, cut: Cutout): ScreenRect {
  const c = cam.project(cut.center);
  const ws = worldSize(cam.getZoom());
  return { cx: c.x, cy: c.y, w: cut.w * ws, h: cut.h * ws };
}

export function moveBy(cam: Camera, cut: Cutout, dx: number, dy: number): Cutout {
  const c = cam.project(cut.center);
  return { ...cut, center: cam.unproject({ x: c.x + dx, y: c.y + dy }) };
}

export function scaleBy(cut: Cutout, factor: number): Cutout {
  return { ...cut, w: cut.w * factor, h: cut.h * factor };
}

export const MIN_SIZE_PX = 40;

/**
 * Resizes by dragging one corner while the opposite corner stays put.
 * `sx`/`sy` say which corner is dragged (-1 = left/top, 1 = right/bottom), `fixed` is the opposite
 * corner in screen px. With a fixed ratio the larger of the two dimensions wins.
 */
export function resizeFromCorner(
  cam: Camera,
  cut: Cutout,
  ratio: Ratio,
  fixed: Point,
  sx: 1 | -1,
  sy: 1 | -1,
  pointer: Point,
): Cutout {
  let w = Math.max(MIN_SIZE_PX, (pointer.x - fixed.x) * sx);
  let h = Math.max(MIN_SIZE_PX, (pointer.y - fixed.y) * sy);
  const r = ratioValue(ratio);
  if (r) {
    if (h * r > w) w = h * r;
    else h = w / r;
  }
  const ws = worldSize(cam.getZoom());
  const center = cam.unproject({ x: fixed.x + (sx * w) / 2, y: fixed.y + (sy * h) / 2 });
  return { ...cut, center, w: w / ws, h: h / ws };
}

/** The corner opposite to the dragged one, in screen px. */
export function oppositeCorner(rect: ScreenRect, sx: 1 | -1, sy: 1 | -1): Point {
  return { x: rect.cx - (sx * rect.w) / 2, y: rect.cy - (sy * rect.h) / 2 };
}

/** Zoom level at which the cutout fills `fill` of the given area. */
export function zoomToFit(cut: Cutout, areaW: number, areaH: number, fill = 0.8): number {
  return Math.log2(Math.min((fill * areaW) / (cut.w * 512), (fill * areaH) / (cut.h * 512)));
}

/** A cutout covering `fill` of the given area around the current view center. */
export function cutoutForView(
  center: LngLat,
  zoom: number,
  areaW: number,
  areaH: number,
  fill = 0.7,
): Cutout {
  const ws = worldSize(zoom);
  return { center, w: (fill * areaW) / ws, h: (fill * areaH) / ws, bearing: 0 };
}

export type Box = { left: number; top: number; width: number; height: number };

/** The largest box of the given ratio that fits inside `box`, centered in it. */
export function fitRatio(box: Box, ratio: Ratio): Box {
  const r = ratioValue(ratio);
  if (!r) return box;
  const width = Math.min(box.width, box.height * r);
  const height = width / r;
  return {
    left: box.left + (box.width - width) / 2,
    top: box.top + (box.height - height) / 2,
    width,
    height,
  };
}

/** A cutout covering a screen box (the map's bearing is the cutout's bearing). */
export function cutoutFromBox(cam: Camera, box: Box, bearing: number): Cutout {
  const ws = worldSize(cam.getZoom());
  const center = cam.unproject({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
  return { center, w: box.width / ws, h: box.height / ws, bearing };
}

/** Shrinks a box by `margin` (a fraction of its size) on each side. */
export function inset(box: Box, margin: number): Box {
  return {
    left: box.left + box.width * margin,
    top: box.top + box.height * margin,
    width: box.width * (1 - 2 * margin),
    height: box.height * (1 - 2 * margin),
  };
}

export type Visibility =
  | { kind: 'visible' }
  /** Larger than the screen: no corner handle can be reached. */
  | { kind: 'tooLarge' }
  /** Completely off screen; `angle` points from the screen center towards it (radians). */
  | { kind: 'offscreen'; angle: number };

export function visibility(rect: ScreenRect, width: number, height: number): Visibility {
  const left = rect.cx - rect.w / 2;
  const right = rect.cx + rect.w / 2;
  const top = rect.cy - rect.h / 2;
  const bottom = rect.cy + rect.h / 2;
  if (right < 0 || left > width || bottom < 0 || top > height) {
    return { kind: 'offscreen', angle: Math.atan2(rect.cy - height / 2, rect.cx - width / 2) };
  }
  const inside = (x: number, y: number) => x >= 0 && x <= width && y >= 0 && y <= height;
  const anyCorner =
    inside(left, top) || inside(right, top) || inside(left, bottom) || inside(right, bottom);
  return anyCorner ? { kind: 'visible' } : { kind: 'tooLarge' };
}
