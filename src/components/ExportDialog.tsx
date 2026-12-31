import { useEffect, useRef, useState } from 'react';
import {
  DPI_PRESETS,
  exportSize,
  fitToPaper,
  fromInches,
  PAPERS,
  type Paper,
  SCREEN_DPI,
  toInches,
  type Unit,
} from '../export/layout';
import { format, useT } from '../i18n';
import { useExportSettings } from '../state/exportSettings';
import { currentFrame, useProject } from '../state/project';
import { Dialog } from './Dialog';

/** Beyond this, warn: slow, and phones may run out of memory. */
const LARGE_MP = 60;
/** Beyond this, refuse. */
const MAX_MP = 250;

const DECIMALS: Record<Unit, number> = { mm: 0, in: 2, px: 0 };

type Phase =
  | { kind: 'idle' }
  | { kind: 'busy'; share: number; frame: number; preview: boolean }
  | { kind: 'error'; message: string }
  | { kind: 'previewReady'; url: string };

/** Size, resolution and frames for the export; Preview opens a new tab, Export downloads. */
export function ExportDialog({ onClose }: { onClose: () => void }) {
  const { t, lang } = useT();
  const e = t.exportDialog;
  const settings = useExportSettings();
  const frames = useProject((s) => s.frames);
  const frame = useProject(currentFrame);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [widthText, setWidthText] = useState(() => round(settings.width, settings.unit));
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  const size = exportSize(frame.cut, settings.width, settings.unit, settings.dpi);
  const mp = (size.width * size.height) / 1e6;
  const tooLarge = mp > MAX_MP;
  const busy = phase.kind === 'busy';
  const all = settings.allFrames && frames.length > 1;
  const nf = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const physical = (px: number) => {
    const inches = px / size.dpi;
    return settings.unit === 'in'
      ? `${nf.format(inches)} in`
      : `${nf.format(Math.round(inches * 25.4))} mm`;
  };

  const setWidth = (text: string) => {
    setWidthText(text);
    const v = Number(text.replace(',', '.'));
    if (Number.isFinite(v) && v > 0) settings.set({ width: v });
  };

  const setUnit = (unit: Unit) => {
    const width = fromInches(
      toInches(settings.width, settings.unit, settings.dpi),
      unit,
      settings.dpi,
    );
    settings.set({ unit, width });
    setWidthText(round(width, unit));
  };

  const setPaper = (paper: Paper) => {
    const mm = fitToPaper(frame.cut.w / frame.cut.h, paper);
    const width = fromInches(mm / 25.4, settings.unit, settings.dpi);
    const w = Math.floor(width * 10 ** DECIMALS[settings.unit]) / 10 ** DECIMALS[settings.unit];
    settings.set({ width: w });
    setWidthText(round(w, settings.unit));
  };

  const run = async (preview: boolean) => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setPhase({ kind: 'busy', share: 0, frame: 0, preview });
    const project = useProject.getState();
    const list = (preview || !all ? [frame] : project.frames).map((f) => ({
      frame: f,
      name: f.name || format(t.frames.frame, { n: project.frames.indexOf(f) + 1 }),
    }));
    try {
      const { exportFrames, downloadBlob } = await import('../export/actions');
      const { blob, filename } = await exportFrames({
        project,
        frames: list,
        width: settings.width,
        unit: settings.unit,
        dpi: settings.dpi,
        lang,
        baseName: project.name || t.projects.untitled,
        signal: controller.signal,
        onProgress: (share, i) => setPhase({ kind: 'busy', share, frame: i, preview }),
      });
      if (controller.signal.aborted) return;
      if (preview) {
        const url = URL.createObjectURL(blob);
        // Opening a tab only works shortly after the click; for long renders, offer a link.
        const tab = window.open(url, '_blank');
        setPhase(tab ? { kind: 'idle' } : { kind: 'previewReady', url });
      } else {
        downloadBlob(blob, filename);
        setPhase({ kind: 'idle' });
      }
    } catch (err) {
      if (controller.signal.aborted) {
        setPhase({ kind: 'idle' });
        return;
      }
      const reason = (err as { reason?: string }).reason;
      const message =
        reason === 'webgl' || reason === 'style' || reason === 'timeout' || reason === 'canvas'
          ? e.errors[reason]
          : e.errors.generic;
      setPhase({ kind: 'error', message });
    }
  };

  const dpiChoices: { value: number; label: string }[] = DPI_PRESETS.map((d) => ({
    value: d,
    label: d === SCREEN_DPI ? format(e.screen, { dpi: d }) : `${d}`,
  }));
  const presetActive = !settings.customDpi && DPI_PRESETS.includes(settings.dpi as never);

  return (
    <Dialog title={e.title} onClose={onClose}>
      <fieldset className="export-field" disabled={busy}>
        <legend className="section-label">{e.size}</legend>
        <div className="export-row">
          <label className="export-label" htmlFor="export-width">
            {e.width}
          </label>
          <input
            id="export-width"
            className="text-input export-number"
            inputMode="decimal"
            value={widthText}
            onChange={(ev) => setWidth(ev.target.value)}
            onBlur={() => setWidthText(round(settings.width, settings.unit))}
          />
          <select
            className="export-select"
            aria-label={e.unit}
            value={settings.unit}
            onChange={(ev) => setUnit(ev.target.value as Unit)}
          >
            <option value="mm">mm</option>
            <option value="in">in</option>
            <option value="px">px</option>
          </select>
          <select
            className="export-select"
            aria-label={e.paper}
            value=""
            onChange={(ev) => ev.target.value && setPaper(ev.target.value as Paper)}
          >
            <option value="">{e.paper}</option>
            {(Object.keys(PAPERS) as Paper[]).map((p) => (
              <option key={p} value={p}>
                {e.papers[p]}
              </option>
            ))}
          </select>
        </div>
        <p className="muted small no-margin">
          {format(e.heightFollows, {
            h: settings.unit === 'px' ? `${size.height} px` : physical(size.height),
          })}
        </p>
      </fieldset>

      <fieldset className="export-field" disabled={busy}>
        <legend className="section-label">{e.resolution}</legend>
        <div className="seg" role="radiogroup" aria-label={e.resolution}>
          {dpiChoices.map((c) => (
            <label key={c.value} className="seg-option">
              <input
                type="radio"
                name="export-dpi-choice"
                className="visually-hidden"
                checked={presetActive && settings.dpi === c.value}
                onChange={() => settings.set({ dpi: c.value, customDpi: false })}
              />
              {c.label}
            </label>
          ))}
          <label className="seg-option">
            <input
              type="radio"
              name="export-dpi-choice"
              className="visually-hidden"
              checked={!presetActive}
              onChange={() => settings.set({ customDpi: true })}
            />
            {e.custom}
          </label>
        </div>
        {!presetActive && (
          <div className="export-row">
            <label className="export-label" htmlFor="export-dpi">
              {e.dpi}
            </label>
            <input
              id="export-dpi"
              className="text-input export-number"
              type="number"
              min={10}
              max={2400}
              value={settings.dpi}
              onChange={(ev) => {
                const v = Math.round(Number(ev.target.value));
                if (v >= 10 && v <= 2400) settings.set({ dpi: v });
              }}
            />
          </div>
        )}
        <p className="muted small no-margin numeric">
          {format(e.pixels, {
            w: size.width,
            h: size.height,
            mp: nf.format(mp),
            size: `${physical(size.width)} × ${physical(size.height)}`,
          })}
        </p>
        {tooLarge && (
          <p className="error-text" role="alert">
            {format(e.tooLarge, { max: MAX_MP })}
          </p>
        )}
        {!tooLarge && mp > LARGE_MP && <p className="warn-text">{e.large}</p>}
      </fieldset>

      {frames.length > 1 && (
        <fieldset className="export-field" disabled={busy}>
          <legend className="section-label">{e.frames}</legend>
          <label className="check">
            <input
              type="radio"
              name="export-frames"
              checked={!all}
              onChange={() => settings.set({ allFrames: false })}
            />
            <span>{e.currentFrame}</span>
          </label>
          <label className="check">
            <input
              type="radio"
              name="export-frames"
              checked={all}
              onChange={() => settings.set({ allFrames: true })}
            />
            <span>{format(e.allFrames, { n: frames.length })}</span>
          </label>
        </fieldset>
      )}

      {phase.kind === 'busy' && (
        <div className="export-progress" role="status">
          <span>
            {phase.preview || !all
              ? format(e.rendering, { pct: Math.round(phase.share * 100) })
              : format(e.renderingFrame, {
                  i: phase.frame + 1,
                  n: frames.length,
                  pct: Math.round(phase.share * 100),
                })}
          </span>
          <progress max={1} value={phase.share} />
        </div>
      )}
      {phase.kind === 'error' && (
        <p className="error-text" role="alert">
          {phase.message}
        </p>
      )}
      {phase.kind === 'previewReady' && (
        <div className="confirm" role="status">
          <span>{e.previewReady}</span>
          <a
            className="button compact link-as-button"
            href={phase.url}
            target="_blank"
            rel="noopener"
            onClick={() => setPhase({ kind: 'idle' })}
          >
            {e.openPreview}
          </a>
        </div>
      )}

      <div className="dialog-actions">
        {busy ? (
          <button
            type="button"
            className="text-button compact"
            onClick={() => {
              abort.current?.abort();
              setPhase({ kind: 'idle' });
            }}
          >
            {t.cancel}
          </button>
        ) : (
          <>
            <button
              type="button"
              className="text-button compact"
              disabled={tooLarge}
              onClick={() => void run(true)}
            >
              {e.preview}
            </button>
            <button
              type="button"
              className="button"
              disabled={tooLarge}
              onClick={() => void run(false)}
            >
              {all ? e.exportZip : e.exportPng}
            </button>
          </>
        )}
      </div>
      <p className="muted small no-margin">{e.hint}</p>
    </Dialog>
  );
}

function round(v: number, unit: Unit): string {
  return String(Number(v.toFixed(DECIMALS[unit])));
}
