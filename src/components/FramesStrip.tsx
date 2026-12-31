import { format, useT } from '../i18n';
import { useProject } from '../state/project';
import { useUi } from '../state/ui';
import { PlusIcon, TrashIcon } from './icons';

/** The frames of the sequence. Selecting one shows its cutout. */
export function FramesStrip() {
  const { t } = useT();
  const frames = useProject((s) => s.frames);
  const current = useProject((s) => s.current);
  const keepCut = useProject((s) => s.keepCut);
  const { selectFrame, addFrame, deleteFrame, setKeepCut } = useProject.getState();
  const panelHidden = useUi((s) => s.panelHidden);
  const sheetExpanded = useUi((s) => s.sheetExpanded);

  return (
    <nav
      className="frames-strip"
      aria-label={t.frames.title}
      data-panel-hidden={panelHidden}
      data-sheet-expanded={sheetExpanded}
    >
      <span className="section-label strip-label">{t.frames.title}</span>
      {frames.map((f, i) => (
        <button
          key={f.id}
          type="button"
          className="frame-pill"
          aria-current={i === current ? 'true' : undefined}
          onClick={() => selectFrame(i)}
        >
          <span className="frame-num" aria-hidden="true">
            {i + 1}
          </span>
          <span>{f.name || format(t.frames.frame, { n: i + 1 })}</span>
        </button>
      ))}
      <button
        type="button"
        className="icon-button dashed"
        aria-label={t.frames.add}
        title={t.frames.add}
        onClick={addFrame}
      >
        <PlusIcon />
      </button>
      {frames.length > 1 && (
        <button
          type="button"
          className="icon-button muted"
          aria-label={t.frames.remove}
          title={t.frames.remove}
          onClick={deleteFrame}
        >
          <TrashIcon />
        </button>
      )}
      <span className="strip-sep" aria-hidden="true" />
      <label className="check strip-check" title={t.frames.keepCutHint}>
        <input type="checkbox" checked={keepCut} onChange={(e) => setKeepCut(e.target.checked)} />
        <span>{t.frames.keepCut}</span>
      </label>
    </nav>
  );
}
