import type { Map as MlMap } from 'maplibre-gl';
import { useEffect, useId, useState } from 'react';
import {
  ArrowIcon,
  MinusIcon,
  PlusIcon,
  RotateLeftIcon,
  RotateRightIcon,
  SlidersIcon,
} from '../components/icons';
import { format, useT } from '../i18n';
import { currentFrame, useCurrentFrame, useProject } from '../state/project';
import { useUi } from '../state/ui';
import { cameraOf } from './camera';
import { type Cutout, groundSize, moveBy, scaleBy, screenRect } from './cutout';

const STEP = 0.04; // move by 4 % of the cutout size
const ZOOM_STEP = 2 ** 0.1;

function formatDistance(m: number, lang: string): string {
  const nf = (d: number) => new Intl.NumberFormat(lang, { maximumFractionDigits: d });
  return m >= 1000 ? `${nf(m >= 10_000 ? 0 : 1).format(m / 1000)} km` : `${nf(0).format(m)} m`;
}

/** Collapsible box for precise changes to the cutout. */
export function FineTune({ map }: { map: MlMap }) {
  const { t, lang } = useT();
  const open = useUi((s) => s.fineTuneOpen);
  const setOpen = useUi((s) => s.setFineTuneOpen);
  const cut = useCurrentFrame().cut;
  const setCut = useProject((s) => s.setCut);
  const boxId = useId();

  const update = (change: (c: Cutout) => Cutout) =>
    setCut(change(currentFrame(useProject.getState()).cut));

  const move = (fx: number, fy: number) =>
    update((c) => {
      const cam = cameraOf(map);
      const r = screenRect(cam, c);
      return moveBy(cam, c, fx * STEP * r.w, fy * STEP * r.h);
    });

  const size = groundSize(cut);
  // The map zoom at which the cutout is 1000 px wide: a stable number for "how zoomed in".
  const zoom = Math.log2(1000 / (cut.w * 512));

  return (
    <div className="fine-tune">
      <button
        type="button"
        className="floating-button static"
        aria-expanded={open}
        aria-controls={boxId}
        onClick={() => setOpen(!open)}
      >
        <SlidersIcon />
        <span>{t.fineTune.title}</span>
      </button>
      {open && (
        <div className="fine-tune-box" id={boxId}>
          <h3 className="section-label">{t.fineTune.cutout}</h3>
          <div className="fine-tune-row">
            <div className="arrow-pad">
              <span />
              <button type="button" aria-label={t.fineTune.up} onClick={() => move(0, -1)}>
                <ArrowIcon dir="up" />
              </button>
              <span />
              <button type="button" aria-label={t.fineTune.left} onClick={() => move(-1, 0)}>
                <ArrowIcon dir="left" />
              </button>
              <span />
              <button type="button" aria-label={t.fineTune.right} onClick={() => move(1, 0)}>
                <ArrowIcon dir="right" />
              </button>
              <span />
              <button type="button" aria-label={t.fineTune.down} onClick={() => move(0, 1)}>
                <ArrowIcon dir="down" />
              </button>
              <span />
            </div>
            <div className="fine-tune-steppers">
              <div className="stepper">
                <span className="muted">{t.fineTune.zoom}</span>
                <button
                  type="button"
                  aria-label={t.fineTune.zoomOut}
                  title={t.fineTune.zoomOut}
                  onClick={() => update((c) => scaleBy(c, ZOOM_STEP))}
                >
                  <MinusIcon size={14} />
                </button>
                <span className="numeric value">
                  {new Intl.NumberFormat(lang, {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  }).format(zoom)}
                </span>
                <button
                  type="button"
                  aria-label={t.fineTune.zoomIn}
                  title={t.fineTune.zoomIn}
                  onClick={() => update((c) => scaleBy(c, 1 / ZOOM_STEP))}
                >
                  <PlusIcon size={14} />
                </button>
              </div>
              <div className="stepper">
                <span className="muted">{t.fineTune.rotate}</span>
                <button
                  type="button"
                  aria-label={t.fineTune.rotateLeft}
                  title={t.fineTune.rotateLeft}
                  onClick={() => update((c) => ({ ...c, bearing: c.bearing - 1 }))}
                >
                  <RotateLeftIcon />
                </button>
                <span className="numeric value">{Math.round(cut.bearing)}°</span>
                <button
                  type="button"
                  aria-label={t.fineTune.rotateRight}
                  title={t.fineTune.rotateRight}
                  onClick={() => update((c) => ({ ...c, bearing: c.bearing + 1 }))}
                >
                  <RotateRightIcon />
                </button>
              </div>
              <span className="muted small">
                {format(t.fineTune.size, {
                  w: formatDistance(size.w, lang),
                  h: formatDistance(size.h, lang),
                })}
              </span>
            </div>
          </div>
          <div className="coord-row">
            <CoordInput
              label={t.fineTune.lat}
              value={cut.center[1]}
              min={-85}
              max={85}
              onCommit={(lat) => update((c) => ({ ...c, center: [c.center[0], lat] }))}
            />
            <CoordInput
              label={t.fineTune.lon}
              value={cut.center[0]}
              min={-180}
              max={180}
              onCommit={(lon) => update((c) => ({ ...c, center: [lon, c.center[1]] }))}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/** A coordinate field that only applies valid numbers, on Enter or when leaving the field. */
function CoordInput(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  onCommit: (v: number) => void;
}) {
  const { label, value, min, max, onCommit } = props;
  const [text, setText] = useState(value.toFixed(5));
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setText(value.toFixed(5));
  }, [value, editing]);

  const commit = () => {
    setEditing(false);
    const n = Number(text.replace(',', '.'));
    if (Number.isFinite(n) && n >= min && n <= max) onCommit(n);
    else setText(value.toFixed(5));
  };

  return (
    <label className="coord">
      <span className="muted">{label}</span>
      <input
        inputMode="decimal"
        value={text}
        onFocus={() => setEditing(true)}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </label>
  );
}
