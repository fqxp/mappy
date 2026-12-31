import type { FeatureCollection } from 'geojson';
import { Map as MlMap } from 'maplibre-gl';
import '../map/maplibreSetup';
import { applyBaseToggles, snapshotVisibility } from '../map/baseLayers';
import { ensureObjectLayers, objectFeatures, setObjectData } from '../map/objectLayers';
import { findRenderer } from '../map/renderers';
import { anchorOfObject } from '../objects/actions';
import { geometryOf } from '../state/geometries';
import { type Frame, type ProjectState, visibleObjects } from '../state/project';
import { detailFactor, hairlineDevicePx, hairlines, scaleStyle, thinLines } from './detail';
import {
  type ExportSize,
  exportZoom,
  fullRegion,
  imageProjector,
  imageUnprojector,
  planTiles,
  type Region,
} from './layout';
import { drawOverlay, type Overlay } from './overlay';
import { createPngEncoder } from './png';

export type RenderJob = {
  project: ProjectState;
  frame: Frame;
  size: ExportSize;
  /** Zoom levels added to (or taken from) the map, sizes kept at print size. */
  detail: number;
  lang: string;
  signal?: AbortSignal;
  /** Called after each tile with the share done, 0 to 1. */
  onProgress?: (share: number) => void;
};

export class ExportError extends Error {
  constructor(readonly reason: 'aborted' | 'webgl' | 'style' | 'timeout' | 'canvas') {
    super(reason);
  }
}

const TILE_TIMEOUT_MS = 90_000;

/** Waits until the map has drawn everything for the current camera. */
function idle(map: MlMap, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (err?: Error) => {
      clearTimeout(timer);
      map.off('idle', onIdle);
      signal?.removeEventListener('abort', onAbort);
      if (err) reject(err);
      else resolve();
    };
    const onIdle = () => done();
    const onAbort = () => done(new ExportError('aborted'));
    const timer = setTimeout(() => done(new ExportError('timeout')), TILE_TIMEOUT_MS);
    map.on('idle', onIdle);
    signal?.addEventListener('abort', onAbort);
    map.triggerRepaint();
  });
}

function styleLoaded(map: MlMap, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new ExportError('aborted'));
    signal?.addEventListener('abort', onAbort, { once: true });
    map.once('style.load', () => resolve());
    // Tile errors after the style has loaded are left to MapLibre's retries.
    map.once('error', () => {
      if (!map.isStyleLoaded()) reject(new ExportError('style'));
    });
  });
}

/** Object lines are sized in print px; the map draws with fewer px per CSS px at more detail. */
function scaleObjectLines(data: FeatureCollection, k: number): FeatureCollection {
  if (k === 1) return data;
  return {
    ...data,
    features: data.features.map((f) => ({
      ...f,
      properties: { ...f.properties, strokeWidth: (f.properties?.strokeWidth ?? 0) * k },
    })),
  };
}

/**
 * Renders a region of a frame's export image strip by strip: a hidden map draws tile by tile at
 * the render pixel ratio, then each strip gets the overlay (points, labels, credit, wind rose).
 */
async function renderRegion(
  job: RenderJob,
  region: Region,
  onStrip: (ctx: CanvasRenderingContext2D, y: number, height: number) => Promise<void> | void,
): Promise<void> {
  const { project, frame, size, lang, signal } = job;
  const cut = frame.cut;
  const k = detailFactor(job.detail);
  if (signal?.aborted) throw new ExportError('aborted');
  await document.fonts?.ready;

  const style = await findRenderer(project.renderer)
    .load(lang)
    .catch(() => {
      throw new ExportError('style');
    });
  const plan = planTiles(size, job.detail, region);
  const first = plan.rows[0]?.tiles[0];
  if (!first) throw new ExportError('canvas');

  const container = document.createElement('div');
  container.setAttribute('aria-hidden', 'true');
  Object.assign(container.style, {
    position: 'fixed',
    left: '-100000px',
    top: '0',
    width: `${first.cssW}px`,
    height: `${first.cssH}px`,
    pointerEvents: 'none',
  });
  document.body.append(container);

  let map: MlMap | undefined;
  try {
    const zoom = exportZoom(cut, size.width / plan.pixelRatio);
    try {
      map = new MlMap({
        container,
        style,
        // Also works for styles given by URL; MapLibre fetches those itself.
        transformStyle: (_prev, next) =>
          hairlines(
            scaleStyle(job.detail > 0 ? thinLines(next) : next, k),
            hairlineDevicePx(size.dpi) / plan.pixelRatio,
          ),
        center: cut.center,
        zoom,
        bearing: cut.bearing,
        pixelRatio: plan.pixelRatio,
        maxZoom: 24,
        interactive: false,
        attributionControl: false,
        fadeDuration: 0,
        canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true },
      });
    } catch {
      throw new ExportError('webgl');
    }
    const m = map;
    await styleLoaded(m, signal);
    m.setProjection({ type: 'mercator' });
    applyBaseToggles(
      m,
      { names: project.baseNames, pois: project.basePois },
      snapshotVisibility(m.getStyle()?.layers ?? []),
    );
    const objects = visibleObjects(project, frame);
    ensureObjectLayers(m);
    setObjectData(m, scaleObjectLines(objectFeatures(objects, geometryOf), k));
    if (Math.abs(m.getPixelRatio() - plan.pixelRatio) > 1e-6) throw new ExportError('canvas');

    const overlay: Overlay = {
      objects: objects.flatMap((object) => {
        const anchor = anchorOfObject(object);
        return anchor ? [{ object, anchor }] : [];
      }),
      credit: project.credit ? findRenderer(project.renderer).credit : null,
      windRose: project.windRose ? cut.bearing : null,
    };
    const project2image = imageProjector(cut, size);
    const image2place = imageUnprojector(cut, size);
    const total = plan.rows.reduce((n, r) => n + r.tiles.length, 0);
    let done = 0;

    for (const row of plan.rows) {
      const strip = document.createElement('canvas');
      strip.width = region.width;
      strip.height = row.height;
      const ctx = strip.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new ExportError('canvas');
      for (const tile of row.tiles) {
        if (signal?.aborted) throw new ExportError('aborted');
        const center = image2place({ x: tile.x + plan.tileW / 2, y: tile.y + plan.tileH / 2 });
        m.jumpTo({ center, zoom, bearing: cut.bearing });
        await idle(m, signal);
        ctx.drawImage(m.getCanvas(), tile.x - region.x, 0);
        done++;
        job.onProgress?.(done / total);
      }
      ctx.save();
      ctx.translate(-region.x, -row.y);
      drawOverlay(ctx, overlay, size, project2image);
      ctx.restore();
      await onStrip(ctx, row.y - region.y, row.height);
      strip.width = 0; // free the memory now, not at the next GC
    }
  } finally {
    map?.remove();
    container.remove();
  }
}

/** The whole frame as a PNG, encoded strip by strip so no canvas holds the whole image. */
export async function renderFrame(job: RenderJob): Promise<Blob> {
  const { size } = job;
  const png = createPngEncoder(size.width, size.height, size.dpi);
  await renderRegion(job, fullRegion(size), (ctx, _y, height) =>
    png.addRows(ctx.getImageData(0, 0, size.width, height).data, height),
  );
  return png.finish();
}

/** A piece of the export around its center, at full export resolution, for the dialog preview. */
export async function renderPreview(job: RenderJob, width: number, height: number) {
  const { size } = job;
  const w = Math.min(size.width, Math.round(width));
  const h = Math.min(size.height, Math.round(height));
  const region: Region = {
    x: Math.floor((size.width - w) / 2),
    y: Math.floor((size.height - h) / 2),
    width: w,
    height: h,
  };
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const out = canvas.getContext('2d');
  if (!out) throw new ExportError('canvas');
  await renderRegion(job, region, (ctx, y) => out.drawImage(ctx.canvas, 0, y));
  return canvas;
}
