import { describe, expect, it } from 'vitest';
import type { StyleSpecification } from '../map/types';
import { scaleStyle, scaleValue } from './detail';
import { exportSize, planTiles, renderRatio } from './layout';

describe('detail', () => {
  it('scales numbers, zoom curves (outputs only) and other expressions', () => {
    expect(scaleValue(2, 2)).toBe(4);
    expect(scaleValue(['interpolate', ['exponential', 1.5], ['zoom'], 10, 1, 16, 8], 2)).toEqual([
      'interpolate',
      ['exponential', 1.5],
      ['zoom'],
      10,
      2,
      16,
      16,
    ]);
    expect(scaleValue(['step', ['zoom'], 1, 12, 3], 2)).toEqual(['step', ['zoom'], 2, 12, 6]);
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
        [10, 0.5],
        [16, 2],
      ],
    });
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
});
