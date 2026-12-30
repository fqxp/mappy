import { describe, expect, it } from 'vitest';
import { calmStyle, DEFAULT_RENDERER, findRenderer, renderers } from './renderers';
import type { StyleSpecification } from './types';

describe('renderers', () => {
  it('have unique ids and a credit each', () => {
    const ids = renderers.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of renderers) expect(r.credit.length).toBeGreaterThan(10);
  });

  it('credit OpenStreetMap wherever its data is used', () => {
    for (const r of renderers.filter((x) => x.group !== 'basemapde')) {
      expect(r.credit).toContain('© OpenStreetMap contributors');
    }
  });

  it('fall back to the default for unknown ids', () => {
    expect(findRenderer('nope').id).toBe(DEFAULT_RENDERER);
  });

  it('load OpenFreeMap and basemap.de styles by URL', async () => {
    expect(await findRenderer('ofm-liberty').load('en')).toBe(
      'https://tiles.openfreemap.org/styles/liberty',
    );
    expect(await findRenderer('bm-bm_web_col').load('de')).toMatch(/bm_web_col\.json$/);
  });
});

describe('calmStyle', () => {
  it('drops POIs and tones down labels', () => {
    const style = {
      version: 8,
      sources: {},
      layers: [
        { id: 'bg', type: 'background' },
        { id: 'poi', type: 'symbol', source: 's', 'source-layer': 'poi' },
        { id: 'label', type: 'symbol', source: 's', 'source-layer': 'place', paint: {} },
      ],
    } as unknown as StyleSpecification;
    const out = calmStyle(style);
    expect(out.layers.map((l) => l.id)).toEqual(['bg', 'label']);
    expect(out.layers[1]).toMatchObject({ paint: { 'text-color': '#7d7d78' } });
  });
});
