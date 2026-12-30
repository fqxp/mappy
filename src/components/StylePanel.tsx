import { useId } from 'react';
import { useT } from '../i18n';
import { type RendererGroup, renderers } from '../map/renderers';
import { useProject } from '../state/project';

const GROUPS: RendererGroup[] = ['own', 'openfreemap', 'versatiles', 'basemapde'];

/** "Map style" tab: base map style and what the base map shows. */
export function StylePanel() {
  const { t } = useT();
  const current = useProject((s) => s.renderer);
  const setRenderer = useProject((s) => s.setRenderer);
  const names = useProject((s) => s.baseNames);
  const pois = useProject((s) => s.basePois);
  const credit = useProject((s) => s.credit);
  const { setBaseNames, setBasePois, setCredit } = useProject.getState();
  const creditHintId = useId();

  return (
    <div className="stack-16">
      {GROUPS.map((group) => (
        <section key={group} className="stack-6" aria-labelledby={`grp-${group}`}>
          <div className="group-head">
            <h3 id={`grp-${group}`} className="section-label">
              {t.groups[group]}
            </h3>
            <span className="muted tiny">{t.groupNotes[group]}</span>
          </div>
          <div className="style-grid">
            {renderers
              .filter((r) => r.group === group)
              .map((r) => {
                const [land, water, park, road] = r.preview;
                const label = typeof r.label === 'string' ? r.label : t.styles[r.label.key];
                return (
                  <button
                    key={r.id}
                    type="button"
                    className="style-option"
                    aria-pressed={current === r.id}
                    onClick={() => setRenderer(r.id)}
                  >
                    <span className="swatch" style={{ background: land }} aria-hidden="true">
                      <span className="swatch-water" style={{ background: water }} />
                      <span className="swatch-park" style={{ background: park }} />
                      <span className="swatch-road" style={{ background: road }} />
                    </span>
                    <span className="ellipsis">{label}</span>
                  </button>
                );
              })}
          </div>
        </section>
      ))}

      <section className="stack-10 divided" aria-labelledby="base-map-title">
        <h3 id="base-map-title" className="section-label">
          {t.baseMap.title}
        </h3>
        <label className="check">
          <input type="checkbox" checked={names} onChange={(e) => setBaseNames(e.target.checked)} />
          <span>{t.baseMap.names}</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={pois} onChange={(e) => setBasePois(e.target.checked)} />
          <span>{t.baseMap.pois}</span>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={credit}
            aria-describedby={creditHintId}
            onChange={(e) => setCredit(e.target.checked)}
          />
          <span>{t.baseMap.credit}</span>
        </label>
        <p id={creditHintId} className="muted small hint">
          {t.baseMap.creditHint}
        </p>
      </section>
    </div>
  );
}
