import type { Map as MlMap } from 'maplibre-gl';
import { useEffect, useState } from 'react';
import { useT } from '../i18n';
import { currentFrame, useProject } from '../state/project';
import { useUi } from '../state/ui';
import { cameraOf } from './camera';
import { type Box, type Point, resizeFromCorner, screenRect } from './cutout';

/** Shorter drags count as a tap and draw nothing. */
const MIN_DRAG_PX = 10;

/** The new cutout for a drag from `start` to `p`, respecting a fixed ratio and the minimum size. */
function draftCut(map: MlMap, start: Point, p: Point) {
  const { cut, ratio } = currentFrame(useProject.getState());
  const sx = p.x >= start.x ? 1 : -1;
  const sy = p.y >= start.y ? 1 : -1;
  return resizeFromCorner(cameraOf(map), cut, ratio, start, sx, sy, p);
}

function boxOf(map: MlMap, start: Point, p: Point): Box {
  const r = screenRect(cameraOf(map), draftCut(map, start, p));
  return { left: r.cx - r.w / 2, top: r.cy - r.h / 2, width: r.w, height: r.h };
}

/**
 * Draws a new cutout by dragging: always while draw mode is on (one finger on touch screens,
 * two fingers still move the map), and with Shift+drag on desktop.
 */
export function DrawLayer({ map }: { map: MlMap }) {
  const { t } = useT();
  const drawMode = useUi((s) => s.drawMode);
  const setDrawMode = useUi((s) => s.setDrawMode);
  const [box, setBox] = useState<Box | null>(null);
  /** Crosshair lines through the pointer while it is ready to draw, or drawing. */
  const [guide, setGuide] = useState<Point | null>(null);
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;

  useEffect(() => {
    if (drawMode) map.dragPan.disable();
    else map.dragPan.enable();
  }, [map, drawMode]);

  useEffect(() => {
    const container = map.getContainer();
    const root = container.parentElement ?? container;
    // Shift+drag is ours, not MapLibre's box zoom.
    map.boxZoom.disable();

    const pointers = new Set<number>();
    let start: Point | null = null;
    let activeId: number | null = null;
    let viaShift = false;
    let shiftHeld = false;

    // Crosshair cursor (CSS) whenever a drag would draw.
    const markReady = () => {
      const ready = useUi.getState().drawMode || shiftHeld || start !== null;
      root.dataset.drawReady = String(ready);
      if (!ready) setGuide(null);
      return ready;
    };

    const local = (e: PointerEvent): Point => {
      const r = container.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const stop = () => {
      start = null;
      activeId = null;
      setBox(null);
      if (viaShift && !useUi.getState().drawMode) map.dragPan.enable();
      viaShift = false;
    };

    const onDown = (e: PointerEvent) => {
      pointers.add(e.pointerId);
      if (pointers.size > 1) {
        // A second finger: give the gesture back to the map (pinch zoom, pan).
        if (start) stop();
        return;
      }
      const onMap = (e.target as Element | null)?.closest?.('.maplibregl-canvas-container');
      if (!onMap || e.button !== 0) return;
      const inDrawMode = useUi.getState().drawMode;
      const shift = e.pointerType === 'mouse' && e.shiftKey;
      if (!inDrawMode && !shift) return;
      if (!inDrawMode) {
        // Must happen before MapLibre sees the mousedown that follows this pointerdown.
        map.dragPan.disable();
        viaShift = true;
      }
      e.preventDefault();
      e.stopPropagation();
      start = local(e);
      activeId = e.pointerId;
      setGuide(start);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') shiftHeld = e.shiftKey;
      const ready = markReady();
      const overMap = (e.target as Element | null)?.closest?.('.maplibregl-canvas-container');
      // Mice and pens get the lines while hovering; fingers only while drawing.
      if (start && e.pointerId === activeId) setGuide(local(e));
      else if (ready && overMap && e.pointerType !== 'touch') setGuide(local(e));
      else if (!start) setGuide(null);
      if (e.pointerId !== activeId || !start) return;
      const p = local(e);
      if (Math.hypot(p.x - start.x, p.y - start.y) >= MIN_DRAG_PX) setBox(boxOf(map, start, p));
    };

    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (e.pointerId !== activeId || !start) return;
      const p = local(e);
      if (Math.hypot(p.x - start.x, p.y - start.y) >= MIN_DRAG_PX) {
        useProject.getState().setCut(draftCut(map, start, p));
        useUi.getState().setDrawMode(false);
      }
      stop();
      markReady();
    };

    const onCancel = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (e.pointerId === activeId) stop();
      markReady();
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Shift') return;
      shiftHeld = e.type === 'keydown';
      markReady();
    };
    const onLeave = () => {
      if (!start) setGuide(null);
    };
    const unsubscribe = useUi.subscribe(markReady);
    markReady();

    root.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    root.addEventListener('pointerleave', onLeave);
    return () => {
      unsubscribe();
      delete root.dataset.drawReady;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [map]);

  useEffect(() => {
    if (!drawMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawMode(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawMode, setDrawMode]);

  return (
    <>
      {guide && (
        <>
          <div className="draw-guide horizontal" style={{ top: guide.y }} aria-hidden="true" />
          <div className="draw-guide vertical" style={{ left: guide.x }} aria-hidden="true" />
        </>
      )}
      {box && (
        <div
          className="draw-box"
          style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
        />
      )}
      {drawMode && (
        <div className="map-hint" role="status">
          <span>{coarse ? t.controls.drawHintTouch : t.controls.drawHint}</span>
          <button type="button" className="link-button" onClick={() => setDrawMode(false)}>
            {t.cancel}
          </button>
        </div>
      )}
    </>
  );
}
