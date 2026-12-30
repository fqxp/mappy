import { useEffect, useId, useRef, useState } from 'react';
import { format, type LangPref, languageNames, resolveLang, useT } from '../i18n';
import { useSettings } from '../state/settings';
import { CheckIcon, InfoIcon, MoreIcon } from './icons';

/** The ⋮ menu: language choice and the About dialog. */
export function MoreMenu({ onAbout }: { onAbout: () => void }) {
  const { t } = useT();
  const langPref = useSettings((s) => s.lang);
  const setLang = useSettings((s) => s.setLang);
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const items: { value: LangPref; label: string }[] = [
    {
      value: 'browser',
      label: format(t.langBrowser, { lang: languageNames[resolveLang('browser')] }),
    },
    { value: 'en', label: languageNames.en },
    { value: 'de', label: languageNames.de },
  ];

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    menu?.querySelector<HTMLElement>('[role^="menuitem"][aria-checked="true"]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const entries = [...(menu?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])];
      const i = entries.indexOf(document.activeElement as HTMLElement);
      const next = e.key === 'ArrowDown' ? i + 1 : i - 1;
      entries[(next + entries.length) % entries.length]?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="icon-button"
        aria-label={t.more}
        title={t.more}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <MoreIcon />
      </button>
      {open && (
        <>
          <div className="menu-backdrop" onMouseDown={() => close(false)} aria-hidden="true" />
          <div ref={menuRef} id={menuId} className="menu" role="menu" aria-label={t.more}>
            <div className="section-label menu-label" id={`${menuId}-lang`}>
              {t.language}
            </div>
            {/* biome-ignore lint/a11y/useSemanticElements: ARIA menus group items with role=group, not fieldset */}
            <div role="group" aria-labelledby={`${menuId}-lang`}>
              {items.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={langPref === item.value}
                  className="menu-item"
                  onClick={() => {
                    setLang(item.value);
                    close();
                  }}
                >
                  <CheckIcon className="menu-check accent" />
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
            <hr className="menu-sep" />
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                close(false);
                onAbout();
              }}
            >
              <InfoIcon />
              <span>{t.about}</span>
            </button>
          </div>
        </>
      )}
    </>
  );
}
