import { useEffect, useState } from 'react';
import { fitCutout } from '../map/camera';
import { getMapInstance } from '../map/mapInstance';
import { loadOutlines } from '../objects/outlines';
import { useGeometries } from './geometries';
import {
  contentKey,
  deleteProject,
  type IndexEntry,
  loadIndex,
  loadProject,
  parseFile,
  StorageFullError,
  saveProject,
  toFile,
} from './persistence';
import { currentFrame, initialProjectState, newId, type ProjectState, useProject } from './project';
import { useSearch } from './search';
import { useUi } from './ui';

function current(): ProjectState {
  return useProject.getState();
}

/** Replaces the working project and fetches the outlines of its objects again. */
export function openState(state: ProjectState, lang: string): void {
  useGeometries.getState().clear();
  useSearch.getState().clear();
  useUi.setState({ editing: null, hover: null });
  useProject.getState().replaceProject(state);
  // Always show the opened project's cutout. (Reopening the same project keeps its frame ids,
  // so the map's "frame changed" check alone would leave the view where it was.)
  const map = getMapInstance();
  if (map) fitCutout(map, currentFrame(state).cut);
  void loadOutlines(lang);
}

export function newProject(lang: string): void {
  openState(initialProjectState(), lang);
}

export function openSaved(id: string, lang: string): ProjectState | null {
  const state = loadProject(id);
  if (state) openState(state, lang);
  return state;
}

export type SaveResult = { ok: true; entry: IndexEntry } | { ok: false; reason: 'full' | 'failed' };

/**
 * Saves under `name`. Renaming a project that is already saved under another name saves a copy,
 * so "save as" never overwrites the original.
 */
export function saveAs(name: string): SaveResult {
  const s = current();
  const trimmed = name.trim();
  const existing = loadIndex().find((e) => e.id === s.id);
  const id = existing && existing.name !== trimmed ? newId() : s.id;
  useProject.setState({ id, name: trimmed });
  try {
    return { ok: true, entry: saveProject({ ...current(), id, name: trimmed }) };
  } catch (e) {
    return { ok: false, reason: e instanceof StorageFullError ? 'full' : 'failed' };
  }
}

export function removeSaved(id: string): void {
  deleteProject(id);
}

function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'map'
  );
}

/** Offers the working project as a JSON file. */
export function downloadProject(fallbackName: string): void {
  const s = current();
  const blob = new Blob([JSON.stringify(toFile(s), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug(s.name || fallbackName)}.mappy.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Reads a downloaded project file. Returns null if it is not a valid Mappy project. */
export async function importFile(file: File, lang: string): Promise<ProjectState | null> {
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    return null;
  }
  const state = parseFile(data);
  if (state) openState(state, lang);
  return state;
}

export type SaveStatus = 'saved' | 'unsaved' | 'never';

/** Whether the working project matches its saved copy. */
export function useSaveStatus(): SaveStatus {
  const [status, setStatus] = useState<SaveStatus>(() => computeStatus());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setStatus(computeStatus()), 150);
    };
    const unsubscribe = useProject.subscribe(update);
    window.addEventListener('mappy:saved', update);
    return () => {
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener('mappy:saved', update);
    };
  }, []);
  return status;
}

export function computeStatus(): SaveStatus {
  const s = current();
  const saved = loadProject(s.id);
  if (!saved) return 'never';
  return contentKey(saved) === contentKey(s) ? 'saved' : 'unsaved';
}

/** True when switching projects would lose something worth keeping. */
export function hasUnsavedWork(): boolean {
  const s = current();
  const status = computeStatus();
  if (status === 'unsaved') return true;
  return status === 'never' && (s.objects.length > 0 || s.frames.length > 1 || s.name !== '');
}

export function notifySaved(): void {
  window.dispatchEvent(new Event('mappy:saved'));
}
