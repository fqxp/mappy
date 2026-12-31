import { useId } from 'react';
import { useT } from '../i18n';
import { type RendererGroup, renderers } from '../map/renderers';
import { currentFrame, useCurrentFrame, useProject } from '../state/project';
import { NorthIcon, RotateLeftIcon, RotateRightIcon } from './icons';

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
  const bearing = useCurrentFrame().cut.bearing;
  const windRose = useProject((s) => s.windRose);
  const rotate = (deg: number | null) => {
    const s = useProject.getState();
    const cut = currentFrame(s).cut;
    s.setCut({ ...cut, bearing: deg === null ? 0 : cut.bearing + deg });
  };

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

      <section className="stack-10 divided" aria-labelledby="rotation-title">
        <h3 id="rotation-title" className="section-label">
          {t.baseMap.rotation}
        </h3>
        <div className="rotation-row">
          <button
            type="button"
            className="icon-button bordered"
            aria-label={t.baseMap.rotateLeft}
            title={t.baseMap.rotateLeft}
            onClick={() => rotate(-1)}
          >
            <RotateLeftIcon size={16} />
          </button>
          <output className="numeric rotation-value" aria-live="polite">
            {Math.round(bearing)}°
          </output>
          <button
            type="button"
            className="icon-button bordered"
            aria-label={t.baseMap.rotateRight}
            title={t.baseMap.rotateRight}
            onClick={() => rotate(1)}
          >
            <RotateRightIcon size={16} />
          </button>
          <button type="button" className="text-button" onClick={() => rotate(null)}>
            <NorthIcon size={16} />
            <span>{t.baseMap.toNorth}</span>
          </button>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={windRose}
            onChange={(e) => useProject.getState().setWindRose(e.target.checked)}
          />
          <span>{t.baseMap.windRose}</span>
        </label>
      </section>
    </div>
  );
}
