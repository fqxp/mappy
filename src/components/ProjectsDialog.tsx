import { useRef, useState } from 'react';
import { format, useT } from '../i18n';
import { type IndexEntry, loadIndex } from '../state/persistence';
import { useProject } from '../state/project';
import {
  downloadProject,
  hasUnsavedWork,
  importFile,
  newProject,
  notifySaved,
  openSaved,
  removeSaved,
  saveAs,
} from '../state/projectActions';
import { useUi } from '../state/ui';
import { Dialog } from './Dialog';
import { TrashIcon } from './icons';

type Pending = { kind: 'discard'; run: () => void } | { kind: 'delete'; entry: IndexEntry } | null;

/** Save, open, delete, new, download and open-from-file. */
export function ProjectsDialog({ onClose }: { onClose: () => void }) {
  const { t, lang } = useT();
  const p = t.projects;
  const currentId = useProject((s) => s.id);
  const currentName = useProject((s) => s.name);
  const [name, setName] = useState(currentName);
  const [index, setIndex] = useState(() => loadIndex());
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useUi((s) => s.showToast);
  const dateFormat = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' });

  /** Runs `run` right away, or after asking when unsaved work would be lost. */
  const guarded = (run: () => void) => {
    if (hasUnsavedWork()) setPending({ kind: 'discard', run });
    else run();
  };

  const save = () => {
    const finalName = name.trim() || p.untitled;
    const r = saveAs(finalName);
    if (!r.ok) {
      setError(r.reason === 'full' ? p.storageFull : p.saveFailed);
      return;
    }
    setError(null);
    setIndex(loadIndex());
    notifySaved();
    toast(format(p.savedToast, { name: finalName }));
    onClose();
  };

  const open = (entry: IndexEntry) =>
    guarded(() => {
      if (openSaved(entry.id, lang)) {
        toast(format(p.openedToast, { name: entry.name }));
        onClose();
      } else setError(p.importError);
    });

  const meta = (e: IndexEntry) =>
    format(p.meta, {
      date: dateFormat.format(new Date(e.savedAt)),
      frames: e.frames === 1 ? p.frame1 : format(p.frames, { n: e.frames }),
      objects: e.objects === 1 ? p.object1 : format(p.objects, { n: e.objects }),
    });

  return (
    <Dialog title={p.title} onClose={onClose}>
      <form
        className="stack-6"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label className="section-label" htmlFor="save-name">
          {p.saveAs}
        </label>
        <div className="search-row">
          <input
            id="save-name"
            className="text-input"
            value={name}
            placeholder={p.untitled}
            onChange={(e) => setName(e.target.value)}
          />
          <button type="submit" className="button">
            {p.save}
          </button>
        </div>
      </form>

      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}

      {pending?.kind === 'discard' && (
        <div className="confirm" role="alertdialog" aria-label={p.discard}>
          <span>{p.discard}</span>
          <div className="confirm-actions">
            <button type="button" className="text-button compact" onClick={() => setPending(null)}>
              {t.cancel}
            </button>
            <button
              type="button"
              className="button compact danger"
              onClick={() => {
                const run = pending.run;
                setPending(null);
                run();
              }}
            >
              {p.discardYes}
            </button>
          </div>
        </div>
      )}

      <section className="stack-6" aria-labelledby="saved-title">
        <h3 id="saved-title" className="section-label">
          {p.savedHere}
        </h3>
        {index.length === 0 && <p className="muted small no-margin">{p.empty}</p>}
        <ul className="project-list">
          {index.map((e) => (
            <li key={e.id} className="project-row" data-current={e.id === currentId}>
              {pending?.kind === 'delete' && pending.entry.id === e.id ? (
                <div className="confirm inline">
                  <span>{format(p.removeConfirm, { name: e.name })}</span>
                  <div className="confirm-actions">
                    <button
                      type="button"
                      className="text-button compact"
                      onClick={() => setPending(null)}
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      className="button compact danger"
                      onClick={() => {
                        removeSaved(e.id);
                        setIndex(loadIndex());
                        setPending(null);
                        notifySaved();
                        toast(format(p.deletedToast, { name: e.name }));
                      }}
                    >
                      {p.removeYes}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="project-text">
                    <span className="ellipsis strong">
                      {e.name}
                      {e.id === currentId && <span className="muted"> · {p.current}</span>}
                    </span>
                    <span className="muted tiny-left">{meta(e)}</span>
                  </div>
                  <button type="button" className="text-button compact" onClick={() => open(e)}>
                    {p.open}
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={format(p.remove, { name: e.name })}
                    title={format(p.remove, { name: e.name })}
                    onClick={() => setPending({ kind: 'delete', entry: e })}
                  >
                    <TrashIcon size={16} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>

      <div className="dialog-actions">
        <button
          type="button"
          className="text-button compact"
          onClick={() =>
            guarded(() => {
              newProject(lang);
              toast(p.newToast);
              onClose();
            })
          }
        >
          {p.newProject}
        </button>
        <button
          type="button"
          className="text-button compact"
          onClick={() => downloadProject(p.untitled)}
        >
          {p.download}
        </button>
        <button
          type="button"
          className="text-button compact"
          onClick={() => fileRef.current?.click()}
        >
          {p.import}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="visually-hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            guarded(() => {
              void importFile(file, lang).then((state) => {
                if (!state) {
                  setError(p.importError);
                  return;
                }
                toast(format(p.openedToast, { name: state.name || p.untitled }));
                onClose();
              });
            });
          }}
        />
      </div>
      <p className="muted small no-margin">{p.hint}</p>
    </Dialog>
  );
}
