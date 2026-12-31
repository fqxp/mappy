import { type PointerEvent, type ReactNode, useEffect, useId, useRef } from 'react';
import { format, useT } from '../i18n';
import { symbolPath } from '../objects/draw';
import { FONTS, type FontName, type MapObject, PALETTE, SYMBOLS, shownAs } from '../objects/model';
import { useProject } from '../state/project';
import { useUi } from '../state/ui';
import { CloseIcon, GripIcon, TrashIcon } from './icons';

/**
 * Style and label of one object, in a dialog the user can drag out of the way.
 * Changes apply immediately; there is only a close button.
 */
export function ObjectEditor() {
  const editing = useUi((s) => s.editing);
  const obj = useProject((s) => s.objects.find((o) => o.id === editing?.id));
  useEffect(() => {
    if (editing && !obj) useUi.getState().setEditing(null);
  }, [editing, obj]);
  if (!editing || !obj) return null;
  return <EditorDialog obj={obj} x={editing.x} y={editing.y} />;
}

function EditorDialog({ obj, x, y }: { obj: MapObject; x: number; y: number }) {
  const { t } = useT();
  const e = t.editor;
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const { updateStyle, updateLabel, updateObject, removeObject } = useProject.getState();
  const close = () => useUi.getState().setEditing(null);
  const s = obj.style;
  const l = obj.label;
  const id = obj.id;
  const shown = shownAs(obj);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') useUi.getState().setEditing(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const onDown = (ev: PointerEvent<HTMLDivElement>) => {
    if ((ev.target as Element).closest('button')) return;
    ev.currentTarget.setPointerCapture(ev.pointerId);
    drag.current = { x: ev.clientX, y: ev.clientY };
  };
  const onMove = (ev: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const box = ref.current;
    const parent = box?.parentElement;
    if (!d || !box || !parent) return;
    const nx = Math.min(parent.clientWidth - 80, Math.max(0, x + ev.clientX - d.x));
    const ny = Math.min(parent.clientHeight - 48, Math.max(0, y + ev.clientY - d.y));
    drag.current = { x: ev.clientX, y: ev.clientY };
    useUi.getState().moveEditor(nx, ny);
  };
  const onUp = () => {
    drag.current = null;
  };

  return (
    <div
      ref={ref}
      className="editor"
      role="dialog"
      aria-labelledby={titleId}
      style={{ left: x, top: y }}
    >
      <div
        className="editor-head"
        title={e.drag}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <GripIcon className="muted" />
        <div className="editor-titles">
          <h2 id={titleId} className="ellipsis">
            {obj.name}
          </h2>
          <span className="muted tiny-left ellipsis">
            {obj.kind === 'label'
              ? e.freeSub
              : [
                  t.objects.kinds[obj.kind],
                  obj.category,
                  obj.osm && `OSM ${obj.osm.type}${obj.osm.id}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
          </span>
        </div>
        <button
          type="button"
          className="icon-button"
          aria-label={e.remove}
          title={e.remove}
          onClick={() => removeObject(id)}
        >
          <TrashIcon size={16} />
        </button>
        <button
          type="button"
          className="icon-button"
          aria-label={t.close}
          title={t.close}
          onClick={close}
        >
          <CloseIcon />
        </button>
      </div>

      <div className="editor-body">
        {(obj.kind === 'area' || obj.kind === 'line') && (
          <div className="stack-6">
            <label className="check">
              <input
                type="checkbox"
                checked={!!obj.asPoint}
                aria-describedby={`${titleId}-as-point`}
                onChange={(ev) => updateObject(id, { asPoint: ev.target.checked })}
              />
              <span>{e.asPoint}</span>
            </label>
            <p id={`${titleId}-as-point`} className="muted tiny-left hint">
              {e.asPointHint}
            </p>
          </div>
        )}

        {shown === 'area' && (
          <Section title={e.fill}>
            <Swatches value={s.fill} onPick={(c) => updateStyle(id, { fill: c })} />
            <Range
              label={e.opacity}
              value={Math.round(s.fillOpacity * 100)}
              unit="%"
              onChange={(v) => updateStyle(id, { fillOpacity: v / 100 })}
            />
          </Section>
        )}

        {(shown === 'area' || shown === 'line') && (
          <Section title={obj.kind === 'area' ? e.border : e.line}>
            <Swatches value={s.stroke} onPick={(c) => updateStyle(id, { stroke: c })} />
            <Range
              label={e.width}
              value={s.strokeWidth}
              min={0}
              max={12}
              step={0.5}
              unit=" px"
              onChange={(v) => updateStyle(id, { strokeWidth: v })}
            />
            <Range
              label={e.opacity}
              value={Math.round(s.strokeOpacity * 100)}
              unit="%"
              onChange={(v) => updateStyle(id, { strokeOpacity: v / 100 })}
            />
            <label className="check">
              <input
                type="checkbox"
                checked={s.dash}
                onChange={(ev) => updateStyle(id, { dash: ev.target.checked })}
              />
              <span>{e.dashed}</span>
            </label>
          </Section>
        )}

        {shown === 'point' && (
          <Section title={e.symbol}>
            <div className="symbol-row">
              {SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  className="symbol-option"
                  aria-label={e.symbols[sym]}
                  title={e.symbols[sym]}
                  aria-pressed={s.symbol === sym}
                  onClick={() => updateStyle(id, { symbol: sym })}
                >
                  <SymbolPreview symbol={sym} color={s.color} />
                </button>
              ))}
            </div>
            <Swatches value={s.color} onPick={(c) => updateStyle(id, { color: c })} />
            <Range
              label={e.size}
              value={s.size}
              min={8}
              max={40}
              unit=" px"
              onChange={(v) => updateStyle(id, { size: v })}
            />
          </Section>
        )}

        <Section
          title={e.label}
          aside={
            obj.kind !== 'label' && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={l.show}
                  onChange={(ev) => updateLabel(id, { show: ev.target.checked })}
                />
                <span>{e.show}</span>
              </label>
            )
          }
        >
          <textarea
            className="label-text"
            aria-label={e.text}
            rows={2}
            value={l.text}
            onChange={(ev) => {
              updateLabel(id, { text: ev.target.value });
              if (obj.kind === 'label')
                updateObject(id, { name: ev.target.value || t.objects.freeLabel });
            }}
          />
          <div className="label-tools">
            <button
              type="button"
              className="toggle bold"
              aria-label={e.bold}
              title={e.bold}
              aria-pressed={l.bold}
              onClick={() => updateLabel(id, { bold: !l.bold })}
            >
              B
            </button>
            <button
              type="button"
              className="toggle italic"
              aria-label={e.italic}
              title={e.italic}
              aria-pressed={l.italic}
              onClick={() => updateLabel(id, { italic: !l.italic })}
            >
              I
            </button>
            <button
              type="button"
              className="toggle"
              aria-pressed={l.halo}
              onClick={() => updateLabel(id, { halo: !l.halo })}
            >
              {e.halo}
            </button>
            <select
              aria-label={e.font}
              value={l.font}
              onChange={(ev) => updateLabel(id, { font: ev.target.value as FontName })}
            >
              {FONTS.map((f) => (
                <option key={f} value={f}>
                  {e.fonts[f]}
                </option>
              ))}
            </select>
          </div>
          <Range
            label={e.size}
            value={l.size}
            min={8}
            max={48}
            unit=" pt"
            onChange={(v) => updateLabel(id, { size: v })}
          />
          <Swatches value={l.color} onPick={(c) => updateLabel(id, { color: c })} />
          <div className="label-tools">
            {obj.kind !== 'label' && (
              <button
                type="button"
                className="text-button compact"
                onClick={() => updateLabel(id, { text: obj.name })}
              >
                {e.useName}
              </button>
            )}
            {obj.kind !== 'label' && (
              <button
                type="button"
                className="text-button compact"
                onClick={() => updateLabel(id, { dx: 0, dy: 0 })}
              >
                {e.resetPosition}
              </button>
            )}
          </div>
          <p className="muted tiny-left">{e.dragHint}</p>
        </Section>
      </div>
    </div>
  );
}

function Section(props: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="stack-10">
      <div className="results-head">
        <h3 className="section-label">{props.title}</h3>
        {props.aside}
      </div>
      {props.children}
    </section>
  );
}

function Swatches({ value, onPick }: { value: string; onPick: (c: string) => void }) {
  const { t } = useT();
  return (
    <div className="swatches">
      {PALETTE.map((c) => (
        <button
          key={c}
          type="button"
          className="swatch-button"
          style={{ background: c }}
          aria-label={format(t.editor.color, { c })}
          title={c}
          aria-pressed={value === c}
          onClick={() => onPick(c)}
        />
      ))}
      <input
        type="color"
        className="swatch-custom"
        aria-label={format(t.editor.color, { c: value })}
        value={value}
        onChange={(ev) => onPick(ev.target.value)}
      />
    </div>
  );
}

function Range(props: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  const { label, value, min = 0, max = 100, step = 1, unit, onChange } = props;
  return (
    <label className="range">
      <span className="muted">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(ev) => onChange(Number(ev.target.value))}
      />
      <span className="numeric range-value">
        {value}
        {unit}
      </span>
    </label>
  );
}

function SymbolPreview({ symbol, color }: { symbol: (typeof SYMBOLS)[number]; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = 24 * dpr;
    canvas.height = 24 * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, 24, 24);
    ctx.translate(12, symbol === 'pin' ? 21 : 12);
    const path = symbolPath(symbol, 7);
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke(path);
  }, [symbol, color]);
  return <canvas ref={ref} style={{ width: 24, height: 24 }} />;
}
