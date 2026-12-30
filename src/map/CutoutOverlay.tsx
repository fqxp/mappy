import type { Map as MlMap } from 'maplibre-gl';
import { type PointerEvent, useRef } from 'react';
import { MoveIcon } from '../components/icons';
import { useT } from '../i18n';
import { currentFrame, useCurrentFrame, useProject } from '../state/project';
import { useMapCamera } from './camera';
import {
  moveBy,
  oppositeCorner,
  type Point,
  RATIOS,
  type Ratio,
  resizeFromCorner,
  screenRect,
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
  const renderer = useProject((s) => findRenderer(s.renderer));
  const setCut = useProject((s) => s.setCut);
  const setRatio = useProject((s) => s.setRatio);
  const drag = useRef<Drag | null>(null);

  const rect = screenRect(cam, frame.cut);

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
    </div>
  );
}
