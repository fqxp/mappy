import type { Geometry } from 'geojson';
import type { OsmRef } from './model';

/**
 * Nominatim (OpenStreetMap search). Usage policy: https://operations.osmfoundation.org/policies/nominatim/
 * - at most one request per second (enforced by the queue below)
 * - no search-as-you-type: we only search when the user presses Enter
 * - the browser sends a Referer that identifies the app
 */
export const NOMINATIM_URL = 'https://nominatim.openstreetmap.org';

/** Outline simplification in degrees (~10 m), so country outlines stay small. */
const POLYGON_THRESHOLD = '0.0001';
const MIN_INTERVAL_MS = 1100;

export type Place = {
  osm: OsmRef;
  name: string;
  displayName: string;
  /** e.g. "park", "railway station" */
  category: string;
  geometry: Geometry;
};

type RawPlace = {
  osm_type?: 'node' | 'way' | 'relation';
  osm_id?: number;
  name?: string;
  display_name?: string;
  category?: string;
  type?: string;
  geojson?: Geometry;
  lat?: string;
  lon?: string;
  error?: string;
};

const OSM_TYPES = { node: 'N', way: 'W', relation: 'R' } as const;

export function parsePlace(raw: RawPlace): Place | null {
  if (!raw.osm_type || raw.osm_id === undefined) return null;
  const geometry: Geometry | undefined =
    raw.geojson ??
    (raw.lat && raw.lon
      ? { type: 'Point', coordinates: [Number(raw.lon), Number(raw.lat)] }
      : undefined);
  if (!geometry) return null;
  const displayName = raw.display_name ?? '';
  return {
    osm: { type: OSM_TYPES[raw.osm_type], id: raw.osm_id },
    name: raw.name || displayName.split(',')[0] || '',
    displayName,
    category: (raw.type && raw.type !== 'yes' ? raw.type : (raw.category ?? '')).replaceAll(
      '_',
      ' ',
    ),
    geometry,
  };
}

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

/** Serialises requests so there is at least MIN_INTERVAL_MS between them. */
export function createNominatim(fetcher: Fetcher = (u, i) => fetch(u, i), now = () => Date.now()) {
  let queue: Promise<unknown> = Promise.resolve();
  let last = 0;

  const request = <T>(path: string, params: Record<string, string>, signal?: AbortSignal) => {
    const run = async (): Promise<T> => {
      const wait = last + MIN_INTERVAL_MS - now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      signal?.throwIfAborted();
      last = now();
      const url = `${NOMINATIM_URL}/${path}?${new URLSearchParams({
        format: 'jsonv2',
        polygon_geojson: '1',
        polygon_threshold: POLYGON_THRESHOLD,
        ...params,
      })}`;
      const res = await fetcher(url, { signal, headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`Nominatim ${res.status}`);
      return (await res.json()) as T;
    };
    const p = queue.then(run, run);
    queue = p.catch(() => undefined);
    return p;
  };

  return {
    async search(q: string, lang: string, signal?: AbortSignal): Promise<Place[]> {
      const raw = await request<RawPlace[]>(
        'search',
        { q, limit: '8', 'accept-language': lang },
        signal,
      );
      return raw.map(parsePlace).filter((p): p is Place => p !== null);
    },

    /** What is at a point. `zoom` (3–18) sets how detailed the answer is (country … building). */
    async reverse(lng: number, lat: number, zoom: number, lang: string): Promise<Place | null> {
      const raw = await request<RawPlace>('reverse', {
        lat: lat.toFixed(6),
        lon: lng.toFixed(6),
        zoom: String(Math.round(Math.min(18, Math.max(3, zoom)))),
        'accept-language': lang,
      });
      return raw.error ? null : parsePlace(raw);
    },

    /** Outlines for saved objects, up to 50 per request. */
    async lookup(refs: OsmRef[], lang: string): Promise<Place[]> {
      const out: Place[] = [];
      for (let i = 0; i < refs.length; i += 50) {
        const ids = refs
          .slice(i, i + 50)
          .map((r) => `${r.type}${r.id}`)
          .join(',');
        const raw = await request<RawPlace[]>('lookup', { osm_ids: ids, 'accept-language': lang });
        out.push(...raw.map(parsePlace).filter((p): p is Place => p !== null));
      }
      return out;
    },
  };
}

export const nominatim = createNominatim();
