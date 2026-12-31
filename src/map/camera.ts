import type { Map as MlMap } from 'maplibre-gl';
import { useEffect, useMemo, useReducer } from 'react';
import { currentFrame, useProject } from '../state/project';
import { MOBILE_QUERY, mapInsets, useUi } from '../state/ui';
import {
  type Box,
  type Camera,
  type Cutout,
  cutoutFromBox,
  fitRatio,
  inset,
  zoomToFit,
} from './cutout';

export function cameraOf(map: MlMap): Camera {
  return {
    project: (ll) => {
      const p = map.project(ll);
      return { x: p.x, y: p.y };
    },
    unproject: (p) => {
      const ll = map.unproject([p.x, p.y]);
      return [ll.lng, ll.lat];
    },
    getZoom: () => map.getZoom(),
  };
}

/** Re-renders on every camera change so screen-space overlays follow the map. */
export function useMapCamera(map: MlMap): Camera {
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    map.on('move', tick);
    map.on('resize', tick);
    return () => {
      map.off('move', tick);
      map.off('resize', tick);
    };
  }, [map]);
  return useMemo(() => cameraOf(map), [map]);
}

function currentInsets(map: MlMap) {
  const { panelHidden, sheetExpanded } = useUi.getState();
  const mobile = window.matchMedia?.(MOBILE_QUERY).matches ?? false;
  return mapInsets(mobile, panelHidden, sheetExpanded, map.getContainer().clientHeight);
}

/** Room around the cutout when showing it whole: 1em. */
const FIT_MARGIN_PX = 16;

/** Shows the whole cutout as large as fits, centered in the part of the map not covered by panels. */
export function fitCutout(map: MlMap, cut: Cutout = currentFrame(useProject.getState()).cut): void {
  const el = map.getContainer();
  const pad = currentInsets(map);
  const w = Math.max(100 + 2 * FIT_MARGIN_PX, el.clientWidth - pad.left - pad.right);
  const h = Math.max(100 + 2 * FIT_MARGIN_PX, el.clientHeight - pad.top - pad.bottom);
  map.jumpTo({
    center: cut.center,
    zoom: zoomToFit(cut, w - 2 * FIT_MARGIN_PX, h - 2 * FIT_MARGIN_PX, 1),
    bearing: cut.bearing,
    padding: pad,
  });
}

/** Turns the map to a new bearing while the cutout stays where it is on screen. */
export function rotateAroundCutout(map: MlMap, cut: Cutout): void {
  const before = map.project(cut.center);
  map.jumpTo({ bearing: cut.bearing });
  const after = map.project(cut.center);
  map.panBy([after.x - before.x, after.y - before.y], { animate: false });
}

/** The part of the map not covered by panels, in px relative to the map container. */
export function visibleBox(map: MlMap): Box {
  const el = map.getContainer();
  const pad = currentInsets(map);
  return {
    left: pad.left,
    top: pad.top,
    width: Math.max(100, el.clientWidth - pad.left - pad.right),
    height: Math.max(100, el.clientHeight - pad.top - pad.bottom),
  };
}

/** Makes the cutout match what is visible now (with a margin), keeping a fixed ratio. */
export function cutoutFromView(map: MlMap): Cutout {
  const { ratio, cut } = currentFrame(useProject.getState());
  const box = fitRatio(inset(visibleBox(map), 0.06), ratio);
  return cutoutFromBox(cameraOf(map), box, cut.bearing);
}
