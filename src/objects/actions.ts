import type { LngLat } from '../map/cutout';
import { getMapInstance } from '../map/mapInstance';
import { geometryOf, useGeometries } from '../state/geometries';
import { currentFrame, newId, useProject } from '../state/project';
import { useSearch } from '../state/search';
import { MOBILE_QUERY, mapInsets, useUi } from '../state/ui';
import { anchorOf, kindOfGeometry } from './geometry';
import { defaultLabel, defaultStyle, type MapObject, osmRefString } from './model';
import { nominatim, type Place } from './nominatim';

export const EDITOR_WIDTH = 320;

/** Where an object's symbol or label is anchored, if its outline is known. */
export function anchorOfObject(o: MapObject): LngLat | undefined {
  if (o.position) return o.position;
  const g = geometryOf(o.id);
  return g ? anchorOf(g) : undefined;
}

/**
 * Opens the edit dialog on the side of the map away from the object, so it doesn't hide it:
 * left or right half on desktop, top or bottom half on phones.
 */
export function openEditor(id: string): void {
  const map = getMapInstance();
  const obj = useProject.getState().objects.find((o) => o.id === id);
  if (!obj) return;
  const mobile = window.matchMedia?.(MOBILE_QUERY).matches ?? false;
  const el = map?.getContainer();
  const width = el?.clientWidth ?? 1024;
  const height = el?.clientHeight ?? 768;
  const anchor = anchorOfObject(obj);
  const p = map && anchor ? map.project(anchor) : { x: width / 2, y: height / 2 };
  const { panelHidden, sheetExpanded } = useUi.getState();
  const pad = mapInsets(mobile, panelHidden, sheetExpanded, height);
  let pos: { x: number; y: number };
  if (mobile) {
    pos = p.y < height * 0.45 ? { x: 8, y: Math.round(height * 0.48) } : { x: 8, y: 8 };
    useUi.getState().setSheetExpanded(false);
  } else {
    const middle = pad.left + (width - pad.left - pad.right) / 2;
    pos =
      p.x > middle
        ? { x: pad.left + 12, y: 12 }
        : { x: Math.max(pad.left + 12, width - EDITOR_WIDTH - 68), y: 12 };
  }
  useUi.getState().setEditing({ id, ...pos });
}

export function objectFromPlace(place: Place, index: number): MapObject {
  const kind = kindOfGeometry(place.geometry);
  const style = defaultStyle(kind, index);
  return {
    id: osmRefString(place.osm),
    kind,
    name: place.name,
    category: place.category,
    osm: place.osm,
    style,
    label: defaultLabel(place.name, kind, style),
  };
}

/** Adds a search or pick result to the map (or shows it again if it is there already). */
export function addPlace(place: Place): string {
  const { objects, addObject, frames, current, toggleHidden } = useProject.getState();
  const id = osmRefString(place.osm);
  useGeometries.getState().set(id, { status: 'ok', geometry: place.geometry });
  const existing = objects.find((o) => o.id === id);
  if (existing) {
    if (frames[current]?.hidden.includes(id)) toggleHidden(id);
  } else {
    addObject(objectFromPlace(place, objects.length));
  }
  return id;
}

export function addFreeLabel(text: string): string {
  const { objects, addObject } = useProject.getState();
  const style = defaultStyle('label', objects.length);
  const id = `L${newId()}`;
  addObject({
    id,
    kind: 'label',
    name: text,
    position: currentFrame(useProject.getState()).cut.center,
    style,
    label: { ...defaultLabel(text, 'label', style), size: 16 },
  });
  return id;
}

let searchAbort: AbortController | null = null;

export async function runSearch(query: string, lang: string): Promise<void> {
  const q = query.trim();
  if (!q) return;
  searchAbort?.abort();
  const abort = new AbortController();
  searchAbort = abort;
  const s = useSearch.getState();
  s.start('search');
  try {
    const results = await nominatim.search(q, lang, abort.signal);
    if (!abort.signal.aborted) useSearch.getState().finish(results);
  } catch {
    if (!abort.signal.aborted) useSearch.getState().fail();
  }
}

/** Asks OpenStreetMap what is at a map position; the answer is shown as a result to add. */
export async function pickAt(lngLat: LngLat, zoom: number, lang: string): Promise<void> {
  useSearch.getState().start('pick');
  try {
    const place = await nominatim.reverse(lngLat[0], lngLat[1], zoom, lang);
    useSearch.getState().finish(place ? [place] : []);
  } catch {
    useSearch.getState().fail();
  }
}
