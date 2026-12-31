import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setMapInstance } from '../map/mapInstance';
import { objectFromPlace } from '../objects/actions';
import { createNominatim } from '../objects/nominatim';
import { loadOutlines } from '../objects/outlines';
import { useGeometries } from './geometries';
import {
  contentKey,
  INDEX_KEY,
  loadIndex,
  loadProject,
  loadWorking,
  parseFile,
  projectKey,
  StorageFullError,
  saveProject,
  saveWorking,
  toFile,
} from './persistence';
import { type Frame, initialProjectState, type ProjectState, useProject } from './project';
import { computeStatus, hasUnsavedWork, openState, saveAs } from './projectActions';

const square = {
  type: 'Polygon' as const,
  coordinates: [
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
    ],
  ],
};
const park = objectFromPlace(
  {
    osm: { type: 'W', id: 42 },
    name: 'Park',
    displayName: 'Park',
    category: 'park',
    geometry: square,
  },
  0,
);

function sample(): ProjectState {
  const s = initialProjectState();
  return {
    ...s,
    name: 'Walk',
    objects: [park],
    frames: [{ ...(s.frames[0] as Frame), hidden: [] }],
  };
}

describe('project files', () => {
  beforeEach(() => localStorage.clear());

  it('round-trip through the file format', () => {
    const s = sample();
    const back = parseFile(JSON.parse(JSON.stringify(toFile(s))));
    expect(back).toEqual(s);
  });

  it('store only settings and references, no outlines or UI state', () => {
    const file = toFile({ ...sample(), extra: 'ui' } as ProjectState & { extra: string });
    const json = JSON.stringify(file);
    expect(json).not.toContain('coordinates');
    expect(json).not.toContain('extra');
    expect(file).toMatchObject({ app: 'mappy', version: 1 });
  });

  it('reject anything that is not a valid project', () => {
    expect(parseFile(null)).toBeNull();
    expect(parseFile({ app: 'other' })).toBeNull();
    const bad = structuredClone(toFile(sample()));
    (bad.project.objects[0] as { style: { fill: string } }).style.fill = 'red';
    expect(parseFile(bad)).toBeNull();
  });

  it('drop hidden references to objects that are not in the file', () => {
    const s = sample();
    const file = toFile({ ...s, frames: [{ ...(s.frames[0] as Frame), hidden: ['W42', 'gone'] }] });
    expect(parseFile(file)?.frames[0]?.hidden).toEqual(['W42']);
  });
});

describe('browser storage', () => {
  beforeEach(() => {
    localStorage.clear();
    useProject.setState(initialProjectState());
  });

  it('saves, lists (newest first) and loads projects', () => {
    const a = { ...sample(), id: 'a', name: 'A' };
    const b = { ...sample(), id: 'b', name: 'B' };
    saveProject(a);
    saveProject(b);
    expect(loadIndex().map((e) => e.name)).toEqual(['B', 'A']);
    expect(loadIndex()[0]).toMatchObject({ frames: 1, objects: 1 });
    expect(loadProject('a')?.name).toBe('A');
    saveProject({ ...a, name: 'A2' });
    expect(loadIndex().map((e) => e.name)).toEqual(['A2', 'B']);
  });

  it('keeps the working project across reloads', () => {
    saveWorking(sample());
    expect(loadWorking()?.name).toBe('Walk');
  });

  it('survives a corrupt index or project', () => {
    localStorage.setItem(INDEX_KEY, '{');
    localStorage.setItem(projectKey('x'), '[]');
    expect(loadIndex()).toEqual([]);
    expect(loadProject('x')).toBeNull();
  });

  it('reports a full storage', () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError');
      },
    } as unknown as Storage;
    expect(() => saveProject(sample(), full)).toThrow(StorageFullError);
  });

  it('"save as" with a new name keeps the original and saves a copy', () => {
    useProject.setState({ ...sample(), id: 'orig', name: 'Walk' });
    saveAs('Walk');
    expect(useProject.getState().id).toBe('orig');
    saveAs('Walk 2');
    expect(useProject.getState().id).not.toBe('orig');
    expect(
      loadIndex()
        .map((e) => e.name)
        .sort(),
    ).toEqual(['Walk', 'Walk 2']);
  });

  it('knows about unsaved changes', () => {
    useProject.setState({ ...sample(), id: 'p' });
    expect(computeStatus()).toBe('never');
    expect(hasUnsavedWork()).toBe(true);
    saveAs('Walk');
    expect(computeStatus()).toBe('saved');
    useProject.getState().setWindRose(true);
    expect(computeStatus()).toBe('unsaved');
    expect(contentKey(useProject.getState())).not.toBe(
      contentKey(loadProject('p') as ProjectState),
    );
  });

  it('treats an empty new project as nothing to lose', () => {
    expect(hasUnsavedWork()).toBe(false);
  });
});

describe('loading outlines after opening', () => {
  beforeEach(() => {
    useGeometries.getState().clear();
    useProject.setState({
      ...sample(),
      objects: [park, { ...park, id: 'W43', osm: { type: 'W', id: 43 } }],
    });
  });

  it('fetches outlines and marks objects OSM no longer has', async () => {
    const api = createNominatim(
      async () =>
        new Response(
          JSON.stringify([{ osm_type: 'way', osm_id: 42, name: 'Park', geojson: square }]),
          { status: 200 },
        ),
    );
    await loadOutlines('en', api);
    const byId = useGeometries.getState().byId;
    expect(byId.W42?.status).toBe('ok');
    expect(byId.W43?.status).toBe('missing');
  });

  it('marks outlines as failed when the request fails', async () => {
    const api = createNominatim(async () => new Response('', { status: 503 }));
    await loadOutlines('en', api);
    expect(useGeometries.getState().byId.W42?.status).toBe('error');
  });
});

describe('opening a project', () => {
  it('moves the map to the opened cutout, also when reopening the same project', () => {
    const jumpTo = vi.fn();
    const container = { clientWidth: 1000, clientHeight: 800 };
    setMapInstance({ jumpTo, getContainer: () => container } as never);
    const s = sample();
    useProject.setState(s);
    const moved = {
      ...s,
      frames: [
        {
          ...(s.frames[0] as Frame),
          cut: { center: [13.4, 52.5] as [number, number], w: 0.01, h: 0.01, bearing: 0 },
        },
      ],
    };
    openState(moved, 'en');
    expect(jumpTo).toHaveBeenCalledWith(expect.objectContaining({ center: [13.4, 52.5] }));
    setMapInstance(null);
  });
});
