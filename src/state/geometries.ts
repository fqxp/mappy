import type { Geometry } from 'geojson';
import { create } from 'zustand';

/**
 * Outlines of OSM objects, kept in memory only: they are fetched again when a project opens,
 * so saved projects stay small.
 */
export type GeometryEntry =
  | { status: 'loading' }
  | { status: 'ok'; geometry: Geometry }
  /** The object no longer exists in OpenStreetMap. */
  | { status: 'missing' }
  | { status: 'error' };

type GeometryStore = {
  byId: Record<string, GeometryEntry>;
  set: (id: string, entry: GeometryEntry) => void;
  remove: (id: string) => void;
  clear: () => void;
};

export const useGeometries = create<GeometryStore>()((set) => ({
  byId: {},
  set: (id, entry) => set((s) => ({ byId: { ...s.byId, [id]: entry } })),
  clear: () => set({ byId: {} }),
  remove: (id) =>
    set((s) => {
      const { [id]: _removed, ...rest } = s.byId;
      return { byId: rest };
    }),
}));

export function geometryOf(id: string): Geometry | undefined {
  const e = useGeometries.getState().byId[id];
  return e?.status === 'ok' ? e.geometry : undefined;
}
