import { Map as MlMap } from 'maplibre-gl';
import '../map/maplibreSetup';
import { applyBaseToggles, snapshotVisibility } from '../map/baseLayers';
import { ensureObjectLayers, objectFeatures, setObjectData } from '../map/objectLayers';
import { findRenderer } from '../map/renderers';
import { anchorOfObject } from '../objects/actions';
import { geometryOf } from '../state/geometries';
import { type Frame, type ProjectState, visibleObjects } from '../state/project';
import { type ExportSize, exportZoom, imageProjector, imageUnprojector, planTiles } from './layout';
import { drawOverlay, type Overlay } from './overlay';
import { createPngEncoder } from './png';

export type RenderJob = {
  project: ProjectState;
  frame: Frame;
  size: ExportSize;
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

/**
 * Renders one frame to a PNG: a hidden map draws the image tile by tile at the export's pixel
 * ratio; each strip of tiles gets the overlay and goes straight into the PNG encoder.
 */
export async function renderFrame(job: RenderJob): Promise<Blob> {
  const { project, frame, size, lang, signal } = job;
  const cut = frame.cut;
  if (signal?.aborted) throw new ExportError('aborted');
  await document.fonts?.ready;

  const style = await findRenderer(project.renderer)
    .load(lang)
    .catch(() => {
      throw new ExportError('style');
    });
  const plan = planTiles(size);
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
    const zoom = exportZoom(cut, size.width / size.pixelRatio);
    try {
      map = new MlMap({
        container,
        style,
        center: cut.center,
        zoom,
        bearing: cut.bearing,
        pixelRatio: size.pixelRatio,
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
    setObjectData(m, objectFeatures(objects, geometryOf));
    if (Math.abs(m.getPixelRatio() - size.pixelRatio) > 1e-6) throw new ExportError('canvas');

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
    const png = createPngEncoder(size.width, size.height, size.dpi);
    const total = plan.rows.reduce((n, r) => n + r.tiles.length, 0);
    let done = 0;

    for (const row of plan.rows) {
      const strip = document.createElement('canvas');
      strip.width = size.width;
      strip.height = row.height;
      const ctx = strip.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new ExportError('canvas');
      for (const tile of row.tiles) {
        if (signal?.aborted) throw new ExportError('aborted');
        const center = image2place({ x: tile.x + plan.tileW / 2, y: tile.y + plan.tileH / 2 });
        m.jumpTo({ center, zoom, bearing: cut.bearing });
        await idle(m, signal);
        ctx.drawImage(m.getCanvas(), tile.x, 0);
        done++;
        job.onProgress?.(done / total);
      }
      ctx.save();
      ctx.translate(0, -row.y);
      drawOverlay(ctx, overlay, size, project2image);
      ctx.restore();
      await png.addRows(ctx.getImageData(0, 0, size.width, row.height).data, row.height);
      strip.width = 0; // free the memory now, not at the next GC
    }
    return await png.finish();
  } finally {
    map?.remove();
    container.remove();
  }
}
