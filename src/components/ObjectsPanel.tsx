import { useEffect } from 'react';
import { format, useT } from '../i18n';
import { addFreeLabel, addPlace, openEditor, runSearch } from '../objects/actions';
import { brightness, type MapObject, osmRefString, shownAs } from '../objects/model';
import type { Place } from '../objects/nominatim';
import { loadOutlines } from '../objects/outlines';
import { useGeometries } from '../state/geometries';
import { useCurrentFrame, useProject } from '../state/project';
import { useSearch } from '../state/search';
import { type Hover, useUi } from '../state/ui';
import {
  AreaIcon,
  CloseIcon,
  EyeIcon,
  EyeOffIcon,
  LabelIcon,
  LineIcon,
  PencilIcon,
  PickIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
} from './icons';

/** "Objects" tab: search, pick from the map, and the list of highlighted objects. */
export function ObjectsPanel() {
  const { t, lang } = useT();
  useEffect(() => () => useUi.getState().setHover(null), []);
  const query = useSearch((s) => s.query);
  const setQuery = useSearch((s) => s.setQuery);
  const pickMode = useUi((s) => s.pickMode);
  const setPickMode = useUi((s) => s.setPickMode);
  const setExpanded = useUi((s) => s.setSheetExpanded);

  return (
    <div className="stack-14">
      <form
        className="search-row"
        onSubmit={(e) => {
          e.preventDefault();
          setExpanded(true);
          void runSearch(query, lang);
        }}
      >
        <label className="search-field">
          <SearchIcon size={16} className="muted" />
          <span className="visually-hidden">{t.objects.searchLabel}</span>
          <input
            type="search"
            value={query}
            placeholder={t.objects.searchPlaceholder}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setExpanded(true)}
            enterKeyHint="search"
          />
        </label>
        <button type="submit" className="button">
          {t.objects.find}
        </button>
      </form>
      <button
        type="button"
        className="text-button full"
        aria-pressed={pickMode}
        onClick={() => setPickMode(!pickMode)}
      >
        <PickIcon size={16} />
        <span>{t.objects.pick}</span>
      </button>

      <Results />
      <ObjectList />
    </div>
  );
}

/** Shows `hover` on the map while the pointer (or keyboard focus) is on the element. */
function hoverProps(hover: Exclude<Hover, null>) {
  const set = () => useUi.getState().setHover(hover);
  // Only clear if this item is still the one shown: a late blur (e.g. a button that becomes
  // disabled after a click) must not clear the highlight of the item now under the pointer.
  const unset = () => {
    const current = useUi.getState().hover;
    const same =
      current?.kind === hover.kind &&
      (current.kind === 'place'
        ? hover.kind === 'place' && current.place.osm.id === hover.place.osm.id
        : hover.kind === 'object' && current.id === hover.id);
    if (same) useUi.getState().setHover(null);
  };
  return { onMouseEnter: set, onMouseLeave: unset, onFocus: set, onBlur: unset };
}

function Results() {
  const { t } = useT();
  const status = useSearch((s) => s.status);
  const source = useSearch((s) => s.source);
  const results = useSearch((s) => s.results);
  const clear = useSearch((s) => s.clear);
  const objects = useProject((s) => s.objects);
  const frame = useCurrentFrame();
  if (status === 'idle') return null;

  const isOn = (p: Place) => {
    const id = osmRefString(p.osm);
    return objects.some((o) => o.id === id) && !frame.hidden.includes(id);
  };

  return (
    <section className="results" aria-labelledby="results-title" aria-busy={status === 'loading'}>
      <div className="results-head">
        <h3 id="results-title" className="section-label">
          {source === 'pick' ? t.objects.pickResults : t.objects.results}
        </h3>
        <button
          type="button"
          className="icon-button small-icon"
          aria-label={t.close}
          onClick={() => {
            useUi.getState().setHover(null);
            clear();
          }}
        >
          <CloseIcon size={16} />
        </button>
      </div>
      {status === 'loading' && <p className="muted small">{t.objects.searching}</p>}
      {status === 'error' && (
        <p className="small" role="alert">
          {t.objects.searchError}
        </p>
      )}
      {status === 'done' && results.length === 0 && (
        <p className="muted small">{t.objects.noResults}</p>
      )}
      {results.map((p) => {
        const on = isOn(p);
        return (
          <div
            key={osmRefString(p.osm)}
            className="result"
            {...hoverProps({ kind: 'place', place: p })}
          >
            <div className="result-text">
              <span className="result-name">{p.name}</span>
              <span className="muted tiny-left" title={p.displayName}>
                {[p.category, p.displayName.split(', ').slice(1, 3).join(', ')]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
            <button
              type="button"
              className={on ? 'text-button compact' : 'button compact'}
              disabled={on}
              onClick={() => addPlace(p)}
            >
              {on ? t.objects.added : t.objects.add}
            </button>
          </div>
        );
      })}
      <p className="muted tiny-left">{t.objects.source}</p>
    </section>
  );
}

function KindIcon({ o }: { o: MapObject }) {
  const kind = shownAs(o);
  const Icon = { area: AreaIcon, line: LineIcon, point: PinIcon, label: LabelIcon }[kind];
  const color = kind === 'area' ? o.style.fill : kind === 'label' ? null : o.style.color;
  return (
    <span
      className="kind-swatch"
      style={
        color ? { background: color, color: brightness(color) < 0.6 ? '#fff' : '#16191d' } : {}
      }
      aria-hidden="true"
    >
      <Icon size={14} />
    </span>
  );
}

function ObjectList() {
  const { t, lang } = useT();
  const objects = useProject((s) => s.objects);
  const frame = useCurrentFrame();
  const index = useProject((s) => s.current);
  const toggleHidden = useProject((s) => s.toggleHidden);
  const geometries = useGeometries((s) => s.byId);
  const editing = useUi((s) => s.editing?.id);
  const frameName = frame.name || format(t.frames.frame, { n: index + 1 });

  return (
    <section className="stack-2" aria-labelledby="objects-title">
      <div className="results-head">
        <h3 id="objects-title" className="section-label ellipsis">
          {format(t.objects.listTitle, { frame: frameName })}
        </h3>
        <button
          type="button"
          className="text-button compact"
          onClick={() => openEditor(addFreeLabel(t.objects.newLabel))}
        >
          <PlusIcon size={14} />
          <span>{t.objects.freeLabel}</span>
        </button>
      </div>
      {objects.length === 0 && <p className="muted small">{t.objects.empty}</p>}
      {Object.values(geometries).some((g) => g.status === 'error') && (
        <button
          type="button"
          className="text-button compact"
          onClick={() => void loadOutlines(lang)}
        >
          {t.projects.retry}
        </button>
      )}
      <ul className="object-list">
        {objects.map((o) => {
          const visible = !frame.hidden.includes(o.id);
          const status = geometries[o.id]?.status;
          const note =
            status === 'loading'
              ? t.objects.loading
              : status === 'missing'
                ? t.objects.missing
                : status === 'error'
                  ? t.objects.failed
                  : (o.category ?? '');
          return (
            <li
              key={o.id}
              className="object-row"
              data-active={editing === o.id}
              {...hoverProps({ kind: 'object', id: o.id })}
            >
              <button
                type="button"
                className="icon-button"
                aria-label={visible ? t.objects.hide : t.objects.show}
                title={visible ? t.objects.hide : t.objects.show}
                aria-pressed={visible}
                onClick={() => toggleHidden(o.id)}
              >
                {visible ? <EyeIcon /> : <EyeOffIcon className="muted" />}
              </button>
              <div className="object-text" data-hidden={!visible}>
                <KindIcon o={o} />
                <span className="object-names">
                  <span className="ellipsis">{o.name}</span>
                  <span className="muted tiny-left ellipsis">
                    {[
                      t.objects.kinds[o.kind],
                      o.asPoint && shownAs(o) === 'point' ? t.objects.asPoint : '',
                      note,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label={format(t.objects.edit, { name: o.name })}
                title={format(t.objects.edit, { name: o.name })}
                aria-pressed={editing === o.id}
                onClick={() =>
                  editing === o.id ? useUi.getState().setEditing(null) : openEditor(o.id)
                }
              >
                <PencilIcon size={16} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
