import type { Map as MlMap } from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { useT } from '../i18n';
import { anchorOfObject, openEditor, pickAt } from '../objects/actions';
import { type DrawItem, drawObjects, type HitBox, hitTest } from '../objects/draw';
import { geometryOf, useGeometries } from '../state/geometries';
import { currentFrame, useProject, visibleObjects } from '../state/project';
import { useUi } from '../state/ui';
import {
  ensureHoverLayers,
  ensureObjectLayers,
  hoverFeatures,
  OBJECT_LAYERS,
  objectFeatures,
  setHoverData,
  setObjectData,
} from './objectLayers';

const CLICK_TOLERANCE_PX = 5;

/**
 * Highlighted objects: areas and lines as MapLibre layers, point symbols and labels on a canvas
 * above the map. Labels can be dragged; clicking an object opens its editor.
 */
export function ObjectLayer({ map }: { map: MlMap }) {
  const { t, lang } = useT();
  const pickMode = useUi((s) => s.pickMode);
  const setPickMode = useUi((s) => s.setPickMode);
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxes = useRef<HitBox[]>([]);
  const langRef = useRef(lang);
  langRef.current = lang;

  // Areas and lines: keep the GeoJSON source in sync, also across style changes.
  useEffect(() => {
    const sync = () => {
      // Not map.isStyleLoaded(): that stays false while tiles load, which skipped updates right
      // after adding an object or switching styles. Before the style itself has loaded,
      // addSource throws; 'style.load' calls sync again then.
      try {
        ensureObjectLayers(map);
        ensureHoverLayers(map);
      } catch {
        return;
      }
      const s = useProject.getState();
      setObjectData(map, objectFeatures(visibleObjects(s, currentFrame(s)), geometryOf));
      const hover = useUi.getState().hover;
      if (hover?.kind === 'place') {
        setHoverData(map, hoverFeatures({ mode: 'preview', geometry: hover.place.geometry }));
      } else if (hover?.kind === 'object') {
        const object = s.objects.find((o) => o.id === hover.id);
        const geometry = geometryOf(hover.id);
        setHoverData(
          map,
          hoverFeatures(object && geometry ? { mode: 'object', object, geometry } : null),
        );
      } else setHoverData(map, hoverFeatures(null));
    };
    map.on('style.load', sync);
    const unsubProject = useProject.subscribe(sync);
    const unsubGeometries = useGeometries.subscribe(sync);
    const unsubUi = useUi.subscribe((s, prev) => {
      if (s.hover !== prev.hover) sync();
    });
    sync();
    return () => {
      map.off('style.load', sync);
      unsubProject();
      unsubGeometries();
      unsubUi();
    };
  }, [map]);

  // Points and labels: redraw the canvas whenever the map or the objects change.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let frame = 0;
    const draw = () => {
      frame = 0;
      const container = map.getContainer();
      const dpr = window.devicePixelRatio || 1;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const s = useProject.getState();
      const items: DrawItem[] = [];
      for (const o of visibleObjects(s, currentFrame(s))) {
        const anchor = anchorOfObject(o);
        if (!anchor) continue;
        const p = map.project(anchor);
        items.push({ object: o, x: p.x * dpr, y: p.y * dpr });
      }
      const hover = useUi.getState().hover;
      const highlight = hover?.kind === 'object' ? hover.id : undefined;
      boxes.current = drawObjects(ctx, items, dpr, highlight).map((b) => ({
        ...b,
        left: b.left / dpr,
        right: b.right / dpr,
        top: b.top / dpr,
        bottom: b.bottom / dpr,
      }));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    map.on('move', schedule);
    map.on('resize', schedule);
    const unsubProject = useProject.subscribe(schedule);
    const unsubGeometries = useGeometries.subscribe(schedule);
    const unsubHover = useUi.subscribe((s, prev) => {
      if (s.hover !== prev.hover) schedule();
    });
    // Web fonts may arrive after the first draw.
    document.fonts?.addEventListener?.('loadingdone', schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      map.off('move', schedule);
      map.off('resize', schedule);
      unsubProject();
      unsubGeometries();
      unsubHover();
      document.fonts?.removeEventListener?.('loadingdone', schedule);
    };
  }, [map]);

  // Dragging labels, clicking points and labels.
  useEffect(() => {
    const container = map.getContainer();
    const root = container.parentElement ?? container;
    let drag: {
      id: string;
      pointerId: number;
      start: { x: number; y: number };
      last: { x: number; y: number };
      moved: boolean;
      isLabel: boolean;
    } | null = null;

    const local = (e: PointerEvent) => {
      const r = container.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const onDown = (e: PointerEvent) => {
      const { drawMode, pickMode } = useUi.getState();
      if (drawMode || pickMode || e.button !== 0 || (e.pointerType === 'mouse' && e.shiftKey))
        return;
      if (!(e.target as Element | null)?.closest?.('.maplibregl-canvas-container')) return;
      const p = local(e);
      const hit = hitTest(boxes.current, p.x, p.y);
      if (!hit) return;
      e.preventDefault();
      e.stopPropagation();
      map.dragPan.disable();
      drag = {
        id: hit.id,
        pointerId: e.pointerId,
        start: p,
        last: p,
        moved: false,
        isLabel: hit.kind === 'label',
      };
    };

    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const p = local(e);
      if (!drag.moved && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < CLICK_TOLERANCE_PX)
        return;
      drag.moved = true;
      if (!drag.isLabel) return;
      const s = useProject.getState();
      const o = s.objects.find((x) => x.id === drag?.id);
      if (!o) return;
      if (o.kind === 'label' && o.position) {
        const ll = map.unproject([p.x, p.y]);
        s.updateObject(o.id, { position: [ll.lng, ll.lat] });
      } else {
        s.updateLabel(o.id, {
          dx: o.label.dx + p.x - drag.last.x,
          dy: o.label.dy + p.y - drag.last.y,
        });
      }
      drag.last = p;
    };

    const onUp = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      if (!useUi.getState().drawMode) map.dragPan.enable();
      if (!drag.moved) openEditor(drag.id);
      drag = null;
    };

    // Free labels are dragged by their position, so keep the grab offset out of it.
    root.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    // Clicks on areas and lines open their editor; in pick mode a click asks OSM what is there.
    const onClick = (e: {
      point: { x: number; y: number };
      lngLat: { lng: number; lat: number };
    }) => {
      const ui = useUi.getState();
      if (ui.drawMode) return;
      if (ui.pickMode) {
        ui.setPickMode(false);
        ui.setPanelTab('objects');
        ui.setSheetExpanded(true);
        void pickAt([e.lngLat.lng, e.lngLat.lat], map.getZoom() + 1, langRef.current);
        return;
      }
      const layers = OBJECT_LAYERS.filter((l) => map.getLayer(l));
      const hit = map.queryRenderedFeatures([e.point.x, e.point.y], { layers })[0];
      const id = hit?.properties?.id;
      if (typeof id === 'string') openEditor(id);
    };
    map.on('click', onClick);

    return () => {
      root.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      map.off('click', onClick);
    };
  }, [map]);

  // Crosshair cursor and Esc while picking.
  useEffect(() => {
    const root = map.getContainer().parentElement;
    if (root) root.dataset.picking = String(pickMode);
    if (!pickMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickMode(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [map, pickMode, setPickMode]);

  return (
    <>
      <canvas ref={canvasRef} className="object-canvas" />
      {pickMode && (
        <div className="map-hint" role="status">
          <span>{coarse ? t.objects.pickHintTouch : t.objects.pickHint}</span>
          <button type="button" className="link-button" onClick={() => setPickMode(false)}>
            {t.cancel}
          </button>
        </div>
      )}
    </>
  );
}
