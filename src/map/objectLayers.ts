import type { Feature, FeatureCollection, Geometry } from 'geojson';
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl';
import type { MapObject } from '../objects/model';

export const OBJECT_SOURCE = 'mappy-objects';
export const FILL_LAYER = 'mappy-fill';
export const LINE_LAYER = 'mappy-line';
export const DASH_LAYER = 'mappy-line-dash';
export const OBJECT_LAYERS = [FILL_LAYER, LINE_LAYER, DASH_LAYER];

/** Areas and lines as GeoJSON with their style in the properties. Points are drawn on the canvas. */
export function objectFeatures(
  objects: MapObject[],
  geometryOf: (id: string) => Geometry | undefined,
): FeatureCollection {
  const features: Feature[] = [];
  for (const o of objects) {
    if (o.kind !== 'area' && o.kind !== 'line') continue;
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

export function setObjectData(map: MlMap, data: FeatureCollection): void {
  const source = map.getSource(OBJECT_SOURCE) as GeoJSONSource | undefined;
  source?.setData(data);
}
