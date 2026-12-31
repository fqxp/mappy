import { z } from 'zod';
import { defaultExportSettings, exportSettingsSchema } from '../export/settings';
import { RATIOS } from '../map/cutout';
import { FONTS, SYMBOLS } from '../objects/model';
import { type ProjectState, useProject } from './project';
import { safeStorage } from './settings';

/**
 * Projects in localStorage. Only references and settings are stored: OSM outlines are fetched
 * again when a project opens, so even large projects stay a few kilobytes.
 *
 * Keys:
 * - `mappy:working`      the project being edited, saved continuously (survives reloads)
 * - `mappy:projects`     the list of saved projects (id, name, date, counts)
 * - `mappy:project:<id>` one saved project
 */
export const WORKING_KEY = 'mappy:working';
export const INDEX_KEY = 'mappy:projects';
export const projectKey = (id: string) => `mappy:project:${id}`;

export const FILE_VERSION = 1;

const lngLat = z.tuple([z.number(), z.number()]);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const cutoutSchema = z.object({
  center: lngLat,
  w: z.number().positive(),
  h: z.number().positive(),
  bearing: z.number(),
});

const frameSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  cut: cutoutSchema,
  ratio: z.enum(RATIOS),
  hidden: z.array(z.string()),
});

const objectSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['area', 'line', 'point', 'label']),
  name: z.string(),
  category: z.string().optional(),
  osm: z.object({ type: z.enum(['N', 'W', 'R']), id: z.number().int() }).optional(),
  position: lngLat.optional(),
  asPoint: z.boolean().optional(),
  style: z.object({
    fill: color,
    fillOpacity: z.number().min(0).max(1),
    stroke: color,
    strokeOpacity: z.number().min(0).max(1),
    strokeWidth: z.number().min(0),
    dash: z.boolean(),
    symbol: z.enum(SYMBOLS),
    color,
    size: z.number().positive(),
  }),
  label: z.object({
    show: z.boolean(),
    text: z.string(),
    size: z.number().positive(),
    bold: z.boolean(),
    italic: z.boolean(),
    font: z.enum(FONTS),
    color,
    halo: z.boolean(),
    dx: z.number(),
    dy: z.number(),
  }),
});

export const projectFileSchema = z.object({
  app: z.literal('mappy'),
  version: z.literal(FILE_VERSION),
  savedAt: z.string(),
  project: z.object({
    id: z.string().min(1),
    name: z.string(),
    renderer: z.string(),
    baseNames: z.boolean(),
    basePois: z.boolean(),
    credit: z.boolean(),
    windRose: z.boolean(),
    keepCut: z.boolean(),
    current: z.number().int().min(0),
    frames: z.array(frameSchema).min(1),
    objects: z.array(objectSchema),
    // Older files have none; the defaults apply then.
    exportSettings: exportSettingsSchema.optional(),
  }),
});

export type ProjectFile = z.infer<typeof projectFileSchema>;

export type IndexEntry = {
  id: string;
  name: string;
  savedAt: string;
  frames: number;
  objects: number;
};

const indexSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    savedAt: z.string(),
    frames: z.number(),
    objects: z.number(),
  }),
);

/** Picks exactly the saved fields, so UI-only additions to the store never leak into files. */
export function toFile(s: ProjectState, savedAt = new Date().toISOString()): ProjectFile {
  return {
    app: 'mappy',
    version: FILE_VERSION,
    savedAt,
    project: {
      id: s.id,
      name: s.name,
      renderer: s.renderer,
      baseNames: s.baseNames,
      basePois: s.basePois,
      credit: s.credit,
      windRose: s.windRose,
      keepCut: s.keepCut,
      current: s.current,
      frames: s.frames,
      objects: s.objects,
      exportSettings: s.exportSettings,
    },
  };
}

/** Parses a saved project or imported file; returns null if it is not a valid Mappy project. */
export function parseFile(data: unknown): ProjectState | null {
  const r = projectFileSchema.safeParse(data);
  if (!r.success) return null;
  const p = r.data.project;
  const ids = new Set(p.objects.map((o) => o.id));
  return {
    ...p,
    exportSettings: p.exportSettings ?? defaultExportSettings(),
    current: Math.min(p.current, p.frames.length - 1),
    // Drop references to objects that are not in the file.
    frames: p.frames.map((f) => ({ ...f, hidden: f.hidden.filter((h) => ids.has(h)) })),
  };
}

/** The saved content without its timestamp, to tell whether there are unsaved changes. */
export function contentKey(s: ProjectState): string {
  return JSON.stringify(toFile(s, '').project);
}

export class StorageFullError extends Error {}

function write(storage: Storage, key: string, value: unknown): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch (e) {
    if (e instanceof DOMException && /quota/i.test(e.name + e.message))
      throw new StorageFullError();
    throw e;
  }
}

function read(storage: Storage | undefined, key: string): unknown {
  try {
    const raw = storage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function loadIndex(storage = safeStorage()): IndexEntry[] {
  const r = indexSchema.safeParse(read(storage, INDEX_KEY));
  return r.success ? [...r.data].sort((a, b) => b.savedAt.localeCompare(a.savedAt)) : [];
}

/** Saves under the project's id (replacing an earlier save of the same project). */
export function saveProject(s: ProjectState, storage = safeStorage()): IndexEntry {
  if (!storage) throw new StorageFullError();
  const file = toFile(s);
  write(storage, projectKey(s.id), file);
  const entry: IndexEntry = {
    id: s.id,
    name: s.name,
    savedAt: file.savedAt,
    frames: s.frames.length,
    objects: s.objects.length,
  };
  write(storage, INDEX_KEY, [entry, ...loadIndex(storage).filter((e) => e.id !== s.id)]);
  return entry;
}

export function loadProject(id: string, storage = safeStorage()): ProjectState | null {
  return parseFile(read(storage, projectKey(id)));
}

export function deleteProject(id: string, storage = safeStorage()): void {
  try {
    storage?.removeItem(projectKey(id));
    storage?.setItem(INDEX_KEY, JSON.stringify(loadIndex(storage).filter((e) => e.id !== id)));
  } catch {
    // Nothing more we can do; the entry just stays.
  }
}

export function loadWorking(storage = safeStorage()): ProjectState | null {
  return parseFile(read(storage, WORKING_KEY));
}

export function saveWorking(s: ProjectState, storage = safeStorage()): void {
  if (!storage) return;
  try {
    write(storage, WORKING_KEY, toFile(s));
  } catch {
    // A full storage must not break editing; the explicit Save reports the problem.
  }
}

/** Keeps `mappy:working` up to date, at most twice a second. Returns a stop function. */
export function startAutosave(storage = safeStorage(), delayMs = 500): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    timer = undefined;
    saveWorking(useProject.getState(), storage);
  };
  const unsubscribe = useProject.subscribe(() => {
    if (timer === undefined) timer = setTimeout(flush, delayMs);
  });
  const onHide = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      flush();
    }
  };
  window.addEventListener('pagehide', onHide);
  return () => {
    unsubscribe();
    window.removeEventListener('pagehide', onHide);
    if (timer !== undefined) clearTimeout(timer);
  };
}
