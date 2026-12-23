// Choice of a piece of a capture: click on an anchor (app element with an
// identifier) or drag a free box.

import { useRef, useState } from 'react';
import { t } from '../shared/i18n.ts';
import type { Project, SourceRect } from '../shared/model.ts';
import { fileUrl } from './Composition.tsx';

export interface RegionValue {
  anchor?: string;
  rect?: SourceRect;
}

export function RegionPicker({ project, scene, locale, value, onChange }: { project: Project; scene: string; locale: string; value: RegionValue; onChange(v: RegionValue): void }) {
  const cap = project.captures[locale]?.[scene];
  const box = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<SourceRect | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  if (!cap) return <p className="hint warn">{t('The capture {code}/{scene} is missing.', { code: locale, scene })}</p>;

  const at = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  // The smallest ones on top: inside a row the title can be chosen.
  const anchors = Object.entries(cap.anchors ?? {}).sort((a, b) => b[1].w * b[1].h - a[1].w * a[1].h);
  const shown = draft ?? (value.anchor ? cap.anchors?.[value.anchor] : value.rect);
  const pct = (r: SourceRect) => ({ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` });

  return (
    <div
      ref={box}
      className="region-picker"
      style={{ aspectRatio: `${cap.width} / ${cap.height}` }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).dataset.anchor) return;
        start.current = at(e);
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        const p = at(e), s = start.current;
        setDraft({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) });
      }}
      onPointerUp={() => {
        start.current = null;
        if (draft && draft.w > 0.02 && draft.h > 0.01) onChange({ rect: draft });
        setDraft(null);
      }}
    >
      <img src={fileUrl(project, cap.file, cap.sha)} alt="" draggable={false} />
      {anchors.map(([name, r]) => (
        <button
          key={name}
          type="button"
          data-anchor={name}
          title={name}
          className={`region-anchor${value.anchor === name ? ' on' : ''}`}
          style={pct(r)}
          onClick={() => onChange({ anchor: name })}
        />
      ))}
      {shown && <div className="region-sel" style={pct(shown)} />}
    </div>
  );
}
