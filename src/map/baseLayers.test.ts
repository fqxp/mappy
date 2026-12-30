import { describe, expect, it } from 'vitest';
import { applyBaseToggles, classifyLayer, type LayerHost, snapshotVisibility } from './baseLayers';
import type { LayerSpecification } from './types';

const layers = [
  { id: 'water', type: 'fill', source: 's', 'source-layer': 'water' },
  {
    id: 'place',
    type: 'symbol',
    source: 's',
    'source-layer': 'place',
    layout: { 'text-field': '{name}' },
  },
  {
    id: 'poi',
    type: 'symbol',
    source: 's',
    'source-layer': 'poi',
    layout: { 'text-field': '{name}', 'icon-image': 'x' },
  },
  {
    id: 'icon-only',
    type: 'symbol',
    source: 's',
    'source-layer': 'Bauwerkspunkt',
    layout: { 'icon-image': 'x' },
  },
  {
    id: 'hidden-by-style',
    type: 'symbol',
    source: 's',
    'source-layer': 'place',
    layout: { 'text-field': '{name}', visibility: 'none' },
  },
] as LayerSpecification[];

function fakeMap(): LayerHost & { visibility: Record<string, string> } {
  const visibility: Record<string, string> = {};
  return {
    visibility,
    getStyle: () => ({ layers }),
    setLayoutProperty: (id, _name, value) => {
      visibility[id] = value;
    },
  };
}

describe('classifyLayer', () => {
  it('sorts symbol layers into names and POIs', () => {
    expect(classifyLayer(layers[0] as LayerSpecification)).toEqual({ names: false, pois: false });
    expect(classifyLayer(layers[1] as LayerSpecification)).toEqual({ names: true, pois: false });
    expect(classifyLayer(layers[2] as LayerSpecification)).toEqual({ names: true, pois: true });
    expect(classifyLayer(layers[3] as LayerSpecification)).toEqual({ names: false, pois: true });
  });
});

describe('applyBaseToggles', () => {
  const original = snapshotVisibility(layers);

  it('hides names and POIs independently', () => {
    const map = fakeMap();
    applyBaseToggles(map, { names: false, pois: true }, original);
    expect(map.visibility).toEqual({
      place: 'none',
      poi: 'none',
      'icon-only': 'visible',
      'hidden-by-style': 'none',
    });
    applyBaseToggles(map, { names: true, pois: false }, original);
    expect(map.visibility).toMatchObject({ place: 'visible', poi: 'none', 'icon-only': 'none' });
  });

  it('never shows a layer the style hides itself', () => {
    const map = fakeMap();
    applyBaseToggles(map, { names: true, pois: true }, original);
    expect(map.visibility['hidden-by-style']).toBe('none');
    expect(map.visibility.water).toBeUndefined();
  });
});
