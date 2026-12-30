import { create } from 'zustand';
import { DEFAULT_RENDERER } from '../map/renderers';

/**
 * The map project being edited. Grows with later milestones (objects, frames, cutout);
 * saving and loading arrive in milestone 5.
 */
export type ProjectState = {
  renderer: string;
  baseNames: boolean;
  basePois: boolean;
  /** Map credits (© OpenStreetMap contributors …) on the map and in exports. */
  credit: boolean;
};

type ProjectStore = ProjectState & {
  setRenderer: (id: string) => void;
  setBaseNames: (on: boolean) => void;
  setBasePois: (on: boolean) => void;
  setCredit: (on: boolean) => void;
};

export const initialProject: ProjectState = {
  renderer: DEFAULT_RENDERER,
  baseNames: true,
  basePois: true,
  credit: true,
};

export const useProject = create<ProjectStore>()((set) => ({
  ...initialProject,
  setRenderer: (renderer) => set({ renderer }),
  setBaseNames: (baseNames) => set({ baseNames }),
  setBasePois: (basePois) => set({ basePois }),
  setCredit: (credit) => set({ credit }),
}));
