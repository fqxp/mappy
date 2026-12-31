import { describe, expect, it } from 'vitest';
import type { StyleSpecification } from '../map/types';
import { hairlineDevicePx, hairlines, scaleStyle, scaleValue, thinLines } from './detail';
import { exportSize, planTiles, renderRatio } from './layout';

describe('detail', () => {
  it('takes zoom curves from the normal zoom, then scales them', () => {
    expect(scaleValue(2, 4)).toBe(8);
    // Two levels more detail: zoom stops move up by 2, sizes ×4.
    expect(scaleValue(['interpolate', ['exponential', 1.5], ['zoom'], 10, 1, 16, 8], 4)).toEqual([
      'interpolate',
      ['exponential', 1.5],
      ['zoom'],
      12,
      4,
      18,
      32,
    ]);
    expect(scaleValue(['step', ['zoom'], 1, 12, 3], 2)).toEqual(['step', ['zoom'], 2, 13, 6]);
    // Curves over data, not zoom, keep their stops.
    expect(scaleValue(['interpolate', ['linear'], ['get', 'r'], 1, 1, 5, 5], 2)).toEqual([
      'interpolate',
      ['linear'],
      ['get', 'r'],
      1,
      2,
      5,
      10,
    ]);
    expect(scaleValue(['get', 'w'], 2)).toEqual(['*', ['get', 'w'], 2]);
    expect(
      scaleValue(
        {
          base: 1.4,
          stops: [
            [10, 1],
            [16, 4],
          ],
        },
        0.5,
      ),
    ).toEqual({
      base: 1.4,
      stops: [
        [9, 0.5],
        [15, 2],
      ],
    });
  });

  it('keeps a road exactly as wide in print as at normal detail', () => {
    const width = ['interpolate', ['exponential', 1.2], ['zoom'], 12, 1, 18, 20];
    const scaled = scaleValue(width, 4) as number[];
    // At normal zoom 14 the road is w; at zoom 16 the scaled curve gives 4w render px = w printed.
    const at = (curve: (number | unknown)[], z: number) => {
      const [z0, v0, z1, v1] = curve.slice(3, 7) as number[];
      const t = (1.2 ** (z - (z0 as number)) - 1) / (1.2 ** ((z1 as number) - (z0 as number)) - 1);
      return (v0 as number) + t * ((v1 as number) - (v0 as number));
    };
    expect(at(scaled, 16) / 4).toBeCloseTo(at(width, 14), 9);
  });

  it('scales only pixel sizes in a style', () => {
    const style = {
      version: 8,
      sources: {},
      layers: [
        {
          id: 'road',
          type: 'line',
          source: 's',
          paint: { 'line-width': 2, 'line-color': '#fff', 'line-dasharray': [2, 1] },
        },
        {
          id: 'label',
          type: 'symbol',
          source: 's',
          layout: { 'text-size': 12, 'text-font': ['a'] },
        },
      ],
    } as unknown as StyleSpecification;
    const out = scaleStyle(style, 2);
    expect(out.layers[0]).toMatchObject({
      paint: { 'line-width': 4, 'line-color': '#fff', 'line-dasharray': [2, 1] },
    });
    expect(out.layers[1]).toMatchObject({ layout: { 'text-size': 24, 'text-font': ['a'] } });
  });

  it('renders more detail with fewer px per CSS px, in whole-pixel tiles', () => {
    const cut = { center: [0, 0] as [number, number], w: 0.001, h: 0.001, bearing: 0 };
    const size = exportSize(cut, 210, 'mm', 300);
    expect(renderRatio(size, 2)).toEqual({ num: 300, den: 384 });
    const plan = planTiles(size, 2);
    expect(plan.pixelRatio).toBeCloseTo(300 / 384);
    expect(Number.isInteger((plan.rows[0]?.tiles[0]?.cssW ?? 0) * plan.pixelRatio)).toBe(true);
    // A centred region only covers that region.
    const region = { x: 1000, y: 1000, width: 300, height: 200 };
    const part = planTiles(size, 0, region);
    expect(part.rows).toHaveLength(1);
    expect(part.rows[0]).toMatchObject({ y: 1000, height: 200 });
    expect(part.rows[0]?.tiles[0]).toMatchObject({ x: 1000 });
  });

  it('draws non-street lines 1 px wide for more detail, streets as before', () => {
    const style = {
      version: 8,
      sources: {},
      layers: [
        {
          id: 'road',
          type: 'line',
          source: 's',
          'source-layer': 'transportation',
          paint: { 'line-width': 6, 'line-gap-width': 2 },
        },
        {
          id: 'border',
          type: 'line',
          source: 's',
          'source-layer': 'boundary',
          paint: {
            'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1, 10, 3, 14, 5],
            'line-dasharray': [2, 1],
          },
        },
        { id: 'water', type: 'fill', source: 's', 'source-layer': 'water' },
      ],
    } as unknown as StyleSpecification;
    const out = thinLines(style);
    expect(out.layers[0]).toEqual(style.layers[0]);
    expect(out.layers[1]).toMatchObject({ paint: { 'line-width': 1, 'line-dasharray': [6, 3] } });
    expect(out.layers[2]).toEqual(style.layers[2]);
  });

  it('draws flagged lines exactly one device pixel wide, dashes kept on paper', () => {
    const style = {
      version: 8,
      sources: {},
      layers: [
        {
          id: 'outline',
          type: 'line',
          source: 's',
          metadata: { 'mappy:hairline': true },
          paint: { 'line-width': 4, 'line-dasharray': [2, 1] },
        },
        { id: 'road', type: 'line', source: 's', paint: { 'line-width': 4 } },
      ],
    } as unknown as StyleSpecification;
    // 600 dpi with "Much more": render ratio 600 / 384, so 1 device px is 0.64 render px.
    const out = hairlines(style, 384 / 600);
    expect(out.layers[0]).toMatchObject({
      paint: { 'line-width': 0.64, 'line-dasharray': [12.5, 6.25] },
    });
    expect(out.layers[1]).toEqual(style.layers[1]);
  });

  it('makes hairlines 0.1 mm, at least one pixel', () => {
    expect(hairlineDevicePx(600)).toBeCloseTo(2.36, 2);
    expect(hairlineDevicePx(1200)).toBeCloseTo(4.72, 2);
    expect(hairlineDevicePx(150)).toBe(1);
  });
});
