// Small controls shared by the interface.

import { CSSProperties, Fragment, ReactNode, useEffect, useRef, useState } from 'react';
import { joinAlpha, parseColor, splitAlpha } from '../shared/color.ts';
import { t } from '../shared/i18n.ts';
import type { Fill } from '../shared/model.ts';

const PATHS: Record<string, string> = {
  text: 'M4 5h12M10 5v11M7.5 16h5',
  device: 'M6.5 2.5h7a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 5 16V4a1.5 1.5 0 0 1 1.5-1.5ZM8.5 5h3',
  image: 'M3.5 4.5h13v11h-13zM3.5 13l3.5-3.5 3 3 2.5-2.5 4 4M12.5 8a1 1 0 1 0 0-.01',
  shape: 'M3.5 3.5h8v8h-8zM12 8.6a4.4 4.4 0 1 1-3.4 3.4',
  graphic: 'M9 3c.5 4 2 5.5 6 6-4 .5-5.5 2-6 6-.5-4-2-5.5-6-6 4-.5 5.5-2 6-6ZM15.5 12.5c.2 1.6.9 2.3 2.5 2.5-1.6.2-2.3.9-2.5 2.5-.2-1.6-.9-2.3-2.5-2.5 1.6-.2 2.3-.9 2.5-2.5Z',
  watch: 'M7 5.5h6a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2ZM7.5 5.5 8 2.5h4l.5 3M7.5 14.5 8 17.5h4l.5-3',
  plus: 'M10 4v12M4 10h12',
  undo: 'M7 5 3.5 8.5 7 12M4 8.5h7.5a4 4 0 0 1 0 8H9',
  redo: 'M13 5l3.5 3.5L13 12M16 8.5H8.5a4 4 0 0 0 0 8H11',
  eye: 'M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5ZM10 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z',
  eyeOff: 'M3 3l14 14M8.2 5.3A7 7 0 0 1 10 5c4.7 0 7.5 5 7.5 5a13 13 0 0 1-2.3 2.8M12.6 14.4A7 7 0 0 1 10 15c-4.7 0-7.5-5-7.5-5a13 13 0 0 1 3-3.4',
  lock: 'M6 9V6.5a4 4 0 0 1 8 0V9M5 9h10v7.5H5z',
  unlock: 'M6 9V6.5a4 4 0 0 1 7.6-1.7M5 9h10v7.5H5z',
  trash: 'M4.5 6h11M8 6V4h4v2M6 6l.7 10h6.6L14 6',
  copy: 'M7 7h9v9H7zM4 13V4h9',
  up: 'M10 15V5M5.5 9.5 10 5l4.5 4.5',
  down: 'M10 5v10M5.5 10.5 10 15l4.5-4.5',
  check: 'M4.5 10.5 8.5 14l7-8',
  alert: 'M10 3.5 17.5 16h-15zM10 8.5v3.5M10 14.2v.1',
  close: 'M5 5l10 10M15 5 5 15',
  play: 'M6.5 4.5v11l9-5.5z',
  export: 'M10 12.5V3.5M6.5 7 10 3.5 13.5 7M4 12.5v4h12v-4',
  fit: 'M3.5 7.5v-4h4M16.5 7.5v-4h-4M3.5 12.5v4h4M16.5 12.5v4h-4',
  folder: 'M3 5.5h5l1.5 2H17v8.5H3z',
  camera: 'M3 7h3l1.2-2h5.6L14 7h3v9H3zM10 14a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z',
  chevron: 'M7.5 5 12.5 10 7.5 15',
  left: 'M12.5 5 7.5 10l5 5',
  alignLeft: 'M4 5h12M4 10h8M4 15h10',
  alignCenter: 'M4 5h12M6 10h8M5 15h10',
  alignRight: 'M4 5h12M8 10h8M6 15h10',
  top: 'M4 4h12M10 16V7.5M6.5 11 10 7.5 13.5 11',
  middle: 'M4 10h12M10 3v4M10 17v-4',
  bottom: 'M4 16h12M10 4v8.5M6.5 9 10 12.5 13.5 9',
  front: 'M4 16h12M10 13V4M6 8l4-4 4 4',
  back: 'M4 4h12M10 7v9M6 12l4 4 4-4',
  home: 'M3.5 9.5 10 4l6.5 5.5M5.5 8.5v7.5h9V8.5',
  centerH: 'M10 3v14M5 7h10v6H5z',
  lens: 'M9 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM13 13l4 4',
  cutout: 'M5.5 3.5h9v13h-9zM2.5 8h15v4.5h-15z',
  lift: 'M6 4h8v12H6zM3 9.5h10.5v4H3zM15.5 7.5l2-2M15.5 5.5h2v2',
  edgeLeft: 'M4 3v14M7 6h8v3H7zM7 11h5v3H7z',
  edgeCenterX: 'M10 3v14M5 6h10v3H5zM7 11h6v3H7z',
  edgeRight: 'M16 3v14M5 6h8v3H5zM8 11h5v3H8z',
  edgeTop: 'M3 4h14M6 7h3v8H6zM11 7h3v5h-3z',
  edgeCenterY: 'M3 10h14M6 5h3v10H6zM11 7h3v6h-3z',
  edgeBottom: 'M3 16h14M6 5h3v8H6zM11 8h3v5h-3z',
  distributeH: 'M4 3v14M16 3v14M8.5 6h3v8h-3z',
  distributeV: 'M3 4h14M3 16h14M6 8.5h8v3H6z',
  group: 'M3.5 3.5h13v13h-13zM6.5 6.5h4.5v4.5H6.5zM9.5 9.5h4v4h-4z',
  ungroup: 'M3.5 3.5h7v7h-7zM9.5 9.5h7v7h-7z',
  repeatRight: 'M3.5 5h6v10h-6zM11.5 10h5.5M14.5 7.5 17 10l-2.5 2.5',
  paste: 'M7 4.5H5v12h10v-12h-2M7 3.5h6v2.5H7z',
  star: 'M10 3l2.1 4.5 4.9.6-3.6 3.4.9 4.9L10 14l-4.3 2.4.9-4.9L3 8.1l4.9-.6z',
};

export function Icon({ name, size = 16 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name] ?? ''} />
    </svg>
  );
}

export function IconButton({ icon, label, onClick, disabled, active, danger }: { icon: string; label: string; onClick?: () => void; disabled?: boolean; active?: boolean; danger?: boolean }) {
  return (
    <button type="button" className={`icon-btn${active ? ' active' : ''}${danger ? ' danger' : ''}`} title={label} aria-label={label} onClick={onClick} disabled={disabled}>
      <Icon name={icon} />
    </button>
  );
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      <header>
        <h3>{title}</h3>
        {action}
      </header>
      <div className="group">{children}</div>
    </section>
  );
}

/**
 * `plain` for rows with several buttons: inside a label, a click on the row name
 * would press the first one.
 */
export function Row({ label, hint, plain, children }: { label: string; hint?: string; plain?: boolean; children: ReactNode }) {
  const Tag = plain ? 'div' : 'label';
  return (
    <Tag className="row" title={hint}>
      <span className="row-label">{label}</span>
      <span className="row-control">{children}</span>
    </Tag>
  );
}

/** Number field: applies while typing, up/down arrows for small steps. */
export function NumberField({ value, onChange, min, max, step = 1, suffix, label }: { value: number; onChange(v: number): void; min?: number; max?: number; step?: number; suffix?: string; label?: string }) {
  const [text, setText] = useState(String(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(String(value));
  }, [value]);
  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
  const apply = (raw: string) => {
    const n = Number(raw.replace(',', '.'));
    if (raw.trim() !== '' && Number.isFinite(n)) onChange(clamp(n));
  };
  return (
    <span className="num-field">
      {label && <span className="num-label">{label}</span>}
      <input
        value={text}
        inputMode="decimal"
        onFocus={(e) => {
          focused.current = true;
          e.target.select();
        }}
        onBlur={() => {
          focused.current = false;
          setText(String(value));
        }}
        onChange={(e) => {
          setText(e.target.value);
          apply(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const delta = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
            const next = clamp(Math.round((value + delta) * 100) / 100);
            setText(String(next));
            onChange(next);
          } else if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
      />
      {suffix && <span className="num-suffix">{suffix}</span>}
    </span>
  );
}

/** Splits #rrggbbaa into solid color and opacity 0..1. */
export { joinAlpha, splitAlpha };

/**
 * Color with the opacity slider below. The field shows six digits if the color is
 * solid and eight (#rrggbbaa) if it has opacity: what you read is what gets copied
 * and what is in the project. Field and slider update each other.
 * Six digits typed or pasted change the color and keep the opacity.
 * `alpha={false}` where transparency makes no sense. `extra` sits on the color row.
 */
export function ColorField({ value, onChange, alpha = true, extra }: { value: string; onChange(v: string): void; alpha?: boolean; extra?: ReactNode }) {
  const parts = splitAlpha(value);
  const valid = /^#[0-9a-f]{6}$/i.test(parts.hex);
  const hex = valid ? parts.hex : '#000000';
  const shown = valid ? (alpha ? joinAlpha(parts.hex, parts.alpha) : parts.hex) : value;
  const [text, setText] = useState(shown);
  // While typing, the text is not rewritten: at six digits the opacity would appear
  // at the end right away, and you could not type your own.
  const focused = useRef(false);
  const dirty = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(shown);
  }, [shown]);
  const set = (h: string, a: number): string => {
    const next = alpha ? joinAlpha(h, a) : h;
    if (next !== value) onChange(next);
    return next;
  };
  const accept = (raw: string, loose: boolean): string | null => {
    const c = parseColor(raw, loose);
    return c ? set(c.hex, c.alpha ?? parts.alpha) : null;
  };
  const percent = Math.round(parts.alpha * 100);
  return (
    <span className={`color-field${alpha ? ' with-alpha' : ''}`}>
      <span className="color-line">
        <span className="swatch">
          <i style={{ background: alpha ? joinAlpha(hex, parts.alpha) : hex }} />
          <input type="color" value={hex} onChange={(e) => set(e.target.value, parts.alpha)} />
        </span>
        <input
          className="color-text"
          value={text}
          spellCheck={false}
          onFocus={() => {
            focused.current = true;
          }}
          onChange={(e) => {
            dirty.current = true;
            setText(e.target.value);
            accept(e.target.value, false);
          }}
          onPaste={(e) => {
            const next = accept(e.clipboardData.getData('text'), true);
            if (next === null) return;
            e.preventDefault();
            dirty.current = false;
            setText(next);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          }}
          onBlur={() => {
            focused.current = false;
            const next = dirty.current ? accept(text, true) : null;
            dirty.current = false;
            setText(next ?? shown);
          }}
        />
        {extra}
      </span>
      {alpha && (
        <span className="alpha-line" title={t('Color opacity')}>
          <input
            type="range"
            className="alpha-slider"
            min={0}
            max={100}
            value={percent}
            style={{ '--c': hex } as CSSProperties}
            onChange={(e) => set(hex, Number(e.target.value) / 100)}
          />
          <NumberField value={percent} min={0} max={100} suffix="%" onChange={(a) => set(hex, a / 100)} />
        </span>
      )}
    </span>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label?: string; icon?: string; title?: string }[]; onChange(v: T): void }) {
  return (
    <span className="segmented">
      {options.map((o) => (
        <button key={o.value} type="button" className={o.value === value ? 'on' : ''} title={o.title ?? o.label} onClick={() => onChange(o.value)}>
          {o.icon ? <Icon name={o.icon} size={15} /> : o.label}
        </button>
      ))}
    </span>
  );
}

export function Toggle({ value, onChange }: { value: boolean; onChange(v: boolean): void }) {
  return <button type="button" role="switch" aria-checked={value} className={`toggle${value ? ' on' : ''}`} onClick={() => onChange(!value)} />;
}

/** `alpha={false}` for the project background: transparency makes no sense there. */
export function FillEditor({ fill, onChange, alpha = true }: { fill: Fill; onChange(f: Fill): void; alpha?: boolean }) {
  const first = fill.type === 'solid' ? fill.color : fill.stops[0].color;
  const setType = (kind: Fill['type']) => {
    if (kind === fill.type) return;
    if (kind === 'solid') onChange({ type: 'solid', color: alpha ? first : splitAlpha(first).hex });
    else if (kind === 'linear') onChange({ type: 'linear', angle: 160, stops: fill.type === 'radial' ? fill.stops : [{ color: first, pos: 0 }, { color: '#f2a93b', pos: 100 }] });
    // The radial fill starts as a glow: from the solid color to transparent.
    else onChange({ type: 'radial', stops: fill.type === 'linear' ? fill.stops : [{ color: first, pos: 0 }, { color: joinAlpha(splitAlpha(first).hex, 0), pos: 100 }] });
  };
  return (
    <div className="fill-editor">
      <Row label={t('Type')}>
        <Segmented<Fill['type']>
          value={fill.type}
          options={[{ value: 'solid', label: t('Solid') }, { value: 'linear', label: t('Linear'), title: t('Linear gradient') }, { value: 'radial', label: t('Radial'), title: t('From center to edges: with a transparent last color it makes a glow') }]}
          onChange={setType}
        />
      </Row>
      {fill.type === 'solid' ? (
        <Row label={t('Color')}><ColorField alpha={alpha} value={fill.color} onChange={(color) => onChange({ type: 'solid', color })} /></Row>
      ) : (
        <>
          {fill.type === 'linear' && <Row label={t('Angle')}><NumberField value={fill.angle} suffix="°" onChange={(angle) => onChange({ ...fill, angle })} /></Row>}
          {fill.stops.map((s, i) => (
            <div className="stop-row" key={i}>
              <ColorField
                alpha={alpha}
                value={s.color}
                onChange={(color) => onChange({ ...fill, stops: fill.stops.map((x, j) => (j === i ? { ...x, color } : x)) })}
                extra={
                  <>
                    <span title={t('Position along the gradient')}><NumberField value={s.pos} min={0} max={100} label="↦" onChange={(pos) => onChange({ ...fill, stops: fill.stops.map((x, j) => (j === i ? { ...x, pos } : x)) })} /></span>
                    <IconButton icon="close" label={t('Remove color')} disabled={fill.stops.length <= 2} onClick={() => onChange({ ...fill, stops: fill.stops.filter((_, j) => j !== i) })} />
                  </>
                }
              />
            </div>
          ))}
          <button type="button" className="link-btn" onClick={() => onChange({ ...fill, stops: [...fill.stops, { color: '#ffffff', pos: 50 }] })}>{t('+ Add color')}</button>
        </>
      )}
    </div>
  );
}

/** Pop-up menu anchored to the button. */
export function Popover({ trigger, children, align = 'left', className }: { trigger(open: boolean, toggle: () => void): ReactNode; children(close: () => void): ReactNode; align?: 'left' | 'right'; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key);
    };
  }, [open]);
  return (
    <div className="popover-anchor" ref={ref}>
      {trigger(open, () => setOpen((o) => !o))}
      {open && <div className={`popover ${align} ${className ?? ''}`}>{children(() => setOpen(false))}</div>}
    </div>
  );
}

/**
 * Translated phrase with marked parts: <b>…</b> in bold and the {name} placeholders
 * replaced by the given nodes (code, links). This way the phrase stays whole in the
 * translation even with a formatted piece inside.
 */
export function richText(text: string, nodes: Record<string, ReactNode> = {}): ReactNode[] {
  return text.split(/(<b>.*?<\/b>|\{\w+\})/).map((part, i) => {
    const bold = /^<b>(.*)<\/b>$/.exec(part);
    if (bold) return <strong key={i}>{bold[1]}</strong>;
    const slot = /^\{(\w+)\}$/.exec(part);
    if (slot && slot[1] in nodes) return <Fragment key={i}>{nodes[slot[1]]}</Fragment>;
    return part;
  });
}

export function pickFile(accept: string, multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.click();
  });
}
