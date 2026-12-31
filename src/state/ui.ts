import { useSyncExternalStore } from 'react';
import { create } from 'zustand';

/** Layout state that other parts (e.g. "fit the cutout") need to know about. Not saved. */
type UiStore = {
  panelHidden: boolean;
  sheetExpanded: boolean;
  fineTuneOpen: boolean;
  /** While on, dragging on the map draws a new cutout instead of panning. */
  drawMode: boolean;
  setPanelHidden: (on: boolean) => void;
  setSheetExpanded: (on: boolean) => void;
  setFineTuneOpen: (on: boolean) => void;
  setDrawMode: (on: boolean) => void;
};

export const useUi = create<UiStore>()((set) => ({
  panelHidden: false,
  sheetExpanded: false,
  fineTuneOpen: false,
  drawMode: false,
  setPanelHidden: (panelHidden) => set({ panelHidden }),
  setSheetExpanded: (sheetExpanded) => set({ sheetExpanded }),
  setFineTuneOpen: (fineTuneOpen) => set({ fineTuneOpen }),
  setDrawMode: (drawMode) => set({ drawMode }),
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
    return { top: 60, right: 0, bottom: sheet + 64, left: 0 };
  }
  return { top: 0, right: 60, bottom: 76, left: panelHidden ? 0 : 352 };
}
