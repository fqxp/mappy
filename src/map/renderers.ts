import type { Messages } from '../i18n/en';
import type { StyleSpecification } from './types';

/**
 * A base map style ("renderer"). It is used both on screen and in exports.
 * All entries are vector styles rendered locally by MapLibre; none needs an API key.
 */
export type Renderer = {
  id: string;
  group: RendererGroup;
  /** Proper name, or an i18n key for our own styles. */
  label: string | { key: keyof Messages['styles'] };
  load: (lang: string) => Promise<StyleSpecification | string>;
  /** Credit required by the provider's terms, shown on the map and in exports. */
  credit: string;
  /** Colours for the small preview swatch: land, water, park, road. */
  preview: [string, string, string, string];
};

export type RendererGroup = 'own' | 'openfreemap' | 'versatiles' | 'basemapde';

/** Terms: https://openfreemap.org/ (FAQ) — OpenMapTiles and OpenStreetMap credits are required. */
const OFM_CREDIT = 'OpenFreeMap © OpenMapTiles © OpenStreetMap contributors';
/** Terms: https://docs.versatiles.org/guides/use_tiles_versatiles_org.html — OSM credit required. */
const VT_CREDIT = 'VersaTiles © OpenStreetMap contributors';
/** Terms: CC BY 4.0, https://sgx.geodatenzentrum.de/public/gdz/lizenz/deu/nutzungsbedingungen_basemapde.pdf */
const BM_CREDIT = `© basemap.de / BKG ${new Date().getFullYear()} CC BY 4.0 · Datenquellen: © GeoBasis-DE / BKG ${new Date().getFullYear()} CC BY 4.0`;

const ofm = (name: string) => async () => `https://tiles.openfreemap.org/styles/${name}`;

const ofmCalm = async (): Promise<StyleSpecification> => {
  const res = await fetch('https://tiles.openfreemap.org/styles/positron');
  if (!res.ok) throw new Error(`Style request failed: ${res.status}`);
  return calmStyle((await res.json()) as StyleSpecification);
};

const ofmOutlines = async (): Promise<StyleSpecification> => {
  const res = await fetch('https://tiles.openfreemap.org/styles/positron');
  if (!res.ok) throw new Error(`Style request failed: ${res.status}`);
  return outlineStyle(calmStyle((await res.json()) as StyleSpecification));
};

const versatiles = (theme: string) => async (lang: string) => {
  const { osm, inlineSources } = await import('@versatiles/style');
  // In the browser, `base` defaults to the page origin; tiles, fonts and sprites live on the tile server.
  const style = osm({
    theme: theme as never,
    text: { language: lang },
    projection: 'mercator',
    urls: { base: 'https://tiles.versatiles.org' },
  });
  // VersaTiles bundles an older copy of the style spec types; the JSON itself is compatible.
  return (await inlineSources(style)) as unknown as StyleSpecification;
};

const basemap = (name: string) => async () =>
  `https://sgx.geodatenzentrum.de/gdz_basemapde_vektor/styles/${name}.json`;

export const renderers: Renderer[] = [
  {
    id: 'print-calm',
    group: 'own',
    label: { key: 'printCalm' },
    load: ofmCalm,
    credit: OFM_CREDIT,
    preview: ['#ececea', '#d6e1ea', '#e4eadd', '#d9d9d5'],
  },
  {
    id: 'outlines',
    group: 'own',
    label: { key: 'outlines' },
    load: ofmOutlines,
    credit: OFM_CREDIT,
    preview: ['#ffffff', '#ffffff', '#ffffff', '#000000'],
  },
  ...(
    [
      ['liberty', 'Liberty', ['#efe6d6', '#9ecaea', '#c3e0a8', '#e7b665']],
      ['bright', 'Bright', ['#ecdfc8', '#8ec2ef', '#b4dc92', '#e0a548']],
      ['positron', 'Positron', ['#eeeeec', '#cbd8e4', '#e3eadc', '#d8d8d4']],
      ['dark', 'Dark', ['#1c1f24', '#16283a', '#1f2b25', '#3b424c']],
      ['fiord', 'Fiord', ['#3e5263', '#2b3d4e', '#476052', '#62788c']],
    ] as const
  ).map(
    ([name, label, preview]): Renderer => ({
      id: `ofm-${name}`,
      group: 'openfreemap',
      label,
      load: ofm(name),
      credit: OFM_CREDIT,
      preview: [...preview],
    }),
  ),
  ...(
    [
      ['colorful', 'Colorful', ['#f0e4d4', '#a3d2f2', '#cde8b5', '#f0bf6a']],
      ['natural', 'Natural', ['#e9e2d2', '#a9cfe6', '#c7dfb0', '#d9c9a5']],
      ['muted', 'Muted', ['#e9e8e4', '#c9d6e0', '#dfe5d8', '#d5d4cf']],
      ['gray', 'Gray', ['#ececec', '#d3d3d3', '#e2e2e2', '#d0d0d0']],
      ['toner', 'Toner', ['#f2f2f2', '#1c1c1c', '#e3e3e3', '#1c1c1c']],
      ['colorful-dark', 'Colorful dark', ['#1c1f24', '#16283a', '#1f2b25', '#3b424c']],
    ] as const
  ).map(
    ([theme, label, preview]): Renderer => ({
      id: `vt-${theme}`,
      group: 'versatiles',
      label,
      load: versatiles(theme),
      credit: VT_CREDIT,
      preview: [...preview],
    }),
  ),
  ...(
    [
      ['bm_web_col', { key: 'bmColor' }, ['#e5dcd2', '#a6d2f0', '#d1e8c0', '#f1b54a']],
      ['bm_web_top', { key: 'bmRelief' }, ['#e2ddd0', '#b2d6ec', '#cfe2bc', '#c9c3b2']],
      ['bm_web_drk', { key: 'bmNight' }, ['#1f2329', '#18293a', '#21302a', '#3a4049']],
    ] as const
  ).map(
    ([name, label, preview]): Renderer => ({
      id: `bm-${name}`,
      group: 'basemapde',
      label,
      load: basemap(name),
      credit: BM_CREDIT,
      preview: [...preview],
    }),
  ),
];

export const DEFAULT_RENDERER = 'print-calm';

export function findRenderer(id: string): Renderer {
  return renderers.find((r) => r.id === id) ?? (renderers[0] as Renderer);
}

/** Positron, toned down for printing: no POIs, lighter labels. */
export function calmStyle(style: StyleSpecification): StyleSpecification {
  const layers = style.layers
    .filter(
      (l) =>
        !(
          'source-layer' in l &&
          (l['source-layer'] === 'poi' || l['source-layer'] === 'aerodrome_label')
        ),
    )
    .map((l) => {
      if (l.type !== 'symbol') return l;
      return {
        ...l,
        paint: {
          ...l.paint,
          'text-color': '#7d7d78',
          'text-halo-color': '#ffffff',
          'text-halo-width': 1.2,
        },
      };
    });
  return { ...style, name: 'Print calm', layers };
}

const OUTLINE_COLOR = '#000000';
/** 1 px on screen; exports draw these layers exactly 1 output pixel wide (see `hairlines`). */
const OUTLINE_WIDTH = 1;
/** Layer metadata flag: draw this line as thin as possible, 1 device pixel. */
export const HAIRLINE = 'mappy:hairline';
const hairlineMeta = (m: unknown) => ({ ...(m as object | undefined), [HAIRLINE]: true });

/**
 * A black-and-white line drawing: areas become their outlines, every line is drawn 1 px wide
 * in black on white, labels are black with a white halo. Icons are dropped (they are coloured).
 */
export function outlineStyle(style: StyleSpecification): StyleSpecification {
  const layers = style.layers.flatMap((l): StyleSpecification['layers'] => {
    if (l.type === 'background') {
      return [{ ...l, paint: { 'background-color': '#ffffff' } }];
    }
    if (l.type === 'fill') {
      // Fill layout properties (fill-sort-key) are invalid on lines; keep only the visibility.
      const { paint: _, type: __, layout, ...rest } = l;
      return [
        {
          ...rest,
          ...(layout?.visibility ? { layout: { visibility: layout.visibility } } : {}),
          type: 'line',
          metadata: hairlineMeta(l.metadata),
          paint: { 'line-color': OUTLINE_COLOR, 'line-width': OUTLINE_WIDTH },
        } as StyleSpecification['layers'][number],
      ];
    }
    if (l.type === 'line') {
      const dash = l.paint?.['line-dasharray'];
      return [
        {
          ...l,
          metadata: hairlineMeta(l.metadata),
          paint: {
            'line-color': OUTLINE_COLOR,
            'line-width': OUTLINE_WIDTH,
            ...(dash ? { 'line-dasharray': dash } : {}),
          },
        },
      ];
    }
    if (l.type === 'fill-extrusion' || l.type === 'hillshade' || l.type === 'raster') return [];
    if (l.type === 'symbol') {
      if (l.layout?.['text-field'] === undefined) return [];
      const { 'icon-image': _, ...layout } = l.layout ?? {};
      return [
        {
          ...l,
          layout,
          paint: { 'text-color': '#000000', 'text-halo-color': '#ffffff', 'text-halo-width': 1.2 },
        },
      ];
    }
    return [l];
  });
  return { ...style, name: 'Outlines', layers };
}
