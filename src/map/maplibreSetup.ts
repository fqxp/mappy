import { setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

// MapLibre looks for its worker next to its own module file. Vite moves that module (dev
// pre-bundling, production chunks), so the worker is bundled separately and its URL set here.
setWorkerUrl(workerUrl);
