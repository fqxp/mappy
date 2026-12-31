import { create } from 'zustand';
import { defaultExportSettings, type ExportSettings } from '../export/settings';
import { type Cutout, type Ratio, withRatio } from '../map/cutout';
import { DEFAULT_RENDERER } from '../map/renderers';
import type { LabelStyle, MapObject, ObjectStyle } from '../objects/model';

/** One map of a sequence: its cutout and which objects are switched off. */
export type Frame = {
  id: string;
  /** Empty means the default name ("Frame 2"), so it follows the UI language. */
  name: string;
  cut: Cutout;
  ratio: Ratio;
  hidden: string[];
};

/** The map project being edited. Saved and loaded by `persistence.ts`. */
export type ProjectState = {
  /** Identifies the project in the browser's list of saved projects. */
  id: string;
  /** Shown at the top of the page; empty means "Untitled map". */
  name: string;
  renderer: string;
  baseNames: boolean;
  basePois: boolean;
  /** Map credits (© OpenStreetMap contributors …) on the map and in exports. */
  credit: boolean;
  /** A simple north arrow in a corner of the cutout, on screen and in exports. */
  windRose: boolean;
  frames: Frame[];
  current: number;
  /** All frames share exactly the same cutout; only the visible objects differ. */
  keepCut: boolean;
  /** Highlighted places and free labels, drawn in list order (later ones on top). */
  objects: MapObject[];
  /** Target, resolution, detail…; part of the project so each map remembers its own. */
  exportSettings: ExportSettings;
};

type ProjectStore = ProjectState & {
  setName: (name: string) => void;
  /** Replaces everything, e.g. when a saved project is opened. */
  replaceProject: (state: ProjectState) => void;
  setRenderer: (id: string) => void;
  setBaseNames: (on: boolean) => void;
  setBasePois: (on: boolean) => void;
  setCredit: (on: boolean) => void;
  setWindRose: (on: boolean) => void;
  setExportSettings: (patch: Partial<ExportSettings>) => void;
  setCut: (cut: Cutout) => void;
  setRatio: (ratio: Ratio) => void;
  selectFrame: (index: number) => void;
  addFrame: () => void;
  deleteFrame: () => void;
  setKeepCut: (on: boolean) => void;
  addObject: (obj: MapObject) => void;
  updateObject: (id: string, patch: Partial<Omit<MapObject, 'style' | 'label'>>) => void;
  updateStyle: (id: string, patch: Partial<ObjectStyle>) => void;
  updateLabel: (id: string, patch: Partial<LabelStyle>) => void;
  removeObject: (id: string) => void;
  /** Switches an object on or off in the current frame only. */
  toggleHidden: (id: string) => void;
};

let idCounter = 0;
export function newId(): string {
  idCounter += 1;
  return `${Date.now().toString(36)}${idCounter.toString(36)}`;
}

/** Roughly central Germany, sized for a desktop window; replaced as soon as the map has a size. */
export const DEFAULT_CUT: Cutout = { center: [10.45, 51.16], w: 0.035, h: 0.025, bearing: 0 };

export function initialProjectState(): ProjectState {
  return {
    id: newId(),
    name: '',
    renderer: DEFAULT_RENDERER,
    baseNames: true,
    basePois: true,
    credit: true,
    windRose: false,
    frames: [{ id: newId(), name: '', cut: DEFAULT_CUT, ratio: 'free', hidden: [] }],
    current: 0,
    keepCut: true,
    objects: [],
    exportSettings: defaultExportSettings(),
  };
}

/** Applies a change to the current frame, or to all frames when they share the cutout. */
function mapFrames(s: ProjectState, change: (f: Frame) => Frame): Frame[] {
  return s.frames.map((f, i) => (s.keepCut || i === s.current ? change(f) : f));
}

export const useProject = create<ProjectStore>()((set) => ({
  ...initialProjectState(),
  setName: (name) => set({ name }),
  replaceProject: (state) => set(state),
  setRenderer: (renderer) => set({ renderer }),
  setBaseNames: (baseNames) => set({ baseNames }),
  setBasePois: (basePois) => set({ basePois }),
  setCredit: (credit) => set({ credit }),
  setWindRose: (windRose) => set({ windRose }),
  setExportSettings: (patch) => set((s) => ({ exportSettings: { ...s.exportSettings, ...patch } })),
  setCut: (cut) => set((s) => ({ frames: mapFrames(s, (f) => ({ ...f, cut })) })),
  setRatio: (ratio) =>
    set((s) => {
      const cut = withRatio(currentFrame(s).cut, ratio);
      return { frames: mapFrames(s, (f) => ({ ...f, ratio, cut })) };
    }),
  selectFrame: (index) =>
    set((s) => ({ current: Math.min(Math.max(0, index), s.frames.length - 1) })),
  addFrame: () =>
    set((s) => {
      const cur = currentFrame(s);
      const copy: Frame = { ...cur, id: newId(), name: '', hidden: [...cur.hidden] };
      return { frames: [...s.frames, copy], current: s.frames.length };
    }),
  deleteFrame: () =>
    set((s) => {
      if (s.frames.length < 2) return {};
      return {
        frames: s.frames.filter((_, i) => i !== s.current),
        current: Math.max(0, s.current - 1),
      };
    }),
  setKeepCut: (keepCut) =>
    set((s) => {
      if (!keepCut) return { keepCut };
      const { cut, ratio } = currentFrame(s);
      return { keepCut, frames: s.frames.map((f) => ({ ...f, cut, ratio })) };
    }),
  addObject: (obj) =>
    set((s) => ({
      objects: [...s.objects.filter((o) => o.id !== obj.id), obj],
      // Sequences usually reveal step by step: a new object shows from the current frame on
      // and is switched off in the frames before it.
      frames: s.frames.map((f, i) =>
        i >= s.current
          ? { ...f, hidden: f.hidden.filter((h) => h !== obj.id) }
          : { ...f, hidden: [...f.hidden.filter((h) => h !== obj.id), obj.id] },
      ),
    })),
  updateObject: (id, patch) =>
    set((s) => ({ objects: s.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)) })),
  updateStyle: (id, patch) =>
    set((s) => ({
      objects: s.objects.map((o) => (o.id === id ? { ...o, style: { ...o.style, ...patch } } : o)),
    })),
  updateLabel: (id, patch) =>
    set((s) => ({
      objects: s.objects.map((o) => (o.id === id ? { ...o, label: { ...o.label, ...patch } } : o)),
    })),
  removeObject: (id) =>
    set((s) => ({
      objects: s.objects.filter((o) => o.id !== id),
      frames: s.frames.map((f) => ({ ...f, hidden: f.hidden.filter((h) => h !== id) })),
    })),
  toggleHidden: (id) =>
    set((s) => ({
      frames: s.frames.map((f, i) => {
        if (i !== s.current) return f;
        const hidden = f.hidden.includes(id) ? f.hidden.filter((h) => h !== id) : [...f.hidden, id];
        return { ...f, hidden };
      }),
    })),
}));

/** Objects switched on in the given frame, in drawing order. */
export function visibleObjects(s: Pick<ProjectState, 'objects'>, frame: Frame): MapObject[] {
  return s.objects.filter((o) => !frame.hidden.includes(o.id));
}

export function currentFrame(s: Pick<ProjectState, 'frames' | 'current'>): Frame {
  return (s.frames[s.current] ?? s.frames[0]) as Frame;
}

export const useCurrentFrame = () => useProject(currentFrame);
