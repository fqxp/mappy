import { describe, expect, it } from 'vitest';
import {
  type Camera,
  type Cutout,
  cutoutFromBox,
  fitRatio,
  groundSize,
  inset,
  MIN_SIZE_PX,
  moveBy,
  oppositeCorner,
  ratioValue,
  resizeFromCorner,
  scaleBy,
  screenRect,
  visibility,
  withRatio,
  worldSize,
  zoomToFit,
} from './cutout';

// A flat test camera: 1 degree = 100 px, y grows downwards, zoom chosen so worldSize = 51200.
const ZOOM = Math.log2(100);
const cam: Camera = {
  project: ([lng, lat]) => ({ x: lng * 100, y: -lat * 100 }),
  unproject: ({ x, y }) => [x / 100, -y / 100],
  getZoom: () => ZOOM,
};
const WS = worldSize(ZOOM); // 51200 px

const cut: Cutout = { center: [1, -1], w: 200 / WS, h: 100 / WS, bearing: 0 };

describe('ratios', () => {
  it('knows the fixed ratios', () => {
    expect(ratioValue('free')).toBeNull();
    expect(ratioValue('16:9')).toBeCloseTo(16 / 9);
    expect(ratioValue('a-landscape')).toBeCloseTo(Math.SQRT2);
    expect(ratioValue('a-portrait')).toBeCloseTo(1 / Math.SQRT2);
  });

  it('applies a ratio by changing the height', () => {
    const c = withRatio(cut, '1:1');
    expect(c.w).toBe(cut.w);
    expect(c.h).toBeCloseTo(cut.w);
    expect(withRatio(cut, 'free')).toBe(cut);
  });
});

describe('screen geometry', () => {
  it('projects the cutout to a screen rectangle', () => {
    const r = screenRect(cam, cut);
    expect(r).toMatchObject({ cx: 100, cy: 100 });
    expect(r.w).toBeCloseTo(200);
    expect(r.h).toBeCloseTo(100);
  });

  it('moves by screen pixels', () => {
    const c = moveBy(cam, cut, 50, -20);
    expect(c.center[0]).toBeCloseTo(1.5);
    expect(c.center[1]).toBeCloseTo(-0.8);
    expect(c.w).toBe(cut.w);
  });

  it('scales around the center', () => {
    const c = scaleBy(cut, 2);
    expect(c.center).toEqual(cut.center);
    expect(c.w).toBeCloseTo(cut.w * 2);
  });
});

describe('resizeFromCorner', () => {
  const rect = screenRect(cam, cut); // x 0..200, y 50..150

  it('keeps the opposite corner fixed (free ratio)', () => {
    // drag the bottom-right corner from (200,150) to (300,250)
    const fixed = oppositeCorner(rect, 1, 1);
    expect(fixed.x).toBeCloseTo(0);
    expect(fixed.y).toBeCloseTo(50);
    const c = resizeFromCorner(cam, cut, 'free', fixed, 1, 1, { x: 300, y: 250 });
    const r = screenRect(cam, c);
    expect(r.cx - r.w / 2).toBeCloseTo(0); // left edge unchanged
    expect(r.cy - r.h / 2).toBeCloseTo(50); // top edge unchanged
    expect(r.w).toBeCloseTo(300);
    expect(r.h).toBeCloseTo(200);
  });

  it('works from the top-left corner too', () => {
    const fixed = oppositeCorner(rect, -1, -1); // bottom-right (200,150)
    const c = resizeFromCorner(cam, cut, 'free', fixed, -1, -1, { x: 100, y: 120 });
    const r = screenRect(cam, c);
    expect(r.cx + r.w / 2).toBeCloseTo(200);
    expect(r.cy + r.h / 2).toBeCloseTo(150);
    expect(r.w).toBeCloseTo(100);
    expect(r.h).toBeCloseTo(MIN_SIZE_PX); // 30 px requested, clamped
  });

  it('keeps a fixed ratio, the larger dimension wins', () => {
    const fixed = oppositeCorner(rect, 1, 1);
    const c = resizeFromCorner(cam, cut, '1:1', fixed, 1, 1, { x: 100, y: 350 });
    const r = screenRect(cam, c);
    expect(r.w).toBeCloseTo(300);
    expect(r.h).toBeCloseTo(300);
    expect(r.cx - r.w / 2).toBeCloseTo(0);
  });
});

describe('fitting and sizes', () => {
  it('finds the zoom that fills the area', () => {
    const z = zoomToFit(cut, 1000, 1000, 0.8);
    expect(cut.w * worldSize(z)).toBeCloseTo(800);
  });

  it('gives the ground size in meters', () => {
    const c: Cutout = { center: [0, 0], w: 0.001, h: 0.0005, bearing: 0 };
    expect(groundSize(c).w).toBeCloseTo(40_075, 0);
    expect(groundSize({ ...c, center: [0, 60] }).w).toBeCloseTo(20_037.5, 0);
  });
});

describe('boxes', () => {
  const box = { left: 0, top: 0, width: 400, height: 200 };

  it('fits a fixed ratio inside, centered', () => {
    expect(fitRatio(box, 'free')).toBe(box);
    expect(fitRatio(box, '1:1')).toEqual({ left: 100, top: 0, width: 200, height: 200 });
  });

  it('insets by a fraction', () => {
    expect(inset(box, 0.1)).toEqual({ left: 40, top: 20, width: 320, height: 160 });
  });

  it('turns a screen box into a cutout', () => {
    const c = cutoutFromBox(cam, { left: 0, top: 50, width: 200, height: 100 }, 7);
    expect(c.center[0]).toBeCloseTo(1);
    expect(c.center[1]).toBeCloseTo(-1);
    expect(c.w).toBeCloseTo(cut.w);
    expect(c.bearing).toBe(7);
  });
});

describe('visibility', () => {
  it('is visible while a corner is on screen', () => {
    expect(visibility({ cx: 100, cy: 100, w: 100, h: 100 }, 800, 600).kind).toBe('visible');
    expect(visibility({ cx: 0, cy: 0, w: 100, h: 100 }, 800, 600).kind).toBe('visible');
  });

  it('is too large when no corner can be reached', () => {
    expect(visibility({ cx: 400, cy: 300, w: 2000, h: 2000 }, 800, 600).kind).toBe('tooLarge');
  });

  it('points to an off-screen cutout', () => {
    const v = visibility({ cx: 2000, cy: 300, w: 100, h: 100 }, 800, 600);
    expect(v.kind).toBe('offscreen');
    if (v.kind === 'offscreen') expect(v.angle).toBeCloseTo(0);
    const up = visibility({ cx: 400, cy: -500, w: 100, h: 100 }, 800, 600);
    if (up.kind === 'offscreen') expect(up.angle).toBeCloseTo(-Math.PI / 2);
  });
});
