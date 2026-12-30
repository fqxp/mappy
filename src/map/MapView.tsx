import { AttributionControl, Map as MlMap, NavigationControl, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from '../i18n';
import { useProject } from '../state/project';
import { applyBaseToggles, snapshotVisibility } from './baseLayers';
import { findRenderer } from './renderers';

type Status = 'loading' | 'ready' | 'error' | 'unsupported';

// MapLibre looks for its worker next to its own module file. Vite moves that module (dev
// pre-bundling, production chunks), so the worker is bundled separately and its URL set here.
setWorkerUrl(workerUrl);

const EMPTY_STYLE = { version: 8 as const, sources: {}, layers: [] };

/** The interactive base map. Highlights, cutout and labels are added on top in later milestones. */
export default function MapView() {
  const { t, lang } = useT();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const originalVisibility = useRef(new Map<string, boolean>());
  const attributionRef = useRef<AttributionControl | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [attempt, setAttempt] = useState(0);

  const rendererId = useProject((s) => s.renderer);
  const names = useProject((s) => s.baseNames);
  const pois = useProject((s) => s.basePois);
  const credit = useProject((s) => s.credit);
  const renderer = findRenderer(rendererId);

  const togglesRef = useRef({ names, pois });
  togglesRef.current = { names, pois };

  // Create the map once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let map: MlMap;
    try {
      map = new MlMap({
        container,
        style: EMPTY_STYLE,
        center: [10.45, 51.16],
        zoom: 5.4,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
      });
    } catch {
      // MapLibre needs WebGL 2; without it the rest of the app must keep working.
      setStatus('unsupported');
      return;
    }
    map.touchZoomRotate.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    map.on('style.load', () => {
      const layers = map.getStyle()?.layers ?? [];
      originalVisibility.current = snapshotVisibility(layers);
      applyBaseToggles(map, togglesRef.current, originalVisibility.current);
      setStatus('ready');
    });
    // A style URL that fails is reported here, not as a rejected promise. Tile errors after
    // the style has loaded are left alone: MapLibre retries them.
    map.on('error', () => {
      if (!map.isStyleLoaded()) setStatus((s) => (s === 'loading' ? 'error' : s));
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Load the selected style (again when the language changes: VersaTiles labels follow it).
  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` re-runs the load on retry
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    let cancelled = false;
    setStatus('loading');
    renderer
      .load(lang)
      .then((style) => {
        if (!cancelled) map.setStyle(style, { diff: false });
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [renderer, lang, attempt]);

  useEffect(() => {
    const map = mapRef.current;
    if (map && status === 'ready')
      applyBaseToggles(map, { names, pois }, originalVisibility.current);
  }, [names, pois, status]);

  // With our credit line switched off, keep MapLibre's compact (ⓘ) attribution on screen.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (attributionRef.current) map.removeControl(attributionRef.current);
    attributionRef.current = null;
    if (!credit) {
      attributionRef.current = new AttributionControl({
        compact: true,
        customAttribution: renderer.credit,
      });
      map.addControl(attributionRef.current, 'bottom-right');
    }
  }, [credit, renderer]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);

  return (
    <div className="map-view">
      <div ref={containerRef} className="map-canvas" />
      {credit && <div className="map-credit">{renderer.credit}</div>}
      {status === 'loading' && (
        <div className="map-status" role="status">
          {t.mapLoading}
        </div>
      )}
      {status === 'unsupported' && (
        <div className="map-status error" role="alert">
          {t.mapUnsupported}
        </div>
      )}
      {status === 'error' && (
        <div className="map-status error" role="alert">
          <span>{t.mapError}</span>
          <button type="button" className="button" onClick={retry}>
            {t.retry}
          </button>
        </div>
      )}
    </div>
  );
}
