import type { Map as MlMap } from 'maplibre-gl';

// Style types as MapLibre itself sees them (it bundles its own copy of the style spec).
export type StyleSpecification = ReturnType<MlMap['getStyle']>;
export type LayerSpecification = StyleSpecification['layers'][number];
