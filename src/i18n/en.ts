/** English UI texts. This is the reference: every other language must provide the same keys. */
export const en = {
  toDark: 'Switch to dark mode',
  toLight: 'Switch to light mode',
  more: 'More',
  language: 'Language',
  langBrowser: 'Browser setting ({lang})',
  about: 'About Mappy',
  close: 'Close',
  mapRegion: 'Map',
  mapLoading: 'Loading map style…',
  mapError: 'The map style could not be loaded. Check your connection or pick another style.',
  retry: 'Retry',
  mapUnsupported:
    'This browser can’t display the map: it needs WebGL 2. Try a current browser, or turn on hardware acceleration.',
  panel: {
    label: 'Objects and map settings',
    show: 'Show panel',
    hide: 'Hide panel',
    expand: 'Expand panel',
    collapse: 'Collapse panel',
    tabObjects: 'Objects',
    tabMap: 'Map style',
    objectsSoon: 'Searching and highlighting places comes with milestone 4.',
  },
  styles: {
    printCalm: 'Print calm',
    bmColor: 'Color',
    bmRelief: 'Relief',
    bmNight: 'Night',
  },
  groups: {
    own: 'Own',
    openfreemap: 'OpenFreeMap',
    versatiles: 'VersaTiles',
    basemapde: 'basemap.de',
  },
  groupNotes: {
    own: 'Calm base for highlights',
    openfreemap: 'Worldwide · no key',
    versatiles: 'Worldwide · no key',
    basemapde: 'Germany only · very detailed',
  },
  baseMap: {
    title: 'Base map',
    names: 'Place and street names',
    pois: 'Points of interest',
    credit: 'Show map credits (© OpenStreetMap contributors)',
    creditHint:
      'The map data licenses require this credit when you publish a map. Switch it off only if you credit the sources elsewhere.',
  },
  aboutDialog: {
    version: 'Version {version}',
    tagline:
      'Maps and map sequences with highlighted places, for print and presentations. Runs entirely in your browser.',
    author: 'Author',
    source: 'Source code',
    license: 'License',
    libraries: 'Libraries',
    buildTools: 'Build tools',
    data: 'Map data & services',
  },
  roles: {
    maplibre: 'map rendering',
    react: 'user interface',
    zustand: 'app state',
    zod: 'checking saved data',
    versatiles: 'VersaTiles map styles',
    fflate: 'ZIP export',
    inter: 'UI and label font',
    vite: 'bundling',
    typescript: 'type checking',
    biome: 'linting and formatting',
    vitest: 'tests',
    osm: 'map data',
    nominatim: 'place search',
    tiles: 'vector tiles & styles',
  },
};

type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };
export type Messages = Widen<typeof en>;
