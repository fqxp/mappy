import { type ReactNode, useEffect, useId, useRef } from 'react';
import { useT } from '../i18n';
import { CloseIcon } from './icons';

type DialogProps = {
  title: ReactNode;
  /** Shown left of the title, e.g. an icon. */
  leading?: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
};

/** Modal dialog: closes on Escape and backdrop click, returns focus to where it came from. */
export function Dialog({ title, leading, subtitle, onClose, children }: DialogProps) {
  const { t } = useT();
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [onClose]);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: backdrop click is a mouse shortcut; Escape and the close button cover keyboards
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="dialog-head">
          {leading}
          <div className="dialog-titles">
            <h2 id={titleId}>{title}</h2>
            {subtitle && <span className="muted small">{subtitle}</span>}
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label={t.close}
            title={t.close}
          >
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
