import type { Map as MlMap } from 'maplibre-gl';

/** The one map instance, for UI outside the map (e.g. opening an object's editor from the list). */
let current: MlMap | null = null;

export function setMapInstance(map: MlMap | null): void {
  current = map;
}

export function getMapInstance(): MlMap | null {
  return current;
}
