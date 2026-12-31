import type { LngLat } from '../map/cutout';

/** An OpenStreetMap element. Only this reference is saved; the outline is fetched again. */
export type OsmRef = { type: 'N' | 'W' | 'R'; id: number };

export type ObjectKind = 'area' | 'line' | 'point' | 'label';

export const SYMBOLS = ['circle', 'square', 'triangle', 'star', 'pin'] as const;
export type SymbolName = (typeof SYMBOLS)[number];

export const FONTS = ['sans', 'serif', 'mono'] as const;
export type FontName = (typeof FONTS)[number];

export const FONT_STACKS: Record<FontName, string> = {
  sans: 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
};

export type ObjectStyle = {
  fill: string;
  fillOpacity: number;
  stroke: string;
  strokeOpacity: number;
  /** Screen/CSS pixels; the export scales it with the dpi. */
  strokeWidth: number;
  dash: boolean;
  symbol: SymbolName;
  color: string;
  /** Point symbol size in CSS pixels. */
  size: number;
};

export type LabelStyle = {
  show: boolean;
  text: string;
  /** In points (CSS px at 96 dpi = 0.75 pt; kept simple: treated as px on screen). */
  size: number;
  bold: boolean;
  italic: boolean;
  font: FontName;
  color: string;
  halo: boolean;
  /** Offset from the anchor in CSS pixels, set by dragging the label. */
  dx: number;
  dy: number;
};

export type MapObject = {
  id: string;
  kind: ObjectKind;
  name: string;
  /** What Nominatim calls it, e.g. "park" or "railway station". */
  category?: string;
  osm?: OsmRef;
  /** Free labels only: where the label sits. */
  position?: LngLat;
  /** Areas and lines too small to see: drawn as a point symbol at their centre instead. */
  asPoint?: boolean;
  style: ObjectStyle;
  label: LabelStyle;
};

export const PALETTE = [
  '#2563eb',
  '#dc2626',
  '#ea580c',
  '#ca8a04',
  '#16a34a',
  '#0d9488',
  '#7c3aed',
  '#1b1f24',
  '#ffffff',
] as const;

/** A darker shade of a palette colour for label text. */
const LABEL_COLORS: Record<string, string> = {
  '#2563eb': '#1e3a8a',
  '#dc2626': '#7f1d1d',
  '#ea580c': '#7c2d12',
  '#ca8a04': '#713f12',
  '#16a34a': '#14532d',
  '#0d9488': '#134e4a',
  '#7c3aed': '#4c1d95',
};

const HIGHLIGHT_COLORS = PALETTE.slice(0, 7);

export function defaultStyle(kind: ObjectKind, index: number): ObjectStyle {
  const color = HIGHLIGHT_COLORS[index % HIGHLIGHT_COLORS.length] as string;
  return {
    fill: color,
    fillOpacity: kind === 'area' ? 0.2 : 0,
    stroke: color,
    strokeOpacity: 1,
    strokeWidth: kind === 'line' ? 4 : 2.5,
    dash: false,
    symbol: 'circle',
    color,
    size: 18,
  };
}

export function defaultLabel(text: string, kind: ObjectKind, style: ObjectStyle): LabelStyle {
  return {
    show: true,
    text,
    size: kind === 'area' ? 16 : 14,
    bold: kind !== 'point',
    italic: false,
    font: 'sans',
    color: kind === 'label' ? '#1b1f24' : (LABEL_COLORS[style.color] ?? '#1b1f24'),
    halo: true,
    dx: 0,
    dy: 0,
  };
}

/** How the object is drawn: an area or line switched to "show as point" is drawn as a point. */
export function shownAs(o: Pick<MapObject, 'kind' | 'asPoint'>): ObjectKind {
  return o.asPoint && (o.kind === 'area' || o.kind === 'line') ? 'point' : o.kind;
}

export function osmRefString(ref: OsmRef): string {
  return `${ref.type}${ref.id}`;
}

/** Relative luminance-ish brightness, 0 (black) to 1 (white). */
export function brightness(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}
