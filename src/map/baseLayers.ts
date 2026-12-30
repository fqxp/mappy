import type { LayerSpecification } from './types';

/** Source layers that carry points of interest in the tile schemas we use. */
const POI_SOURCE_LAYERS = new Set(['poi', 'pois', 'aerodrome_label']);

export type BaseLayerKind = { names: boolean; pois: boolean };

/**
 * Classifies a style layer so names and POIs can be switched off in any style:
 * every text label counts as "names", icons and POI layers count as "POIs".
 * A layer can be both (a POI with its name).
 */
export function classifyLayer(layer: LayerSpecification): BaseLayerKind {
  if (layer.type !== 'symbol') return { names: false, pois: false };
  const layout = layer.layout ?? {};
  const sourceLayer = 'source-layer' in layer ? layer['source-layer'] : undefined;
  const hasText = layout['text-field'] !== undefined;
  const hasIcon = layout['icon-image'] !== undefined;
  const poiLayer = sourceLayer !== undefined && POI_SOURCE_LAYERS.has(sourceLayer);
  return { names: hasText, pois: poiLayer || (hasIcon && !hasText) };
}

export type BaseToggles = { names: boolean; pois: boolean };

/** Visible unless the style hid it already or a switched-off toggle covers it. */
export function layerVisible(
  kind: BaseLayerKind,
  toggles: BaseToggles,
  originallyVisible: boolean,
): boolean {
  if (!originallyVisible) return false;
  if (kind.pois && !toggles.pois) return false;
  if (kind.names && !toggles.names) return false;
  return true;
}

/** What `applyBaseToggles` needs from a MapLibre map. */
export type LayerHost = {
  getStyle: () => { layers: LayerSpecification[] } | undefined;
  setLayoutProperty: (id: string, name: 'visibility', value: 'visible' | 'none') => unknown;
};

/** Remembers each layer's own visibility, so toggling never shows a layer the style hides. */
export function snapshotVisibility(layers: LayerSpecification[]): Map<string, boolean> {
  return new Map(layers.map((l) => [l.id, l.layout?.visibility !== 'none']));
}

export function applyBaseToggles(
  map: LayerHost,
  toggles: BaseToggles,
  original: Map<string, boolean>,
): void {
  for (const layer of map.getStyle()?.layers ?? []) {
    const kind = classifyLayer(layer);
    if (!kind.names && !kind.pois) continue;
    const visible = layerVisible(kind, toggles, original.get(layer.id) ?? true);
    map.setLayoutProperty(layer.id, 'visibility', visible ? 'visible' : 'none');
  }
}
