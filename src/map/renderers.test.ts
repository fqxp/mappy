import { describe, expect, it } from 'vitest';
import { calmStyle, DEFAULT_RENDERER, findRenderer, outlineStyle, renderers } from './renderers';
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

describe('outlineStyle', () => {
  it('draws everything as 1 px black lines and black labels, without fills or colours', () => {
    const style = {
      version: 8,
      sources: {},
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#eee' } },
        {
          id: 'water',
          type: 'fill',
          source: 's',
          'source-layer': 'water',
          filter: ['==', 'x', 1],
          paint: { 'fill-color': '#abc' },
        },
        { id: 'park', type: 'fill', source: 's', 'source-layer': 'park', paint: {} },
        {
          id: 'road',
          type: 'line',
          source: 's',
          'source-layer': 'transportation',
          paint: { 'line-color': '#fff', 'line-width': 8, 'line-gap-width': 2 },
        },
        { id: 'buildings3d', type: 'fill-extrusion', source: 's', 'source-layer': 'building' },
        {
          id: 'label',
          type: 'symbol',
          source: 's',
          'source-layer': 'place',
          layout: { 'text-field': '{name}', 'icon-image': 'dot' },
          paint: { 'text-color': '#c00' },
        },
        {
          id: 'icons',
          type: 'symbol',
          source: 's',
          'source-layer': 'poi',
          layout: { 'icon-image': 'x' },
        },
      ],
    } as unknown as StyleSpecification;
    const out = outlineStyle(style);
    expect(out.layers.map((l) => [l.id, l.type])).toEqual([
      ['bg', 'background'],
      ['water', 'line'],
      ['park', 'line'],
      ['road', 'line'],
      ['label', 'symbol'],
    ]);
    expect(out.layers[4]).toMatchObject({
      layout: { 'text-field': '{name}' },
      paint: { 'text-color': '#000000' },
    });
    expect(out.layers[4]?.layout).not.toHaveProperty('icon-image');
    expect(out.layers.some((l) => l.type === 'fill')).toBe(false);
    expect(out.layers[1]).toMatchObject({
      filter: ['==', 'x', 1],
      'source-layer': 'water',
      paint: { 'line-width': 1, 'line-color': '#000000' },
    });
    expect(out.layers[3]).toEqual(
      expect.objectContaining({ paint: { 'line-color': '#000000', 'line-width': 1 } }),
    );
  });
});
