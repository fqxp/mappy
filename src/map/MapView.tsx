import { Map as MlMap, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FramesStrip } from '../components/FramesStrip';
import { useT } from '../i18n';
import { currentFrame, useProject } from '../state/project';
import { applyBaseToggles, snapshotVisibility } from './baseLayers';
import { CutoutOverlay } from './CutoutOverlay';
import { fitCutout, rotateAroundCutout } from './camera';
import { DrawLayer } from './DrawLayer';
import { MapControls } from './MapControls';
import { setMapInstance } from './mapInstance';
import { ObjectLayer } from './ObjectLayer';
import { findRenderer } from './renderers';

type Status = 'loading' | 'ready' | 'error' | 'unsupported';

// MapLibre looks for its worker next to its own module file. Vite moves that module (dev
// pre-bundling, production chunks), so the worker is bundled separately and its URL set here.
setWorkerUrl(workerUrl);

const EMPTY_STYLE = { version: 8 as const, sources: {}, layers: [] };

/** The interactive map with the cutout, its controls and the frames strip. */
export default function MapView() {
  const { t, lang } = useT();
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MlMap | null>(null);
  const originalVisibility = useRef(new Map<string, boolean>());
  const [status, setStatus] = useState<Status>('loading');
  const [attempt, setAttempt] = useState(0);

  const rendererId = useProject((s) => s.renderer);
  const names = useProject((s) => s.baseNames);
  const pois = useProject((s) => s.basePois);
  const renderer = findRenderer(rendererId);

  const togglesRef = useRef({ names, pois });
  togglesRef.current = { names, pois };

  // Create the map once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const cut = currentFrame(useProject.getState()).cut;
    let m: MlMap;
    try {
      m = new MlMap({
        container,
        style: EMPTY_STYLE,
        center: cut.center,
        zoom: 5,
        bearing: cut.bearing,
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
    // Rotation belongs to the cutout (Fine-tune), not to gestures.
    m.touchZoomRotate.disableRotation();
    m.keyboard.disableRotation();
    m.once('load', () => fitCutout(m));
    m.on('style.load', () => {
      // Some styles ask for a globe; prints need a flat map.
      m.setProjection({ type: 'mercator' });
      originalVisibility.current = snapshotVisibility(m.getStyle()?.layers ?? []);
      applyBaseToggles(m, togglesRef.current, originalVisibility.current);
      setStatus('ready');
    });
    // A style URL that fails is reported here, not as a rejected promise. Tile errors after
    // the style has loaded are left alone: MapLibre retries them.
    m.on('error', () => {
      if (!m.isStyleLoaded()) setStatus((s) => (s === 'loading' ? 'error' : s));
    });
    setMap(m);
    setMapInstance(m);
    return () => {
      setMapInstance(null);
      m.remove();
      setMap(null);
    };
  }, []);

  // Show the frame's cutout when another frame is selected; follow the cutout's rotation.
  useEffect(() => {
    if (!map) return;
    return useProject.subscribe((s, prev) => {
      const now = currentFrame(s);
      const before = currentFrame(prev);
      if (now.id !== before.id) fitCutout(map, now.cut);
      else if (now.cut.bearing !== before.cut.bearing) rotateAroundCutout(map, now.cut);
    });
  }, [map]);

  // Load the selected style (again when the language changes: VersaTiles labels follow it).
  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` re-runs the load on retry
  useEffect(() => {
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
  }, [map, renderer, lang, attempt]);

  useEffect(() => {
    if (map && status === 'ready')
      applyBaseToggles(map, { names, pois }, originalVisibility.current);
  }, [map, names, pois, status]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);

  return (
    <div className="map-view">
      <div ref={containerRef} className="map-canvas" />
      {map && (
        <>
          <ObjectLayer map={map} />
          <CutoutOverlay map={map} />
          <DrawLayer map={map} />
          <MapControls map={map} />
        </>
      )}
      <FramesStrip />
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
