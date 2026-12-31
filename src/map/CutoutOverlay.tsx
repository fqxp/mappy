import type { Map as MlMap } from 'maplibre-gl';
import { type PointerEvent, useRef } from 'react';
import { ArrowIcon, MoveIcon } from '../components/icons';
import { NORTH_ARROW_PATH } from '../export/overlay';
import { useT } from '../i18n';
import { currentFrame, useCurrentFrame, useProject } from '../state/project';
import { useUi } from '../state/ui';
import { cutoutFromView, fitCutout, useMapCamera } from './camera';
import {
  moveBy,
  oppositeCorner,
  type Point,
  RATIOS,
  type Ratio,
  resizeFromCorner,
  screenRect,
  visibility,
} from './cutout';
import { findRenderer } from './renderers';

type Drag =
  { mode: 'move'; last: Point } | { mode: 'resize'; sx: 1 | -1; sy: 1 | -1; fixed: Point };

const CORNERS: { sx: 1 | -1; sy: 1 | -1; cls: string }[] = [
  { sx: -1, sy: -1, cls: 'tl' },
  { sx: 1, sy: -1, cls: 'tr' },
  { sx: -1, sy: 1, cls: 'bl' },
  { sx: 1, sy: 1, cls: 'br' },
];

/** The export frame drawn over the map: move by its edges, resize by its corners. */
export function CutoutOverlay({ map }: { map: MlMap }) {
  const { t, lang } = useT();
  const cam = useMapCamera(map);
  const frame = useCurrentFrame();
  const credit = useProject((s) => s.credit);
  const windRose = useProject((s) => s.windRose);
  const renderer = useProject((s) => findRenderer(s.renderer));
  const setCut = useProject((s) => s.setCut);
  const setRatio = useProject((s) => s.setRatio);
  const drag = useRef<Drag | null>(null);
  const drawMode = useUi((s) => s.drawMode);

  const rect = screenRect(cam, frame.cut);
  const container = map.getContainer();
  const vis = visibility(rect, container.clientWidth, container.clientHeight);

  const local = (e: PointerEvent): Point => {
    const r = map.getContainer().getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const start = (d: Drag) => (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = d.mode === 'move' ? { mode: 'move', last: local(e) } : d;
  };

  const onMove = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const p = local(e);
    const { cut, ratio } = currentFrame(useProject.getState());
    if (d.mode === 'move') {
      setCut(moveBy(cam, cut, p.x - d.last.x, p.y - d.last.y));
      d.last = p;
    } else {
      setCut(resizeFromCorner(cam, cut, ratio, d.fixed, d.sx, d.sy, p));
    }
  };

  const onEnd = (e: PointerEvent<HTMLElement>) => {
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const dragProps = (d: Drag) => ({
    onPointerDown: start(d),
    onPointerMove: onMove,
    onPointerUp: onEnd,
    onPointerCancel: onEnd,
  });
  const moveProps = dragProps({ mode: 'move', last: { x: 0, y: 0 } });

  const ratio = frame.cut.w / frame.cut.h;
  const ratioText = new Intl.NumberFormat(lang, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(ratio);

  return (
    <div className="cutout-layer">
      <div
        className="cutout"
        style={{
          left: rect.cx - rect.w / 2,
          top: rect.cy - rect.h / 2,
          width: rect.w,
          height: rect.h,
        }}
      >
        <div className="cutout-edge top" aria-hidden="true" {...moveProps} />
        <div className="cutout-edge bottom" aria-hidden="true" {...moveProps} />
        <div className="cutout-edge left" aria-hidden="true" {...moveProps} />
        <div className="cutout-edge right" aria-hidden="true" {...moveProps} />

        <div className="cutout-tools">
          <span
            className="cutout-chip grip"
            title={t.cutout.move}
            aria-hidden="true"
            {...moveProps}
          >
            <MoveIcon />
          </span>
          <label className="cutout-chip">
            <span>{t.cutout.ratio}</span>
            <select value={frame.ratio} onChange={(e) => setRatio(e.target.value as Ratio)}>
              {RATIOS.map((r) => (
                <option key={r} value={r}>
                  {t.cutout.ratios[r]}
                </option>
              ))}
            </select>
          </label>
          <span className="cutout-chip numeric">{ratioText} : 1</span>
        </div>

        {credit && <div className="cutout-credit">{renderer.credit}</div>}
        {windRose && <WindRose bearing={frame.cut.bearing} />}

        {CORNERS.map(({ sx, sy, cls }) => (
          <div
            key={cls}
            className={`cutout-corner ${cls}`}
            aria-hidden="true"
            {...dragProps({ mode: 'resize', sx, sy, fixed: oppositeCorner(rect, sx, sy) })}
          >
            <span />
          </div>
        ))}
      </div>

      {vis.kind === 'offscreen' && (
        <OffscreenChip
          angle={vis.angle}
          width={container.clientWidth}
          height={container.clientHeight}
          label={t.cutout.offscreen}
          title={t.cutout.showIt}
          onClick={() => fitCutout(map)}
        />
      )}
      {vis.kind === 'tooLarge' && !drawMode && (
        <div className="map-hint" role="status">
          <span>{t.cutout.tooLarge}</span>
          <button type="button" className="link-button" onClick={() => fitCutout(map)}>
            {t.controls.fit}
          </button>
          <button type="button" className="link-button" onClick={() => setCut(cutoutFromView(map))}>
            {t.controls.fromView}
          </button>
        </div>
      )}
    </div>
  );
}

/** Sits at the screen edge in the direction of an off-screen cutout. */
function OffscreenChip(props: {
  angle: number;
  width: number;
  height: number;
  label: string;
  title: string;
  onClick: () => void;
}) {
  const { angle, width, height, label, title, onClick } = props;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  // Distance from the center to the edge (minus room for the chip) along the direction.
  const t = Math.min(
    Math.abs(dx) > 1e-6 ? (width / 2 - 70) / Math.abs(dx) : Number.POSITIVE_INFINITY,
    Math.abs(dy) > 1e-6 ? (height / 2 - 30) / Math.abs(dy) : Number.POSITIVE_INFINITY,
  );
  return (
    <button
      type="button"
      className="offscreen-chip"
      title={title}
      aria-label={title}
      style={{ left: width / 2 + dx * t, top: height / 2 + dy * t }}
      onClick={onClick}
    >
      <ArrowIcon dir="right" style={{ transform: `rotate(${angle}rad)` }} />
      <span>{label}</span>
    </button>
  );
}

/** A plain north arrow: the map is turned by `bearing`, so north points that much to the left. */
export function WindRose({ bearing }: { bearing: number }) {
  return (
    <svg className="wind-rose" viewBox="-20 -26 40 52" aria-hidden="true">
      <g transform={`rotate(${-bearing})`}>
        <path
          d={NORTH_ARROW_PATH}
          fill="#1b1f24"
          stroke="#ffffff"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <text
          y="-15"
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fontFamily="Inter, system-ui, sans-serif"
          fill="#1b1f24"
          stroke="#ffffff"
          strokeWidth="2.5"
          paintOrder="stroke"
        >
          N
        </text>
      </g>
    </svg>
  );
}
