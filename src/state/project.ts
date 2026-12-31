import { create } from 'zustand';
import { type Cutout, type Ratio, withRatio } from '../map/cutout';
import { DEFAULT_RENDERER } from '../map/renderers';

/** One map of a sequence: its cutout and which objects are switched off. */
export type Frame = {
  id: string;
  /** Empty means the default name ("Frame 2"), so it follows the UI language. */
  name: string;
  cut: Cutout;
  ratio: Ratio;
  hidden: string[];
};

/**
 * The map project being edited. Objects arrive in milestone 4, saving and loading in milestone 5.
 */
export type ProjectState = {
  renderer: string;
  baseNames: boolean;
  basePois: boolean;
  /** Map credits (© OpenStreetMap contributors …) on the map and in exports. */
  credit: boolean;
  frames: Frame[];
  current: number;
  /** All frames share exactly the same cutout; only the visible objects differ. */
  keepCut: boolean;
};

type ProjectStore = ProjectState & {
  setRenderer: (id: string) => void;
  setBaseNames: (on: boolean) => void;
  setBasePois: (on: boolean) => void;
  setCredit: (on: boolean) => void;
  setCut: (cut: Cutout) => void;
  setRatio: (ratio: Ratio) => void;
  selectFrame: (index: number) => void;
  addFrame: () => void;
  deleteFrame: () => void;
  setKeepCut: (on: boolean) => void;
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
    renderer: DEFAULT_RENDERER,
    baseNames: true,
    basePois: true,
    credit: true,
    frames: [{ id: newId(), name: '', cut: DEFAULT_CUT, ratio: 'free', hidden: [] }],
    current: 0,
    keepCut: true,
  };
}

/** Applies a change to the current frame, or to all frames when they share the cutout. */
function mapFrames(s: ProjectState, change: (f: Frame) => Frame): Frame[] {
  return s.frames.map((f, i) => (s.keepCut || i === s.current ? change(f) : f));
}

export const useProject = create<ProjectStore>()((set) => ({
  ...initialProjectState(),
  setRenderer: (renderer) => set({ renderer }),
  setBaseNames: (baseNames) => set({ baseNames }),
  setBasePois: (basePois) => set({ basePois }),
  setCredit: (credit) => set({ credit }),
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
}));

export function currentFrame(s: Pick<ProjectState, 'frames' | 'current'>): Frame {
  return (s.frames[s.current] ?? s.frames[0]) as Frame;
}

export const useCurrentFrame = () => useProject(currentFrame);
