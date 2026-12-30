import { useGeometries } from '../state/geometries';
import { useProject } from '../state/project';
import { osmRefString } from './model';
import { nominatim } from './nominatim';

/**
 * Fetches the outlines of all OSM objects that don't have one yet (after opening a project).
 * Objects OpenStreetMap no longer knows are marked "missing" and keep their settings.
 */
export async function loadOutlines(lang: string, api = nominatim): Promise<void> {
  const geo = useGeometries.getState();
  const wanted = useProject
    .getState()
    .objects.filter(
      (o) => o.osm && geo.byId[o.id]?.status !== 'ok' && geo.byId[o.id]?.status !== 'loading',
    );
  if (wanted.length === 0) return;
  for (const o of wanted) geo.set(o.id, { status: 'loading' });
  try {
    const places = await api.lookup(
      wanted.map((o) => o.osm as NonNullable<typeof o.osm>),
      lang,
    );
    const found = new Map(places.map((p) => [osmRefString(p.osm), p.geometry]));
    for (const o of wanted) {
      const geometry = found.get(o.id);
      useGeometries
        .getState()
        .set(o.id, geometry ? { status: 'ok', geometry } : { status: 'missing' });
    }
  } catch {
    for (const o of wanted) useGeometries.getState().set(o.id, { status: 'error' });
  }
}
