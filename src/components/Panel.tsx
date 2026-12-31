import { useId } from 'react';
import { useT } from '../i18n';
import { useUi } from '../state/ui';
import { ChevronLeftIcon, PanelIcon } from './icons';
import { ObjectsPanel } from './ObjectsPanel';
import { StylePanel } from './StylePanel';

type Tab = 'objects' | 'map';

/**
 * Side panel on desktop, bottom sheet on phones (switched by CSS at 768 px).
 * The sheet starts collapsed so the map keeps most of the screen.
 */
export function Panel() {
  const { t } = useT();
  const tab = useUi((s) => s.panelTab);
  const setTab = useUi((s) => s.setPanelTab);
  const hidden = useUi((s) => s.panelHidden);
  const setHidden = useUi((s) => s.setPanelHidden);
  const expanded = useUi((s) => s.sheetExpanded);
  const setExpanded = useUi((s) => s.setSheetExpanded);
  const tabsId = useId();

  if (hidden) {
    return (
      <button type="button" className="floating-button show-panel" onClick={() => setHidden(false)}>
        <PanelIcon />
        <span>{t.panel.show}</span>
      </button>
    );
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'objects', label: t.panel.tabObjects },
    { id: 'map', label: t.panel.tabMap },
  ];

  return (
    <section className="panel" data-expanded={expanded} aria-label={t.panel.label}>
      <button
        type="button"
        className="sheet-grabber"
        aria-label={expanded ? t.panel.collapse : t.panel.expand}
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <span />
      </button>
      <div className="panel-top">
        <div className="tabs" role="tablist">
          {tabs.map((tb) => (
            <button
              key={tb.id}
              type="button"
              role="tab"
              id={`${tabsId}-${tb.id}`}
              aria-selected={tab === tb.id}
              aria-controls={`${tabsId}-panel`}
              className="tab"
              onClick={() => {
                setTab(tb.id);
                setExpanded(true);
              }}
            >
              {tb.label}
            </button>
          ))}
          <button
            type="button"
            className="icon-button small-icon desktop-only"
            aria-label={t.panel.hide}
            title={t.panel.hide}
            onClick={() => setHidden(true)}
          >
            <ChevronLeftIcon size={16} />
          </button>
        </div>
      </div>
      <div
        className="panel-body"
        role="tabpanel"
        id={`${tabsId}-panel`}
        aria-labelledby={`${tabsId}-${tab}`}
      >
        {tab === 'map' ? <StylePanel /> : <ObjectsPanel />}
      </div>
    </section>
  );
}
