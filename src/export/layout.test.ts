import { describe, expect, it } from 'vitest';
import type { Cutout } from '../map/cutout';
import {
  exportSize,
  exportZoom,
  fitToPaper,
  fromWorld,
  imageProjector,
  imageUnprojector,
  planTiles,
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

  it('fits a cutout on paper, turning it when that is larger', () => {
    // 2:1 on A4 (210 × 297, 10 mm margin): landscape 277 wide fits 190 × 2 = 380 → 277.
    expect(fitToPaper(2, 'a4')).toBeCloseTo(277);
    // 1:2 on A4: portrait, width limited by height 277 / 2.
    expect(fitToPaper(0.5, 'a4')).toBeCloseTo(138.5);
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
