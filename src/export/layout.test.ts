import { describe, expect, it } from 'vitest';
import type { Cutout } from '../map/cutout';
import {
  exportSize,
  exportZoom,
  fromWorld,
  imageProjector,
  imageUnprojector,
  planTiles,
  sizeFor,
  toWorld,
} from './layout';

const cut: Cutout = { center: [13.4, 52.5], w: 0.001, h: 0.0005, bearing: 0 };

describe('export size', () => {
  it('turns a print width into pixels, with the height from the cutout', () => {
    expect(exportSize(cut, 254, 'mm', 300)).toEqual({
      width: 3000,
      height: 1500,
      dpi: 300,
      pixelRatio: 300 / 96,
    });
    expect(exportSize(cut, 2, 'in', 150)).toMatchObject({ width: 300, height: 150 });
    expect(exportSize(cut, 1920, 'px', 600)).toMatchObject({ width: 1920, height: 960 });
  });

  it('fits the cutout into the paper without margins', () => {
    // 2:1 on A4 landscape (297 × 210 mm) at 300 dpi: full width, 3508 × 1754 px.
    const choice = { target: 'a4l', printDpi: 300, width: 0, unit: 'mm', dpi: 0 } as const;
    expect(sizeFor(cut, choice)).toMatchObject({ width: 3508, height: 1754, dpi: 300 });
    // 2:1 on A4 portrait: width limited to the paper width, 2480 × 1240.
    expect(sizeFor(cut, { ...choice, target: 'a4p' })).toMatchObject({ width: 2480, height: 1240 });
    // A tall cutout on landscape paper is limited by the height.
    const tall = { ...cut, w: 0.0005, h: 0.001 };
    expect(sizeFor(tall, { ...choice, printDpi: 600 })).toMatchObject({
      width: 2480,
      height: 4960,
    });
  });

  it('fits presentations into 1920 × 1080', () => {
    const choice = { target: 'presentation', printDpi: 300, width: 0, unit: 'mm', dpi: 0 } as const;
    expect(sizeFor(cut, choice)).toMatchObject({ width: 1920, height: 960, dpi: 150 });
  });

  it('keeps lines at their printed size: zoom follows the CSS width, not the dpi', () => {
    const a = exportSize(cut, 200, 'mm', 150);
    const b = exportSize(cut, 200, 'mm', 600);
    expect(exportZoom(cut, a.width / a.pixelRatio)).toBeCloseTo(
      exportZoom(cut, b.width / b.pixelRatio),
      2,
    );
  });
});

describe('image projection', () => {
  it('round-trips through Web Mercator', () => {
    const [lng, lat] = fromWorld(toWorld([13.4, 52.5]));
    expect(lng).toBeCloseTo(13.4, 9);
    expect(lat).toBeCloseTo(52.5, 9);
  });

  it('puts the cutout center in the image center and east to the right', () => {
    const size = exportSize(cut, 1000, 'px', 96);
    const project = imageProjector(cut, size);
    expect(project(cut.center)).toEqual({ x: 500, y: 250 });
    expect(project([13.41, 52.5]).x).toBeGreaterThan(500);
  });

  it('turns with the bearing: at 90° east points up', () => {
    const turned = { ...cut, bearing: 90 };
    const size = exportSize(turned, 1000, 'px', 96);
    const p = imageProjector(turned, size)([13.41, 52.5]);
    expect(p.x).toBeCloseTo(500, 6);
    expect(p.y).toBeLessThan(250);
  });

  it('unprojects back to the same place', () => {
    const turned = { ...cut, bearing: 33 };
    const size = exportSize(turned, 800, 'px', 300);
    const p = imageProjector(turned, size)([13.402, 52.501]);
    const [lng, lat] = imageUnprojector(turned, size)(p);
    expect(lng).toBeCloseTo(13.402, 9);
    expect(lat).toBeCloseTo(52.501, 9);
  });
});

describe('tiles', () => {
  it('uses one tile when the image is small enough', () => {
    const plan = planTiles(exportSize(cut, 1000, 'px', 96));
    expect(plan.rows).toHaveLength(1);
    expect(plan.rows[0]?.tiles).toHaveLength(1);
  });

  it('covers a large image with whole-pixel tiles and strips', () => {
    const size = exportSize(cut, 420, 'mm', 600); // 9921 × 4961
    const plan = planTiles(size);
    expect(plan.tileW).toBeLessThanOrEqual(4096);
    expect(Number.isInteger(plan.tileW)).toBe(true);
    expect((plan.rows[0]?.tiles[0]?.cssW ?? 0) * size.pixelRatio).toBe(plan.tileW);
    const cols = plan.rows[0]?.tiles.length ?? 0;
    expect(cols * plan.tileW).toBeGreaterThanOrEqual(size.width);
    expect(plan.rows.reduce((n, r) => n + r.height, 0)).toBe(size.height);
    // Each strip canvas stays under the iOS limit.
    for (const r of plan.rows) expect(size.width * r.height).toBeLessThanOrEqual(16_000_000);
  });
});

describe('1200 dpi', () => {
  it('makes A3 about 278 MP, in strips small enough for phones', () => {
    const choice = { target: 'a3p', printDpi: 1200, width: 0, unit: 'mm', dpi: 0 } as const;
    const tall: Cutout = { center: [13.4, 52.5], w: 297, h: 420, bearing: 0 };
    const size = sizeFor(tall, choice);
    expect(size).toMatchObject({ width: 14031, height: 19842 });
    const plan = planTiles(size);
    for (const r of plan.rows) expect(size.width * r.height).toBeLessThanOrEqual(16_000_000);
    expect(Number.isInteger(plan.tileW)).toBe(true);
  });
});
