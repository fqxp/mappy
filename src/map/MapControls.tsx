import type { Map as MlMap } from 'maplibre-gl';
import { useState } from 'react';
import {
  DrawIcon,
  FitIcon,
  FromViewIcon,
  InfoIcon,
  MinusIcon,
  NorthIcon,
  PlusIcon,
} from '../components/icons';
import { useT } from '../i18n';
import { currentFrame, useCurrentFrame, useProject } from '../state/project';
import { useUi } from '../state/ui';
import { cutoutFromView, fitCutout } from './camera';
import { findRenderer } from './renderers';

/** Zooming here only changes the view; the cutout stays on the same place of the map. */
export function MapControls({ map }: { map: MlMap }) {
  const { t } = useT();
  const bearing = useCurrentFrame().cut.bearing;
  const setCut = useProject((s) => s.setCut);
  const credit = useProject((s) => s.credit);
  const rendererCredit = useProject((s) => findRenderer(s.renderer).credit);
  const [showCredit, setShowCredit] = useState(false);
  const drawMode = useUi((s) => s.drawMode);
  const setDrawMode = useUi((s) => s.setDrawMode);

  return (
    <div className="map-controls-wrap">
      <div className="map-controls">
        <button
          type="button"
          aria-label={t.controls.zoomIn}
          title={t.controls.zoomIn}
          onClick={() => map.zoomIn()}
        >
          <PlusIcon />
        </button>
        <button
          type="button"
          aria-label={t.controls.zoomOut}
          title={t.controls.zoomOut}
          onClick={() => map.zoomOut()}
        >
          <MinusIcon />
        </button>
        <button
          type="button"
          aria-label={t.controls.fit}
          title={t.controls.fit}
          onClick={() => fitCutout(map)}
        >
          <FitIcon />
        </button>
        <button
          type="button"
          aria-label={t.controls.fromView}
          title={t.controls.fromView}
          onClick={() => setCut(cutoutFromView(map))}
        >
          <FromViewIcon />
        </button>
        <button
          type="button"
          aria-label={t.controls.draw}
          title={t.controls.draw}
          aria-pressed={drawMode}
          onClick={() => setDrawMode(!drawMode)}
        >
          <DrawIcon />
        </button>
        <button
          type="button"
          aria-label={t.controls.north}
          title={t.controls.north}
          onClick={() => setCut({ ...currentFrame(useProject.getState()).cut, bearing: 0 })}
        >
          <NorthIcon style={{ transform: `rotate(${-bearing}deg)` }} />
        </button>
        {/* With the credit line in the cutout switched off, the credit stays reachable here. */}
        {!credit && (
          <button
            type="button"
            aria-label={t.controls.credit}
            title={t.controls.credit}
            aria-expanded={showCredit}
            onClick={() => setShowCredit((s) => !s)}
          >
            <InfoIcon size={18} />
          </button>
        )}
      </div>
      {!credit && showCredit && <div className="credit-popover">{rendererCredit}</div>}
    </div>
  );
}
