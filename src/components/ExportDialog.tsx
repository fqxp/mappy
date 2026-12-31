import { useEffect, useRef, useState } from 'react';
import { DETAIL_LEVELS } from '../export/detail';
import {
  fromInches,
  isPrint,
  PRINT_DPIS,
  sizeFor,
  type Target,
  toInches,
  type Unit,
} from '../export/layout';
import { format, useT } from '../i18n';
import { useExportSettings } from '../state/exportSettings';
import { currentFrame, useProject } from '../state/project';
import { Dialog } from './Dialog';
import { ExportPreview } from './ExportPreview';

/** Beyond this, warn: slow, and phones may run out of memory. */
const LARGE_MP = 60;
/** Beyond this, refuse. */
const MAX_MP = 600; // A2 at 1200 dpi is ~557 MP

const DECIMALS: Record<Unit, number> = { mm: 0, in: 2, px: 0 };

type Phase =
  | { kind: 'idle' }
  | { kind: 'busy'; share: number; frame: number; preview: boolean }
  | { kind: 'error'; message: string }
  | { kind: 'previewReady'; url: string };

/** Pick what the export is for; only "custom" asks for size and dpi. */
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

  const target = settings.target;
  const size = sizeFor(frame.cut, settings);
  const mp = (size.width * size.height) / 1e6;
  const tooLarge = mp > MAX_MP;
  const busy = phase.kind === 'busy';
  const all = settings.allFrames && frames.length > 1;
  const nf = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const inInches = target === 'custom' && settings.unit === 'in';
  const physical = (px: number) => {
    const inches = px / size.dpi;
    return inInches ? nf.format(inches) : nf.format(Math.round(inches * 25.4));
  };
  const printed = `${physical(size.width)} × ${physical(size.height)} ${inInches ? 'in' : 'mm'}`;
  const pixels = `${size.width} × ${size.height} px`;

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
      const { target, printDpi, width, unit, dpi } = useExportSettings.getState();
      const { blob, filename } = await exportFrames({
        project,
        frames: list,
        size: { target, printDpi, width, unit, dpi },
        detail: useExportSettings.getState().detail,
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

  return (
    <Dialog title={e.title} onClose={onClose}>
      <fieldset className="export-field" disabled={busy}>
        <label className="section-label" htmlFor="export-target">
          {e.target}
        </label>
        <select
          id="export-target"
          className="export-select full"
          value={target}
          onChange={(ev) => settings.set({ target: ev.target.value as Target })}
        >
          <optgroup label={e.groupPrint}>
            {PRINT_TARGETS.map((p) => (
              <option key={p} value={p}>
                {e.targets[p]}
              </option>
            ))}
          </optgroup>
          <optgroup label={e.groupScreen}>
            <option value="presentation">{e.targets.presentation}</option>
          </optgroup>
          <optgroup label={e.groupOther}>
            <option value="custom">{e.targets.custom}</option>
          </optgroup>
        </select>

        {target === 'custom' && (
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

        <dl className="export-summary">
          <dt>{e.size}</dt>
          <dd className="numeric">
            {target === 'presentation' ? pixels : `${printed} (${pixels})`}
          </dd>
          {target !== 'presentation' && (
            <>
              <dt>{e.resolution}</dt>
              <dd className="numeric">{size.dpi} dpi</dd>
            </>
          )}
          <dt>{e.megapixels}</dt>
          <dd className="numeric">{nf.format(mp)} MP</dd>
        </dl>
        {isPrint(target) && <p className="muted small no-margin">{e.printFit}</p>}
        {tooLarge && (
          <p className="error-text" role="alert">
            {format(e.tooLarge, { max: MAX_MP })}
          </p>
        )}
        {!tooLarge && mp > LARGE_MP && <p className="warn-text">{e.large}</p>}
      </fieldset>

      {isPrint(target) && (
        <fieldset className="export-field" disabled={busy}>
          <legend className="section-label">{e.quality}</legend>
          {PRINT_DPIS.map((d) => (
            <label key={d} className="check">
              <input
                type="radio"
                name="export-print-dpi"
                checked={settings.printDpi === d}
                onChange={() => settings.set({ printDpi: d })}
              />
              <span>{e.printDpi[d]}</span>
            </label>
          ))}
        </fieldset>
      )}

      <fieldset className="export-field" disabled={busy}>
        <legend className="section-label">{e.detail}</legend>
        <div className="seg">
          {DETAIL_LEVELS.map((d) => (
            <label key={d} className="seg-option">
              <input
                type="radio"
                name="export-detail"
                className="visually-hidden"
                checked={settings.detail === d}
                onChange={() => settings.set({ detail: d })}
              />
              {e.details[d]}
            </label>
          ))}
        </div>
        <p className="muted small no-margin">{e.detailHint}</p>
        {!tooLarge && <ExportPreview size={size} detail={settings.detail} />}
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

const PRINT_TARGETS: Target[] = ['a5p', 'a5l', 'a4p', 'a4l', 'a3p', 'a3l', 'a2p', 'a2l'];
