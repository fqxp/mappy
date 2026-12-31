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

/**
 * Multiplies a style value by k. Zoom expressions must stay at the top level of a property, so
 * `interpolate` and `step` get their outputs scaled instead of being wrapped.
 */
export function scaleValue(v: Json, k: number): Json {
  if (typeof v === 'number') return v * k;
  if (Array.isArray(v)) {
    const [op] = v;
    if (op === 'interpolate' || op === 'interpolate-hcl' || op === 'interpolate-lab') {
      return v.map((x, i) => (i >= 4 && i % 2 === 0 ? scaleValue(x, k) : x));
    }
    if (op === 'step') {
      return v.map((x, i) => (i >= 2 && i % 2 === 0 ? scaleValue(x, k) : x));
    }
    if (typeof op === 'string') return ['*', v, k];
    return v;
  }
  if (v && typeof v === 'object' && 'stops' in v) {
    // Legacy function: { stops: [[input, output], …] }
    const f = v as { stops: [Json, Json][] };
    return { ...f, stops: f.stops.map(([input, out]) => [input, scaleValue(out, k)]) };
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
