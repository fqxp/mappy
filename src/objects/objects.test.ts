import type { Geometry } from 'geojson';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hoverFeatures, objectFeatures, PREVIEW_COLOR } from '../map/objectLayers';
import { initialProjectState, useProject, visibleObjects } from '../state/project';
import { objectFromPlace } from './actions';
import { anchorOf, bbox, kindOfGeometry } from './geometry';
import { shownAs } from './model';
import { createNominatim, parsePlace } from './nominatim';

const square: Geometry = {
  type: 'Polygon',
  coordinates: [
    [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
      [0, 0],
    ],
  ],
};

describe('geometry', () => {
  it('maps geometry types to object kinds', () => {
    expect(kindOfGeometry({ type: 'Point', coordinates: [1, 2] })).toBe('point');
    expect(kindOfGeometry({ type: 'MultiLineString', coordinates: [] })).toBe('line');
    expect(kindOfGeometry(square)).toBe('area');
  });

  it('anchors areas at the centroid of the largest polygon', () => {
    const multi: Geometry = {
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [10, 10],
            [10.1, 10],
            [10.1, 10.1],
            [10, 10],
          ],
        ],
        square.coordinates as never,
      ],
    };
    const [x, y] = anchorOf(multi);
    expect(x).toBeCloseTo(1);
    expect(y).toBeCloseTo(1);
  });

  it('anchors lines in the middle and computes bounding boxes', () => {
    const line: Geometry = {
      type: 'LineString',
      coordinates: [
        [0, 0],
        [1, 0],
        [2, 0],
      ],
    };
    expect(anchorOf(line)).toEqual([1, 0]);
    expect(bbox(square)).toEqual([0, 0, 2, 2]);
  });
});

describe('nominatim', () => {
  it('parses places', () => {
    const p = parsePlace({
      osm_type: 'relation',
      osm_id: 55750,
      name: 'Tiergarten',
      display_name: 'Tiergarten, Mitte, Berlin',
      category: 'boundary',
      type: 'administrative',
      geojson: square,
    });
    expect(p).toMatchObject({
      osm: { type: 'R', id: 55750 },
      name: 'Tiergarten',
      category: 'administrative',
    });
    // Falls back to lat/lon when there is no outline, and to the display name for the name.
    const q = parsePlace({
      osm_type: 'node',
      osm_id: 1,
      display_name: 'Somewhere, X',
      lat: '1',
      lon: '2',
    });
    expect(q?.name).toBe('Somewhere');
    expect(q?.geometry).toEqual({ type: 'Point', coordinates: [2, 1] });
    expect(parsePlace({ error: 'Unable to geocode' })).toBeNull();
  });

  it('spaces requests at least a second apart and sends the right parameters', async () => {
    vi.useFakeTimers();
    const urls: string[] = [];
    const times: number[] = [];
    const fetcher = vi.fn(async (url: string) => {
      urls.push(url);
      times.push(Date.now());
      return new Response('[]', { status: 200 });
    });
    const api = createNominatim(fetcher);
    const a = api.search('Tiergarten', 'de');
    const b = api.search('Mitte', 'de');
    await vi.runAllTimersAsync();
    await Promise.all([a, b]);
    vi.useRealTimers();
    expect(urls).toHaveLength(2);
    expect((times[1] as number) - (times[0] as number)).toBeGreaterThanOrEqual(1100);
    const u = new URL(urls[0] as string);
    expect(u.pathname).toBe('/search');
    expect(u.searchParams.get('q')).toBe('Tiergarten');
    expect(u.searchParams.get('polygon_geojson')).toBe('1');
    expect(u.searchParams.get('accept-language')).toBe('de');
  });

  it('looks up saved objects in batches of 50', async () => {
    const urls: string[] = [];
    const api = createNominatim(
      async (url) => {
        urls.push(url);
        return new Response('[]', { status: 200 });
      },
      () => 1e12 + urls.length * 2000,
    );
    const refs = Array.from({ length: 51 }, (_, i) => ({ type: 'W' as const, id: i }));
    await api.lookup(refs, 'en');
    expect(urls).toHaveLength(2);
    expect(new URL(urls[0] as string).searchParams.get('osm_ids')?.split(',')).toHaveLength(50);
  });
});

describe('objects in the project', () => {
  beforeEach(() => useProject.setState(initialProjectState()));

  const place = {
    osm: { type: 'W' as const, id: 42 },
    name: 'City Park',
    displayName: 'City Park, Town',
    category: 'park',
    geometry: square,
  };

  it('creates an object with the name as label', () => {
    const o = objectFromPlace(place, 0);
    expect(o).toMatchObject({
      id: 'W42',
      kind: 'area',
      name: 'City Park',
      label: { text: 'City Park' },
    });
  });

  it('shows a new object from the current frame on, not in earlier frames', () => {
    const s = useProject.getState;
    s().addFrame();
    s().addFrame();
    s().selectFrame(1);
    s().addObject(objectFromPlace(place, 0));
    expect(s().frames.map((f) => f.hidden.includes('W42'))).toEqual([true, false, false]);
  });

  it('switches objects on and off per frame', () => {
    const s = useProject.getState;
    s().addObject(objectFromPlace(place, 0));
    s().addFrame();
    s().toggleHidden('W42');
    expect(visibleObjects(s(), s().frames[1] as never)).toHaveLength(0);
    expect(visibleObjects(s(), s().frames[0] as never)).toHaveLength(1);
    s().removeObject('W42');
    expect(s().objects).toHaveLength(0);
    expect(s().frames.every((f) => f.hidden.length === 0)).toBe(true);
  });

  it('turns areas and lines into styled GeoJSON, skipping points', () => {
    const area = objectFromPlace(place, 0);
    const point = objectFromPlace(
      { ...place, osm: { type: 'N', id: 1 }, geometry: { type: 'Point', coordinates: [0, 0] } },
      1,
    );
    const fc = objectFeatures([area, point], (id) =>
      id === 'W42' ? square : { type: 'Point', coordinates: [0, 0] },
    );
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0]?.properties).toMatchObject({
      id: 'W42',
      fill: area.style.fill,
      dash: false,
    });
  });
});

describe('hover features', () => {
  it('previews a search result in the preview colour', () => {
    const fc = hoverFeatures({ mode: 'preview', geometry: square });
    expect(fc.features[0]?.properties).toMatchObject({ mode: 'preview', color: PREVIEW_COLOR });
  });

  it('lightens an added area without drawing its border wider, and leaves points to the canvas', () => {
    const area = objectFromPlace(
      { osm: { type: 'W', id: 1 }, name: 'A', displayName: 'A', category: '', geometry: square },
      0,
    );
    const fc = hoverFeatures({ mode: 'object', object: area, geometry: square });
    expect(fc.features[0]?.properties).toMatchObject({ mode: 'object', width: 0 });
    const line = { ...area, kind: 'line' as const };
    expect(
      hoverFeatures({ mode: 'object', object: line, geometry: square }).features[0]?.properties,
    ).toMatchObject({ width: line.style.strokeWidth });
    const point = { ...area, kind: 'point' as const };
    expect(
      hoverFeatures({ mode: 'object', object: point, geometry: square }).features,
    ).toHaveLength(0);
    expect(hoverFeatures(null).features).toHaveLength(0);
  });
});

describe('showing areas as points', () => {
  const place = {
    osm: { type: 'W' as const, id: 7 },
    name: 'Kiosk',
    displayName: 'Kiosk',
    category: 'kiosk',
    geometry: square,
  };

  it('moves the object from the map layers to the point symbols', () => {
    const area = objectFromPlace(place, 0);
    const asPoint = { ...area, asPoint: true };
    expect(shownAs(area)).toBe('area');
    expect(shownAs(asPoint)).toBe('point');
    expect(objectFeatures([asPoint], () => square).features).toHaveLength(0);
    expect(
      hoverFeatures({ mode: 'object', object: asPoint, geometry: square }).features,
    ).toHaveLength(0);
  });

  it('is only for areas and lines', () => {
    expect(shownAs({ kind: 'label', asPoint: true })).toBe('label');
  });
});
