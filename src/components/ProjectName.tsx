import { useState } from 'react';
import { useT } from '../i18n';
import { useProject } from '../state/project';
import { useSaveStatus } from '../state/projectActions';
import { PencilIcon } from './icons';

/** The project name at the top of the page; click to rename. */
export function ProjectName() {
  const { t } = useT();
  const name = useProject((s) => s.name);
  const setName = useProject((s) => s.setName);
  const status = useSaveStatus();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);

  const statusText = {
    saved: t.projects.statusSaved,
    unsaved: t.projects.statusUnsaved,
    never: t.projects.statusNever,
  }[status];

  if (editing) {
    const commit = () => {
      setName(draft.trim());
      setEditing(false);
    };
    return (
      <input
        className="name-input"
        aria-label={t.projects.name}
        value={draft}
        placeholder={t.projects.untitled}
        // biome-ignore lint/a11y/noAutofocus: the field appears because the user asked to rename
        autoFocus
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') setEditing(false);
        }}
      />
    );
  }

  return (
    <div className="project-name">
      <button
        type="button"
        className="name-button"
        title={t.projects.rename}
        onClick={() => {
          setDraft(name);
          setEditing(true);
        }}
      >
        <span className="ellipsis">{name || t.projects.untitled}</span>
        <PencilIcon size={14} className="muted" />
      </button>
      <span className="muted small save-status" data-status={status}>
        {statusText}
      </span>
    </div>
  );
}
