import type { Messages } from '../i18n/en';

export type Credit = { name: string; role: keyof Messages['roles']; license: string };
export type CreditGroup = { title: keyof Messages['aboutDialog']; items: Credit[] };

/**
 * Third-party software and data shown in the About dialog. Keep in sync with package.json.
 * Entries for libraries that later milestones add are listed already, so the dialog is complete.
 */
export const credits: CreditGroup[] = [
  {
    title: 'libraries',
    items: [
      { name: 'MapLibre GL JS', role: 'maplibre', license: 'BSD-3-Clause' },
      { name: 'React', role: 'react', license: 'MIT' },
      { name: 'Zustand', role: 'zustand', license: 'MIT' },
      { name: 'Zod', role: 'zod', license: 'MIT' },
      { name: '@versatiles/style', role: 'versatiles', license: 'MIT' },
      { name: 'fflate', role: 'fflate', license: 'MIT' },
      { name: 'Inter', role: 'inter', license: 'OFL-1.1' },
    ],
  },
  {
    title: 'buildTools',
    items: [
      { name: 'Vite', role: 'vite', license: 'MIT' },
      { name: 'TypeScript', role: 'typescript', license: 'Apache-2.0' },
      { name: 'Biome', role: 'biome', license: 'MIT' },
      { name: 'Vitest', role: 'vitest', license: 'MIT' },
    ],
  },
  {
    title: 'data',
    items: [
      { name: 'OpenStreetMap', role: 'osm', license: 'ODbL-1.0' },
      // Services, not licensed works: their terms ask for the credit shown on each map
      // (see src/map/renderers.ts).
      { name: 'Nominatim', role: 'nominatim', license: '—' },
      { name: 'OpenFreeMap · VersaTiles · basemap.de', role: 'tiles', license: '—' },
    ],
  },
];

export const REPO_URL = 'https://github.com/fqxp/mappy';
export const AUTHOR = 'Frank Ploss';
export const APP_LICENSE = 'GPL-3.0';
