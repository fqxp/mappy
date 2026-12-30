import { brightness, FONT_STACKS, type MapObject, type SymbolName, shownAs } from './model';

/**
 * Drawing of point symbols and labels on a 2D canvas. The same code draws the screen overlay and,
 * later, the export, so both look identical. All sizes are CSS pixels times `scale`.
 */

/** A symbol path centred on 0,0; `r` is half the symbol size. Pins have their tip at 0,0. */
export function symbolPath(symbol: SymbolName, r: number): Path2D {
  const p = new Path2D();
  switch (symbol) {
    case 'square': {
      const a = r * 0.9;
      p.rect(-a, -a, 2 * a, 2 * a);
      break;
    }
    case 'triangle': {
      const a = r * 1.15;
      p.moveTo(0, -a);
      p.lineTo(a * 0.87, a * 0.5);
      p.lineTo(-a * 0.87, a * 0.5);
      p.closePath();
      break;
    }
    case 'star': {
      for (let i = 0; i < 10; i++) {
        const angle = ((-90 + i * 36) * Math.PI) / 180;
        const rr = i % 2 ? r * 0.48 : r * 1.15;
        const x = Math.cos(angle) * rr;
        const y = Math.sin(angle) * rr;
        if (i === 0) p.moveTo(x, y);
        else p.lineTo(x, y);
      }
      p.closePath();
      break;
    }
    case 'pin': {
      p.moveTo(0, 0);
      p.bezierCurveTo(-r * 0.25, -r * 0.7, -r, -r * 1.1, -r, -r * 1.7);
      p.arc(0, -r * 1.7, r, Math.PI, 0);
      p.bezierCurveTo(r, -r * 1.1, r * 0.25, -r * 0.7, 0, 0);
      p.closePath();
      break;
    }
    default:
      p.arc(0, 0, r, 0, Math.PI * 2);
  }
  return p;
}

/** How far above the anchor a point's label sits (CSS px, before scaling). */
export function labelLift(symbol: SymbolName, size: number): number {
  const r = size / 2;
  return symbol === 'pin' ? r * 2.7 + 6 : r * 1.15 + 6;
}

export type DrawItem = {
  object: MapObject;
  /** Anchor in canvas pixels (already scaled). */
  x: number;
  y: number;
};

export type HitBox = {
  id: string;
  kind: 'label' | 'symbol';
  left: number;
  top: number;
  right: number;
  bottom: number;
};

export function labelFont(o: MapObject, scale: number): string {
  const { label } = o;
  return `${label.italic ? 'italic ' : ''}${label.bold ? 700 : 500} ${label.size * scale}px ${FONT_STACKS[label.font]}`;
}

/** Draws symbols first, then all labels on top. Returns boxes for hit testing (canvas px). */
export function drawObjects(
  ctx: CanvasRenderingContext2D,
  items: DrawItem[],
  scale: number,
  /** Object under the pointer in the panel: drawn with a bright glow. */
  highlight?: string,
): HitBox[] {
  const boxes: HitBox[] = [];
  const glow = (draw: () => void) => {
    ctx.save();
    ctx.shadowColor = 'rgba(255, 255, 255, 0.95)';
    ctx.shadowBlur = 14 * scale;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    draw();
    ctx.restore();
  };

  for (const { object: o, x, y } of items) {
    if (shownAs(o) !== 'point') continue;
    const r = (o.style.size / 2) * scale;
    ctx.save();
    ctx.translate(x, y);
    const path = symbolPath(o.style.symbol, r);
    if (o.id === highlight) glow(() => ctx.fill(symbolPath(o.style.symbol, r * 1.6)));
    ctx.fillStyle = o.style.color;
    ctx.fill(path);
    ctx.lineWidth = 2.5 * scale;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffffff';
    ctx.stroke(path);
    ctx.restore();
    const top = o.style.symbol === 'pin' ? y - r * 2.8 : y - r * 1.2;
    boxes.push({
      id: o.id,
      kind: 'symbol',
      left: x - r * 1.2,
      right: x + r * 1.2,
      top,
      bottom: y + r * 1.2,
    });
  }

  for (const { object: o, x, y } of items) {
    const { label } = o;
    if (!label.show || !label.text.trim()) continue;
    ctx.save();
    ctx.font = labelFont(o, scale);
    ctx.textAlign = 'center';
    const isPoint = shownAs(o) === 'point';
    ctx.textBaseline = isPoint ? 'bottom' : 'middle';
    const lx = x + label.dx * scale;
    const ly = y + (label.dy - (isPoint ? labelLift(o.style.symbol, o.style.size) : 0)) * scale;
    const lines = label.text.split('\n');
    const lineHeight = label.size * 1.2 * scale;
    if (o.id === highlight && o.kind === 'label') {
      const w = Math.max(...lines.map((line) => ctx.measureText(line).width)) + 12 * scale;
      const h = lines.length * lineHeight + 6 * scale;
      glow(() => ctx.fillRect(lx - w / 2, ly - h / 2, w, h));
    }
    // Multi-line labels grow upwards for points, around the anchor otherwise.
    const firstY = isPoint
      ? ly - (lines.length - 1) * lineHeight
      : ly - ((lines.length - 1) * lineHeight) / 2;
    let width = 0;
    lines.forEach((line, i) => {
      const ty = firstY + i * lineHeight;
      if (label.halo) {
        ctx.lineWidth = Math.max(3, label.size * 0.22) * scale;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = brightness(label.color) < 0.55 ? '#ffffff' : '#16191d';
        ctx.strokeText(line, lx, ty);
      }
      ctx.fillStyle = label.color;
      ctx.fillText(line, lx, ty);
      width = Math.max(width, ctx.measureText(line).width);
    });
    ctx.restore();
    const height = lines.length * lineHeight;
    const top = isPoint ? ly - height : ly - height / 2;
    const pad = 4 * scale;
    boxes.push({
      id: o.id,
      kind: 'label',
      left: lx - width / 2 - pad,
      right: lx + width / 2 + pad,
      top: top - pad,
      bottom: top + height + pad,
    });
  }
  return boxes;
}

/** The topmost box at a point (labels win over symbols). */
export function hitTest(boxes: HitBox[], x: number, y: number): HitBox | undefined {
  for (let i = boxes.length - 1; i >= 0; i--) {
    const b = boxes[i] as HitBox;
    if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) return b;
  }
  return undefined;
}
