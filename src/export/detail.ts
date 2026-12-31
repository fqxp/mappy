import { HAIRLINE } from '../map/renderers';
import type { StyleSpecification } from '../map/types';

/**
 * "Detail" for exports. Map styles pick what to draw by zoom level, so showing more detail at the
 * same paper size means rendering at a higher zoom. On its own that would shrink every line and
 * label; scaling the style's sizes by the same factor keeps them at their printed size.
 */
export const DETAIL_LEVELS = [-1, 0, 1, 2] as const;
export type Detail = (typeof DETAIL_LEVELS)[number];

/** Factor by which the map is magnified (and its sizes scaled back). */
export const detailFactor = (d: number): number => 2 ** d;

/** Paint and layout properties measured in pixels. Translations and dash arrays are left alone. */
const SIZE_PROPS = new Set([
  'line-width',
  'line-gap-width',
  'line-offset',
  'line-blur',
  'text-size',
  'text-halo-width',
  'text-halo-blur',
  'icon-size',
  'icon-halo-width',
  'icon-halo-blur',
  'circle-radius',
  'circle-stroke-width',
  'circle-blur',
  'symbol-spacing',
]);

type Json = unknown;

const isZoom = (x: Json) => Array.isArray(x) && x[0] === 'zoom';

/**
 * Turns a size meant for zoom z into one for the map rendered `shift` levels higher with
 * k = 2^shift times smaller pixels: the value the style gives at the normal zoom, times k.
 * Styles grow road widths with zoom; without the shift, more detail meant thicker lines.
 * Zoom expressions must stay at the top level of a property, so `interpolate` and `step` get
 * their stops moved and outputs scaled instead of being wrapped.
 */
export function scaleValue(v: Json, k: number, shift = Math.log2(k)): Json {
  if (typeof v === 'number') return v * k;
  if (Array.isArray(v)) {
    const [op] = v;
    if (op === 'interpolate' || op === 'interpolate-hcl' || op === 'interpolate-lab') {
      const byZoom = isZoom(v[2]);
      return v.map((x, i) => {
        if (i < 3) return x;
        if (i % 2 === 1) return byZoom && typeof x === 'number' ? x + shift : x;
        return scaleValue(x, k, shift);
      });
    }
    if (op === 'step') {
      const byZoom = isZoom(v[1]);
      return v.map((x, i) => {
        if (i < 2) return x;
        if (i % 2 === 1) return byZoom && typeof x === 'number' ? x + shift : x;
        return scaleValue(x, k, shift);
      });
    }
    if (typeof op === 'string') return ['*', v, k];
    return v;
  }
  if (v && typeof v === 'object' && 'stops' in v) {
    // Legacy function: { stops: [[input, output], …] }; zoom functions have no `property`,
    // zoom-and-property functions have { zoom, value } inputs.
    const f = v as { stops: [Json, Json][]; property?: string };
    const moveInput = (input: Json): Json => {
      if (!f.property && typeof input === 'number') return input + shift;
      if (input && typeof input === 'object' && 'zoom' in input) {
        const zi = input as { zoom: number; value: Json };
        return { ...zi, zoom: zi.zoom + shift };
      }
      return input;
    };
    return {
      ...f,
      stops: f.stops.map(([input, out]) => [moveInput(input), scaleValue(out, k, shift)]),
    };
  }
  return v;
}

function scaleProps(props: Record<string, Json> | undefined, k: number) {
  if (!props) return props;
  const out: Record<string, Json> = {};
  for (const [key, value] of Object.entries(props)) {
    out[key] = SIZE_PROPS.has(key) ? scaleValue(value, k) : value;
  }
  return out;
}

/** The style with every pixel size multiplied by k. */
export function scaleStyle(style: StyleSpecification, k: number): StyleSpecification {
  if (k === 1) return style;
  const layers = style.layers.map((l) => {
    const layer = l as typeof l & { paint?: Record<string, Json>; layout?: Record<string, Json> };
    return {
      ...layer,
      ...(layer.paint ? { paint: scaleProps(layer.paint, k) } : {}),
      ...(layer.layout ? { layout: scaleProps(layer.layout, k) } : {}),
    };
  }) as StyleSpecification['layers'];
  return { ...style, layers };
}

/** Source layers with streets, railways and runways: lines that stand for something wide. */
const STREET_LAYERS = new Set(['transportation', 'aeroway', 'streets', 'Verkehrslinie']);

/** A typical value of a width: the number itself, or the middle output of a zoom curve. */
function typicalWidth(v: Json): number | undefined {
  if (typeof v === 'number') return v;
  if (Array.isArray(v) && (v[0] === 'interpolate' || v[0] === 'step')) {
    const start = v[0] === 'interpolate' ? 4 : 2;
    const outs = v.filter((x, i) => i >= start && i % 2 === 0 && typeof x === 'number');
    return outs[Math.floor(outs.length / 2)] as number | undefined;
  }
  if (v && typeof v === 'object' && 'stops' in v) {
    const outs = (v as { stops: [Json, Json][] }).stops.map(([, o]) => o);
    const mid = outs[Math.floor(outs.length / 2)];
    return typeof mid === 'number' ? mid : undefined;
  }
  return undefined;
}

/**
 * For more detail: every line that isn't a street (borders, rivers, outlines, contours…) becomes
 * a 0.1 mm hairline (see `hairlines`). Streets keep their widths. Dashes are measured in
 * line widths, so they are stretched to keep their length.
 */
export function thinLines(style: StyleSpecification): StyleSpecification {
  const layers = style.layers.map((l) => {
    if (l.type !== 'line') return l;
    if ('source-layer' in l && STREET_LAYERS.has(l['source-layer'] as string)) return l;
    const paint = { ...(l.paint as Record<string, Json> | undefined) };
    const width = typicalWidth(paint['line-width'] ?? 1) ?? 1;
    const dash = paint['line-dasharray'];
    if (Array.isArray(dash) && dash.every((d) => typeof d === 'number') && width > 1) {
      paint['line-dasharray'] = dash.map((d) => (d as number) * width);
    }
    paint['line-width'] = 1;
    delete paint['line-gap-width'];
    delete paint['line-blur'];
    return { ...l, metadata: { ...(l.metadata as object | undefined), [HAIRLINE]: true }, paint };
  }) as StyleSpecification['layers'];
  return { ...style, layers };
}

/** Hairlines are 0.1 mm on paper: smooth at high dpi, never thinner than one device pixel. */
export const HAIRLINE_MM = 0.1;
export function hairlineDevicePx(dpi: number): number {
  return Math.max(1, (HAIRLINE_MM / 25.4) * dpi);
}

/**
 * Draws flagged layers exactly `width` render px wide (a hairline, see `hairlineDevicePx`). Dashes are
 * measured in line widths, so they are stretched to keep their length on paper.
 */
export function hairlines(style: StyleSpecification, width: number): StyleSpecification {
  const layers = style.layers.map((l) => {
    if (l.type !== 'line' || !(l.metadata as Record<string, unknown> | undefined)?.[HAIRLINE]) {
      return l;
    }
    const paint = { ...(l.paint as Record<string, Json> | undefined) };
    const before = typicalWidth(paint['line-width'] ?? 1) ?? 1;
    const dash = paint['line-dasharray'];
    if (Array.isArray(dash) && dash.every((d) => typeof d === 'number')) {
      paint['line-dasharray'] = dash.map((d) => ((d as number) * before) / width);
    }
    paint['line-width'] = width;
    return { ...l, paint };
  }) as StyleSpecification['layers'];
  return { ...style, layers };
}
