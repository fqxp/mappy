import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import type { Place } from '../objects/nominatim';

/** What the pointer is over in the panel, shown on the map. */
export type Hover = { kind: 'place'; place: Place } | { kind: 'object'; id: string } | null;

/** Layout state that other parts (e.g. "fit the cutout") need to know about. Not saved. */
type UiStore = {
  panelHidden: boolean;
  sheetExpanded: boolean;
  panelTab: 'objects' | 'map';
  /** While on, dragging on the map draws a new cutout instead of panning. */
  drawMode: boolean;
  /** While on, a click on the map asks OpenStreetMap what is there. */
  pickMode: boolean;
  /** The object whose edit dialog is open, and where the dialog is (px in the map area). */
  editing: { id: string; x: number; y: number } | null;
  hover: Hover;
  toast: { text: string; id: number } | null;
  setPanelHidden: (on: boolean) => void;
  setSheetExpanded: (on: boolean) => void;
  setPanelTab: (tab: 'objects' | 'map') => void;
  setDrawMode: (on: boolean) => void;
  setPickMode: (on: boolean) => void;
  setEditing: (editing: { id: string; x: number; y: number } | null) => void;
  moveEditor: (x: number, y: number) => void;
  setHover: (hover: Hover) => void;
  showToast: (text: string) => void;
};

export const useUi = create<UiStore>()((set) => ({
  panelHidden: false,
  sheetExpanded: false,
  panelTab: 'objects',
  drawMode: false,
  pickMode: false,
  editing: null,
  hover: null,
  toast: null,
  setPanelHidden: (panelHidden) => set({ panelHidden }),
  setSheetExpanded: (sheetExpanded) => set({ sheetExpanded }),
  setPanelTab: (panelTab) => set({ panelTab }),
  // Drawing and picking both own clicks on the map, so only one can be on.
  setDrawMode: (drawMode) => set(drawMode ? { drawMode, pickMode: false } : { drawMode }),
  setPickMode: (pickMode) => set(pickMode ? { pickMode, drawMode: false } : { pickMode }),
  setEditing: (editing) => set({ editing }),
  setHover: (hover) => set({ hover }),
  showToast: (text) => set({ toast: { text, id: Date.now() } }),
  moveEditor: (x, y) => set((s) => (s.editing ? { editing: { ...s.editing, x, y } } : {})),
}));

/** Must match the breakpoint in styles.css. */
export const MOBILE_QUERY = '(max-width: 767px)';

function subscribe(onChange: () => void) {
  const mq = window.matchMedia?.(MOBILE_QUERY);
  mq?.addEventListener('change', onChange);
  return () => mq?.removeEventListener('change', onChange);
}

export function useIsMobile(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia?.(MOBILE_QUERY).matches ?? false,
    () => false,
  );
}

/**
 * Space taken by floating UI on each side of the map, in px. The cutout is centered in the rest.
 * Keep in sync with the panel, sheet and frames strip sizes in styles.css.
 */
export function mapInsets(
  mobile: boolean,
  panelHidden: boolean,
  sheetExpanded: boolean,
  mapHeight: number,
): { top: number; right: number; bottom: number; left: number } {
  if (mobile) {
    const sheet = sheetExpanded ? Math.min(470, 0.6 * mapHeight) : 112;
    return { top: 12, right: 60, bottom: sheet + 64, left: 0 };
  }
  return { top: 0, right: 60, bottom: 76, left: panelHidden ? 0 : 352 };
}
