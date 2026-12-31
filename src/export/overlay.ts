import type { LngLat } from '../map/cutout';
import { type DrawItem, drawObjects } from '../objects/draw';
import type { MapObject } from '../objects/model';
import type { ExportSize } from './layout';

/** The north arrow, shared with the on-screen wind rose (viewBox -20 -26 40 52). */
export const NORTH_ARROW_PATH = 'M0 -12 L7 12 L0 7 L-7 12 Z';

export type Overlay = {
  objects: { object: MapObject; anchor: LngLat }[];
  credit: string | null;
  /** Bearing for the wind rose, or null for none. */
  windRose: number | null;
};

/**
 * Draws points, labels, the credit and the wind rose over the rendered map, in image device px.
 * The same drawing code as on screen, scaled by the pixel ratio, so the export matches it.
 */
export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  overlay: Overlay,
  size: ExportSize,
  project: (ll: LngLat) => { x: number; y: number },
): void {
  const s = size.pixelRatio;
  const items: DrawItem[] = overlay.objects.map(({ object, anchor }) => ({
    object,
    ...project(anchor),
  }));
  drawObjects(ctx, items, s);
  if (overlay.windRose !== null) drawWindRose(ctx, size, overlay.windRose);
  if (overlay.credit) drawCredit(ctx, size, overlay.credit);
}

function drawWindRose(ctx: CanvasRenderingContext2D, size: ExportSize, bearing: number): void {
  const s = size.pixelRatio;
  ctx.save();
  // Same place as on screen: 8 px from the top right, a 40 × 52 box.
  ctx.translate(size.width - (8 + 20) * s, (8 + 26) * s);
  ctx.scale(s, s);
  ctx.rotate((-bearing * Math.PI) / 180);
  const arrow = new Path2D(NORTH_ARROW_PATH);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#1b1f24';
  ctx.fill(arrow);
  ctx.stroke(arrow);
  ctx.font = '700 11px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = 2.5;
  ctx.strokeText('N', 0, -15);
  ctx.fillText('N', 0, -15);
  ctx.restore();
}

function drawCredit(ctx: CanvasRenderingContext2D, size: ExportSize, text: string): void {
  const s = size.pixelRatio;
  ctx.save();
  ctx.font = `${10 * s}px Inter, system-ui, sans-serif`;
  const padX = 5 * s;
  const maxText = size.width - 8 * s - 2 * padX;
  let shown = text;
  while (shown.length > 1 && ctx.measureText(shown).width > maxText)
    shown = `${shown.slice(0, -2)}…`;
  const w = ctx.measureText(shown).width + 2 * padX;
  const h = 15 * s; // 10 px at line-height 1.5
  const x = size.width - 4 * s - w;
  const y = size.height - 4 * s - h;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 3 * s);
  ctx.fill();
  ctx.fillStyle = '#333333';
  ctx.textBaseline = 'middle';
  ctx.fillText(shown, x + padX, y + h / 2 + 0.5 * s);
  ctx.restore();
}
