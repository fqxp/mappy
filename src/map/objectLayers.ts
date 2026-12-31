import type { Feature, FeatureCollection, Geometry } from 'geojson';
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl';
import { type MapObject, shownAs } from '../objects/model';

export const OBJECT_SOURCE = 'mappy-objects';
export const FILL_LAYER = 'mappy-fill';
export const LINE_LAYER = 'mappy-line';
export const DASH_LAYER = 'mappy-line-dash';
export const OBJECT_LAYERS = [FILL_LAYER, LINE_LAYER, DASH_LAYER];

export const HOVER_SOURCE = 'mappy-hover';
const HOVER_FILL = 'mappy-hover-fill';
const HOVER_LINE = 'mappy-hover-line';
const HOVER_POINT = 'mappy-hover-point';
/** Colour for previewing a search result before it is added. */
export const PREVIEW_COLOR = '#f59e0b';

/** Areas and lines as GeoJSON with their style in the properties. Points are drawn on the canvas. */
export function objectFeatures(
  objects: MapObject[],
  geometryOf: (id: string) => Geometry | undefined,
): FeatureCollection {
  const features: Feature[] = [];
  for (const o of objects) {
    const kind = shownAs(o);
    if (kind !== 'area' && kind !== 'line') continue;
    const geometry = geometryOf(o.id);
    if (!geometry || geometry.type === 'Point' || geometry.type === 'MultiPoint') continue;
    const s = o.style;
    features.push({
      type: 'Feature',
      geometry,
      properties: {
        id: o.id,
        fill: s.fill,
        fillOpacity: o.kind === 'area' ? s.fillOpacity : 0,
        stroke: s.stroke,
        strokeOpacity: s.strokeOpacity,
        strokeWidth: s.strokeWidth,
        dash: s.dash,
      },
    });
  }
  return { type: 'FeatureCollection', features };
}

/** Adds our source and layers on top of the base style (again after every style change). */
export function ensureObjectLayers(map: MlMap): void {
  if (!map.getSource(OBJECT_SOURCE)) {
    map.addSource(OBJECT_SOURCE, {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    });
  }
  if (!map.getLayer(FILL_LAYER)) {
    map.addLayer({
      id: FILL_LAYER,
      type: 'fill',
      source: OBJECT_SOURCE,
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: { 'fill-color': ['get', 'fill'], 'fill-opacity': ['get', 'fillOpacity'] },
    });
  }
  const linePaint = () => ({
    'line-color': ['get', 'stroke'] as ['get', string],
    'line-opacity': ['get', 'strokeOpacity'] as ['get', string],
    'line-width': ['get', 'strokeWidth'] as ['get', string],
  });
  if (!map.getLayer(LINE_LAYER)) {
    map.addLayer({
      id: LINE_LAYER,
      type: 'line',
      source: OBJECT_SOURCE,
      filter: ['!', ['get', 'dash']],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: linePaint(),
    });
  }
  if (!map.getLayer(DASH_LAYER)) {
    map.addLayer({
      id: DASH_LAYER,
      type: 'line',
      source: OBJECT_SOURCE,
      filter: ['get', 'dash'],
      layout: { 'line-join': 'round', 'line-cap': 'butt' },
      paint: { ...linePaint(), 'line-dasharray': [3, 2] },
    });
  }
}

/**
 * Hover feedback on top of everything: a search result previewed in amber, or an added object
 * lightened a little (a faint white veil over areas, a faint white line over lines), never wider
 * than the object itself.
 */
export function ensureHoverLayers(map: MlMap): void {
  if (!map.getSource(HOVER_SOURCE)) {
    map.addSource(HOVER_SOURCE, {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    });
  }
  if (!map.getLayer(HOVER_FILL)) {
    map.addLayer({
      id: HOVER_FILL,
      type: 'fill',
      source: HOVER_SOURCE,
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: {
        'fill-color': ['match', ['get', 'mode'], 'preview', PREVIEW_COLOR, '#ffffff'],
        'fill-opacity': ['match', ['get', 'mode'], 'preview', 0.25, 0.18],
      },
    });
  }
  if (!map.getLayer(HOVER_LINE)) {
    map.addLayer({
      id: HOVER_LINE,
      type: 'line',
      source: HOVER_SOURCE,
      filter: ['!=', ['geometry-type'], 'Point'],
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['get', 'width'],
        'line-opacity': ['match', ['get', 'mode'], 'preview', 0.95, 0.3],
      },
    });
  }
  if (!map.getLayer(HOVER_POINT)) {
    map.addLayer({
      id: HOVER_POINT,
      type: 'circle',
      source: HOVER_SOURCE,
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-radius': 9,
        'circle-color': PREVIEW_COLOR,
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2.5,
      },
    });
  }
}

export function setHoverData(map: MlMap, data: FeatureCollection): void {
  const source = map.getSource(HOVER_SOURCE) as GeoJSONSource | undefined;
  source?.setData(data);
}

/** Hover features for a search result (preview) or an added area/line (brighten). */
export function hoverFeatures(
  hover:
    | { mode: 'preview'; geometry: Geometry }
    | { mode: 'object'; geometry: Geometry; object: MapObject }
    | null,
): FeatureCollection {
  if (!hover) return { type: 'FeatureCollection', features: [] };
  if (
    hover.mode === 'object' &&
    (shownAs(hover.object) === 'point' || hover.object.kind === 'label')
  ) {
    return { type: 'FeatureCollection', features: [] }; // drawn on the canvas
  }
  const properties =
    hover.mode === 'preview'
      ? { mode: 'preview', color: PREVIEW_COLOR, width: 3 }
      : // Areas: only the fill is lightened; lines: a faint white line of the same width.
        {
          mode: 'object',
          color: '#ffffff',
          width: hover.object.kind === 'line' ? hover.object.style.strokeWidth : 0,
        };
  return {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', geometry: hover.geometry, properties }],
  };
}

export function setObjectData(map: MlMap, data: FeatureCollection): void {
  const source = map.getSource(OBJECT_SOURCE) as GeoJSONSource | undefined;
  source?.setData(data);
}
