// Continuous gallery with selection, dragging, resizing and rotation.

import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import type { TextMeasure } from '../shared/checks.ts';
import { BackgroundImage, Element, Project, canvasSize, formatOf, frameX } from '../shared/model.ts';
import { Box, boundsOf, expandGroups, intersects, unionBounds } from '../shared/layout.ts';
import { MAX_TILT, camera, projectedQuad } from '../shared/solid.ts';
import { Composition, fileUrl } from './Composition.tsx';
import { measureTexts, waitForAssets } from './measure.ts';
import type { ProjectStore } from './store.ts';
import { Icon } from './ui.tsx';
import { t } from '../shared/i18n.ts';

export interface StageHandle {
  fit(): void;
  focusFrame(index: number): void;
  zoomBy(factor: number): void;
  /** Point of the composition at the center of the view. */
  center(): { x: number; y: number };
  /** Point of the composition under the pointer, if it is over the canvas. */
  pointer(): { x: number; y: number } | null;
}

interface View {
  z: number;
  x: number;
  y: number;
}

type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
const HANDLES: Record<Handle, [number, number]> = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] };

type Drag =
  | { kind: 'pan'; sx: number; sy: number; view: View }
  // `starts` are the elements that move together; `click` is the selection to
  // apply if the pointer is released without having moved.
  | { kind: 'move'; id: string; sx: number; sy: number; starts: Element[]; box: Box & { rotated: boolean }; moved: boolean; click: string[] | null }
  | { kind: 'marquee'; id: string; ox: number; oy: number; keep: string[]; moved: boolean }
  | { kind: 'resize'; id: string; handle: Handle; sx: number; sy: number; start: Element }
  | { kind: 'rotate'; id: string; start: Element }
  | { kind: 'tilt'; id: string; sx: number; sy: number; tiltX: number; tiltY: number }
  // Background: `id` stays empty, it is not an element.
  | { kind: 'bg-move'; id: string; sx: number; sy: number; start: BackgroundImage; moved: boolean }
  | { kind: 'bg-resize'; id: string; handle: Handle; sx: number; sy: number; start: BackgroundImage };

interface Guide {
  axis: 'x' | 'y';
  pos: number;
}

interface Props {
  store: ProjectStore;
  project: Project;
  locale: string;
  selectedIds: string[];
  errorIds: Set<string>;
  onSelect(ids: string[]): void;
  onEditText(id: string): void;
  onMeasures(measures: TextMeasure[]): void;
  onDropFiles(files: File[], elementId: string | null, point: { x: number; y: number }): void;
  onZoom(z: number): void;
  /**
   * Background mode: the canvas moves and resizes only the background image, the
   * elements are dimmed and do not respond.
   */
  bgEdit: boolean;
  onBgEdit(on: boolean): void;
}

const rad = (deg: number) => (deg * Math.PI) / 180;

export const Stage = forwardRef<StageHandle, Props>(function Stage(props, ref) {
  const { store, project, locale, selectedIds, errorIds, onSelect, onEditText, onMeasures, onDropFiles, onZoom, bgEdit, onBgEdit } = props;
  const selectedId = selectedIds.length === 1 ? selectedIds[0] : null;
  const [marquee, setMarquee] = useState<Box | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const compWrap = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ z: 0.1, x: 40, y: 80 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [overrides, setOverrides] = useState<Record<string, Partial<Element>>>({});
  const [bgOverride, setBgOverride] = useState<Partial<BackgroundImage> | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [dragLabel, setDragLabel] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const drag = useRef<Drag | null>(null);
  const spaceDown = useRef(false);
  const lastPointer = useRef<{ x: number; y: number } | null>(null);
  /** Until the user moves the view, the canvas keeps fitting the window. */
  const userMoved = useRef(false);
  const projectRef = useRef(project);
  projectRef.current = project;

  const size = canvasSize(project);
  const fmt = formatOf(project);

  const fit = useCallback(() => {
    const el = container.current;
    if (!el) return;
    const s = canvasSize(projectRef.current);
    const z = Math.max(0.02, Math.min((el.clientWidth - 96) / s.width, (el.clientHeight - 150) / s.height, 1));
    userMoved.current = false;
    setView({ z, x: (el.clientWidth - s.width * z) / 2, y: (el.clientHeight - s.height * z) / 2 + 12 });
  }, []);

  const zoomAt = useCallback((factor: number, cx?: number, cy?: number) => {
    const el = container.current;
    if (!el) return;
    userMoved.current = true;
    setView((v) => {
      const px = cx ?? el.clientWidth / 2;
      const py = cy ?? el.clientHeight / 2;
      const z = Math.min(2, Math.max(0.03, v.z * factor));
      const k = z / v.z;
      return { z, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  }, []);

  useImperativeHandle(ref, () => ({
    fit,
    zoomBy: (f) => zoomAt(f),
    center() {
      const el = container.current;
      const v = viewRef.current;
      if (!el) return { x: 0, y: 0 };
      return { x: (el.clientWidth / 2 - v.x) / v.z, y: (el.clientHeight / 2 - v.y) / v.z };
    },
    pointer() {
      const el = container.current;
      const pt = lastPointer.current;
      if (!el || !pt) return null;
      const rect = el.getBoundingClientRect();
      const v = viewRef.current;
      return { x: (pt.x - rect.left - v.x) / v.z, y: (pt.y - rect.top - v.y) / v.z };
    },
    focusFrame(index) {
      const el = container.current;
      if (!el) return;
      const p = projectRef.current;
      const f = formatOf(p);
      const z = Math.max(0.02, Math.min((el.clientWidth - 160) / (f.width * 1.6), (el.clientHeight - 150) / f.height, 1));
      userMoved.current = true;
      setView({ z, x: el.clientWidth / 2 - (frameX(p, index) + f.width / 2) * z, y: (el.clientHeight - f.height * z) / 2 + 12 });
    },
  }), [fit, zoomAt]);

  // Fits the window at opening and when the structure changes.
  useLayoutEffect(fit, [fit, project.id, project.frames.length, project.format, project.cropGap]);

  useEffect(() => onZoom(view.z), [view.z, onZoom]);

  // When background mode starts, the view widens just enough to show all the handles
  // of the image; when it ends, it goes back to where it was.
  const viewBeforeBg = useRef<View | null>(null);
  useEffect(() => {
    const el = container.current;
    const b = projectRef.current.backgroundImage;
    if (!bgEdit || !b || !el) {
      if (viewBeforeBg.current) setView(viewBeforeBg.current);
      viewBeforeBg.current = null;
      return;
    }
    const v = viewRef.current;
    const m = 20;
    const inView = b.x * v.z + v.x >= m && b.y * v.z + v.y >= m && (b.x + b.w) * v.z + v.x <= el.clientWidth - m && (b.y + b.h) * v.z + v.y <= el.clientHeight - m;
    if (inView) return;
    const s = canvasSize(projectRef.current);
    const x0 = Math.min(0, b.x), y0 = Math.min(0, b.y);
    const w = Math.max(s.width, b.x + b.w) - x0, h = Math.max(s.height, b.y + b.h) - y0;
    const z = Math.max(0.02, Math.min((el.clientWidth - 96) / w, (el.clientHeight - 190) / h, 1));
    viewBeforeBg.current = v;
    userMoved.current = true;
    setView({ z, x: (el.clientWidth - w * z) / 2 - x0 * z, y: (el.clientHeight - h * z) / 2 + 26 - y0 * z });
  }, [bgEdit]);

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (!userMoved.current) fit();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [fit]);

  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - rect.left, e.clientY - rect.top);
      else {
        userMoved.current = true;
        setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target as HTMLElement).closest('input, textarea, select')) {
        spaceDown.current = e.type === 'keydown';
        el.classList.toggle('panning', spaceDown.current);
        if (e.type === 'keydown') e.preventDefault();
      }
    };
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    return () => {
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
    };
  }, [zoomAt]);

  // Measures the texts of the current language for the live checks.
  useEffect(() => {
    const wrap = compWrap.current;
    if (!wrap) return;
    let cancelled = false;
    void waitForAssets(wrap).then(() => {
      if (cancelled) return;
      const comp = wrap.querySelector<HTMLElement>('[data-comp]');
      if (comp) onMeasures(measureTexts(comp, viewRef.current.z));
    });
    return () => {
      cancelled = true;
    };
  }, [project, locale, onMeasures]);

  const toCanvas = (clientX: number, clientY: number) => {
    const rect = container.current!.getBoundingClientRect();
    const v = viewRef.current;
    return { x: (clientX - rect.left - v.x) / v.z, y: (clientY - rect.top - v.y) / v.z };
  };

  /** Snaps a moving box to the images and to the other still elements. */
  const snapMove = (box: { w: number; h: number; rotated: boolean }, moving: Set<string>, x: number, y: number, enabled: boolean): { x: number; y: number; guides: Guide[] } => {
    if (!enabled) return { x, y, guides: [] };
    const p = projectRef.current;
    const f = formatOf(p);
    const threshold = 7 / viewRef.current.z;
    const xs: number[] = [];
    const ys: number[] = [0, f.height / 2, f.height];
    p.frames.forEach((_, i) => {
      const fx = frameX(p, i);
      xs.push(fx, fx + f.width / 2, fx + f.width);
    });
    for (const o of p.elements) {
      if (moving.has(o.id) || o.hidden || o.rotation) continue;
      xs.push(o.x, o.x + o.w / 2, o.x + o.w);
      ys.push(o.y, o.y + o.h / 2, o.y + o.h);
    }
    const mx = box.rotated ? [box.w / 2] : [0, box.w / 2, box.w];
    const my = box.rotated ? [box.h / 2] : [0, box.h / 2, box.h];
    const out: Guide[] = [];
    let best = threshold;
    let sx = x;
    for (const off of mx) for (const c of xs) {
      const d = Math.abs(x + off - c);
      if (d < best) { best = d; sx = c - off; out[0] = { axis: 'x', pos: c }; }
    }
    best = threshold;
    let sy = y;
    for (const off of my) for (const c of ys) {
      const d = Math.abs(y + off - c);
      if (d < best) { best = d; sy = c - off; out[1] = { axis: 'y', pos: c }; }
    }
    return { x: sx, y: sy, guides: out.filter(Boolean) };
  };

  /** Snaps the moving background to the edges and centers of the images. */
  const snapBackground = (b: BackgroundImage, x: number, y: number, enabled: boolean): { x: number; y: number; guides: Guide[] } => {
    if (!enabled) return { x, y, guides: [] };
    const p = projectRef.current;
    const f = formatOf(p);
    const threshold = 7 / viewRef.current.z;
    const xs: number[] = [];
    // A repeated background refers to the first image.
    (b.repeat ? [0] : p.frames.map((_, i) => frameX(p, i))).forEach((fx) => xs.push(fx, fx + f.width / 2, fx + f.width));
    if (!b.repeat) xs.push(canvasSize(p).width / 2);
    const ys = [0, f.height / 2, f.height];
    const out: Guide[] = [];
    let best = threshold;
    let sx = x;
    for (const off of [0, b.w / 2, b.w]) for (const c of xs) {
      const d = Math.abs(x + off - c);
      if (d < best) { best = d; sx = c - off; out[0] = { axis: 'x', pos: c }; }
    }
    best = threshold;
    let sy = y;
    for (const off of [0, b.h / 2, b.h]) for (const c of ys) {
      const d = Math.abs(y + off - c);
      if (d < best) { best = d; sy = c - off; out[1] = { axis: 'y', pos: c }; }
    }
    return { x: sx, y: sy, guides: out.filter(Boolean) };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button === 2) return;
    const target = e.target as HTMLElement;
    const el = container.current!;
    const p = projectRef.current;
    (document.activeElement as HTMLElement | null)?.blur?.();

    if (e.button === 1 || spaceDown.current) {
      drag.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, view: viewRef.current };
      el.setPointerCapture(e.pointerId);
      return;
    }
    if (bgEdit && p.backgroundImage) {
      // Here every drag belongs to the background, wherever it starts: the elements are not activated.
      const grip = target.closest<HTMLElement>('[data-bg-handle]')?.dataset.bgHandle as Handle | undefined;
      drag.current = grip
        ? { kind: 'bg-resize', id: '', handle: grip, sx: e.clientX, sy: e.clientY, start: p.backgroundImage }
        : { kind: 'bg-move', id: '', sx: e.clientX, sy: e.clientY, start: p.backgroundImage, moved: false };
      el.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    const handle = target.closest<HTMLElement>('[data-handle]')?.dataset.handle;
    const selected = p.elements.find((x) => x.id === selectedId);
    if (handle && selected) {
      drag.current = handle === 'tilt' && selected.type === 'device'
        ? { kind: 'tilt', id: selected.id, sx: e.clientX, sy: e.clientY, tiltX: selected.tiltX ?? 0, tiltY: selected.tiltY ?? 0 }
        : handle === 'rotate'
        ? { kind: 'rotate', id: selected.id, start: selected }
        : { kind: 'resize', id: selected.id, handle: handle as Handle, sx: e.clientX, sy: e.clientY, start: selected };
      el.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    const id = target.closest<HTMLElement>('[data-el]')?.dataset.el;
    const hit = id ? p.elements.find((x) => x.id === id) : undefined;
    if (hit) {
      // A click takes the whole group; with ⌘ only the element under the pointer.
      const group = e.metaKey || e.ctrlKey ? [hit.id] : expandGroups(p, [hit.id]);
      e.preventDefault();
      if (e.shiftKey) {
        const all = group.every((g) => selectedIds.includes(g));
        onSelect(all ? selectedIds.filter((s) => !group.includes(s)) : expandGroups(p, [...selectedIds, ...group]).filter((s) => selectedIds.includes(s) || group.includes(s)));
        return;
      }
      // Inside a multiple selection the click keeps it, so it can be dragged.
      const keep = selectedIds.length > 1 && selectedIds.includes(hit.id);
      const ids = keep ? selectedIds : group;
      if (!keep) onSelect(group);
      const starts = p.elements.filter((x) => ids.includes(x.id) && !x.locked && !x.hidden);
      if (!hit.locked && starts.length > 0) {
        const box = starts.length === 1 ? { x: hit.x, y: hit.y, w: hit.w, h: hit.h, rotated: !!hit.rotation } : { ...unionBounds(starts), rotated: false };
        drag.current = { kind: 'move', id: hit.id, sx: e.clientX, sy: e.clientY, starts, box, moved: false, click: keep ? group : null };
        el.setPointerCapture(e.pointerId);
      }
      return;
    }
    if (e.shiftKey) {
      // Shift + drag on an empty area: selection box, added to the current selection.
      const pt = toCanvas(e.clientX, e.clientY);
      drag.current = { kind: 'marquee', id: '', ox: pt.x, oy: pt.y, keep: selectedIds, moved: false };
      el.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    onSelect([]);
    drag.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, view: viewRef.current };
    el.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    lastPointer.current = { x: e.clientX, y: e.clientY };
    const d = drag.current;
    if (!d) return;
    const z = viewRef.current.z;
    if (d.kind === 'pan') {
      userMoved.current = true;
      setView({ ...d.view, x: d.view.x + e.clientX - d.sx, y: d.view.y + e.clientY - d.sy });
      return;
    }
    if (d.kind === 'bg-move') {
      let dx = (e.clientX - d.sx) / z;
      let dy = (e.clientY - d.sy) / z;
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 3) return;
      d.moved = true;
      if (e.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      const s = snapBackground(d.start, d.start.x + dx, d.start.y + dy, !e.altKey);
      setGuides(s.guides);
      setBgOverride({ x: Math.round(s.x), y: Math.round(s.y) });
      setDragLabel(`${Math.round(s.x)}, ${Math.round(s.y)}`);
      return;
    }
    if (d.kind === 'bg-resize') {
      const st = d.start;
      const [hx, hy] = HANDLES[d.handle];
      let w = Math.max(24, st.w + (hx * (e.clientX - d.sx)) / z);
      let h = Math.max(24, st.h + (hy * (e.clientY - d.sy)) / z);
      // Proportions kept; with Shift the image can be distorted.
      if (!e.shiftKey) {
        const scale = hx !== 0 && hy !== 0 ? Math.max(w / st.w, h / st.h) : hx !== 0 ? w / st.w : h / st.h;
        w = st.w * scale;
        h = st.h * scale;
      }
      // The side opposite the handle stays still; from the sides it grows around the center of the other axis.
      const x = hx < 0 ? st.x + st.w - w : hx > 0 ? st.x : st.x + (st.w - w) / 2;
      const y = hy < 0 ? st.y + st.h - h : hy > 0 ? st.y : st.y + (st.h - h) / 2;
      setBgOverride({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
      setDragLabel(`${Math.round(w)} × ${Math.round(h)} · ${Math.round((w / st.width) * 100)}%`);
      return;
    }
    if (d.kind === 'move') {
      let dx = (e.clientX - d.sx) / z;
      let dy = (e.clientY - d.sy) / z;
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 3) return;
      d.moved = true;
      if (e.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      const s = snapMove(d.box, new Set(d.starts.map((x) => x.id)), d.box.x + dx, d.box.y + dy, !e.altKey);
      const mx = Math.round(s.x - d.box.x), my = Math.round(s.y - d.box.y);
      setGuides(s.guides);
      setOverrides(Object.fromEntries(d.starts.map((x) => [x.id, { x: x.x + mx, y: x.y + my }])));
      setDragLabel(`${Math.round(d.box.x + mx)}, ${Math.round(d.box.y + my)}`);
      return;
    }
    if (d.kind === 'marquee') {
      const pt = toCanvas(e.clientX, e.clientY);
      if (!d.moved && Math.hypot(pt.x - d.ox, pt.y - d.oy) * z < 3) return;
      d.moved = true;
      setMarquee({ x: Math.min(d.ox, pt.x), y: Math.min(d.oy, pt.y), w: Math.abs(pt.x - d.ox), h: Math.abs(pt.y - d.oy) });
      return;
    }
    if (d.kind === 'resize') {
      const st = d.start;
      const [hx, hy] = HANDLES[d.handle];
      const a = rad(st.rotation);
      const wx = (e.clientX - d.sx) / z;
      const wy = (e.clientY - d.sy) / z;
      const lx = wx * Math.cos(a) + wy * Math.sin(a);
      const ly = -wx * Math.sin(a) + wy * Math.cos(a);
      let w = Math.max(24, st.w + hx * lx);
      let h = Math.max(24, st.h + hy * ly);
      const corner = hx !== 0 && hy !== 0;
      // The cutout has the proportions of the piece of capture: the piece decides the height.
      const lockAspect = st.type === 'device' || st.type === 'cutout' || (st.type === 'graphic' && !e.shiftKey) || (st.type === 'image' && !e.shiftKey) || (st.type === 'text' && corner) || ((st.type === 'shape' || st.type === 'lens') && e.shiftKey && corner);
      const patch: Record<string, number> = {};
      if (lockAspect) {
        const scale = corner ? Math.max(w / st.w, h / st.h) : hx !== 0 ? w / st.w : h / st.h;
        w = st.w * scale;
        h = st.h * scale;
        if (st.type === 'text') patch.fontSize = Math.max(8, Math.round(st.fontSize * scale));
      }
      const ldx = (hx * (w - st.w)) / 2;
      const ldy = (hy * (h - st.h)) / 2;
      const cx = st.x + st.w / 2 + ldx * Math.cos(a) - ldy * Math.sin(a);
      const cy = st.y + st.h / 2 + ldx * Math.sin(a) + ldy * Math.cos(a);
      Object.assign(patch, { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w: Math.round(w), h: Math.round(h) });
      setOverrides({ [d.id]: patch as Partial<Element> });
      setDragLabel(`${Math.round(w)} × ${Math.round(h)}`);
      return;
    }
    if (d.kind === 'tilt') {
      // The screen follows the pointer: right looks right, down looks down.
      const snap = (v: number) => {
        const c = Math.min(MAX_TILT, Math.max(-MAX_TILT, v));
        if (e.shiftKey) return Math.round(c / 5) * 5;
        return Math.abs(c) < 2 ? 0 : Math.round(c);
      };
      const tiltY = snap(d.tiltY + (e.clientX - d.sx) * 0.4);
      const tiltX = snap(d.tiltX - (e.clientY - d.sy) * 0.4);
      setOverrides({ [d.id]: { tiltX, tiltY } as Partial<Element> });
      setDragLabel(`↔ ${tiltY}°  ↕ ${tiltX}°`);
      return;
    }
    if (d.kind === 'rotate') {
      const st = d.start;
      const pt = toCanvas(e.clientX, e.clientY);
      let angle = (Math.atan2(pt.y - (st.y + st.h / 2), pt.x - (st.x + st.w / 2)) * 180) / Math.PI + 90;
      angle = ((angle % 360) + 360) % 360;
      if (e.shiftKey) angle = Math.round(angle / 15) * 15;
      else {
        for (const s of [0, 90, 180, 270, 360]) if (Math.abs(angle - s) < 2.5) angle = s % 360;
        angle = Math.round(angle * 2) / 2;
      }
      setOverrides({ [d.id]: { rotation: angle % 360 } });
      setDragLabel(`${angle % 360}°`);
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    container.current?.releasePointerCapture?.(e.pointerId);
    setGuides([]);
    setDragLabel(null);
    if (!d || d.kind === 'pan') return;
    if (d.kind === 'bg-move' || d.kind === 'bg-resize') {
      const patch = bgOverride;
      setBgOverride(null);
      if (patch && (['x', 'y', 'w', 'h'] as const).some((k) => patch[k] !== undefined && patch[k] !== d.start[k])) {
        store.commit([{ op: 'project.update', patch: { backgroundImage: patch } }]);
      }
      return;
    }
    if (d.kind === 'marquee') {
      const box = marquee;
      setMarquee(null);
      if (!d.moved || !box) return;
      const p = projectRef.current;
      const hit = p.elements.filter((x) => !x.hidden && !x.locked && intersects(boundsOf(x), box)).map((x) => x.id);
      onSelect(expandGroups(p, [...d.keep, ...hit]));
      return;
    }
    if (d.kind === 'move') {
      setOverrides({});
      if (!d.moved) {
        if (d.click) onSelect(d.click);
        return;
      }
      const ops = d.starts.flatMap((x) => {
        const patch = overrides[x.id];
        return patch && (patch.x !== x.x || patch.y !== x.y) ? [{ op: 'element.update' as const, id: x.id, patch: patch as Record<string, unknown> }] : [];
      });
      if (ops.length) store.commit(ops);
      return;
    }
    const patch = overrides[d.id];
    setOverrides({});
    if (patch && Object.keys(patch).length > 0) store.commit([{ op: 'element.update', id: d.id, patch: patch as Record<string, unknown> }]);
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    if (bgEdit) return;
    // The canvas captures the pointer at the first click, so the event target is the
    // canvas itself: the element must be looked up under the point.
    const at = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    if (!at || !container.current?.contains(at) || at.closest('.bg-bar')) return;
    const node = at.closest<HTMLElement>('[data-el]');
    if (node?.dataset.type === 'text') onEditText(node.dataset.el!);
    // Double click on the free background of the composition: switch to the background.
    else if (!node && project.backgroundImage && (compWrap.current?.contains(at) || at.closest('.gap-band'))) onBgEdit(true);
  };

  const elementAt = (e: React.DragEvent): string | null => {
    if (bgEdit) return null;
    const node = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-el]');
    return node?.dataset.type === 'device' || node?.dataset.type === 'lens' || node?.dataset.type === 'cutout' ? node.dataset.el! : null;
  };

  const selected = project.elements.find((x) => x.id === selectedId && !x.hidden);
  const sel = selected ? ({ ...selected, ...overrides[selected.id] } as Element) : null;
  const z = view.z;
  const bgBox = bgEdit && project.backgroundImage ? { ...project.backgroundImage, ...bgOverride } : null;
  // Multiple selection: one outline per element and one around all of them.
  const many = selectedIds.length > 1
    ? project.elements.filter((x) => selectedIds.includes(x.id) && !x.hidden).map((x) => ({ ...x, ...overrides[x.id] } as Element))
    : [];
  const manyBox = many.length > 1 ? unionBounds(many) : null;
  // Outline of the front face of a tilted device.
  const tiltQuad = sel && sel.type === 'device' && (sel.tiltX || sel.tiltY)
    ? projectedQuad(camera(sel.w, sel.h, sel.rotation, sel.tiltX, sel.tiltY), sel.w, sel.h).map(([x, y]) => `${(sel.x + x) * z},${(sel.y + y) * z}`).join(' ')
    : null;

  return (
    <div
      ref={container}
      className={bgBox ? 'stage bg-mode' : 'stage'}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => { lastPointer.current = null; }}
      onDoubleClick={onDoubleClick}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setDropTarget(elementAt(e) ?? '*');
      }}
      onDragLeave={() => setDropTarget(null)}
      onDrop={(e) => {
        e.preventDefault();
        setDropTarget(null);
        const files = Array.from(e.dataTransfer.files);
        if (files.length) onDropFiles(files, elementAt(e), toCanvas(e.clientX, e.clientY));
      }}
    >
      <div className="stage-world" style={{ transform: `translate(${view.x}px, ${view.y}px)` }}>
        <div className="stage-labels">
          {project.frames.map((f, i) => (
            <div key={f.id} className="frame-label" style={{ left: frameX(project, i) * z, width: fmt.width * z }}>
              <span className="num">{String(i + 1).padStart(2, '0')}</span>
              <span className="name">{f.name}</span>
            </div>
          ))}
        </div>
        {/* The whole image, faint: it shows how much is left outside the composition. */}
        {bgBox && <img className="bg-ghost" src={fileUrl(project, bgBox.file)} alt="" draggable={false} style={{ left: bgBox.x * z, top: bgBox.y * z, width: bgBox.w * z, height: bgBox.h * z }} />}
        <div ref={compWrap} className="stage-comp" style={{ width: size.width * z, height: size.height * z }}>
          <div style={{ transform: `scale(${z})`, transformOrigin: '0 0', width: size.width, height: size.height }}>
            <Composition project={project} locale={locale} overrides={overrides} backgroundOverride={bgOverride} dimElements={!!bgBox} />
          </div>
        </div>
        <div className="stage-overlay" style={{ width: size.width * z, height: size.height * z }}>
          {project.frames.map((f, i) => (
            <div key={f.id} className="frame-outline" style={{ left: frameX(project, i) * z, width: fmt.width * z }} />
          ))}
          {project.cropGap > 0 && project.frames.slice(1).map((f, i) => (
            <div key={f.id} className="gap-band" title={t('Compensated gap: not included in the PNGs')} style={{ left: (frameX(project, i) + fmt.width) * z, width: project.cropGap * z }} />
          ))}
          {project.elements.map((el) => {
            if (el.hidden || !errorIds.has(el.id) || selectedIds.includes(el.id)) return null;
            return <div key={el.id} className="issue-box" style={{ left: el.x * z, top: el.y * z, width: el.w * z, height: el.h * z, transform: `rotate(${el.rotation}deg)` }} />;
          })}
          {dropTarget && dropTarget !== '*' && (() => {
            const el = project.elements.find((x) => x.id === dropTarget);
            return el ? <div className="drop-box" style={{ left: el.x * z, top: el.y * z, width: el.w * z, height: el.h * z, transform: `rotate(${el.rotation}deg)` }}><span>{t('Drop to replace the capture')}</span></div> : null;
          })()}
          {guides.map((g, i) => (
            <div key={i} className={`guide guide-${g.axis}`} style={g.axis === 'x' ? { left: g.pos * z } : { top: g.pos * z }} />
          ))}
          {many.map((el) => (
            <div key={el.id} className={`selection member${el.locked ? ' locked' : ''}${errorIds.has(el.id) ? ' has-error' : ''}`} style={{ left: el.x * z, top: el.y * z, width: el.w * z, height: el.h * z, transform: `rotate(${el.rotation}deg)` }} />
          ))}
          {manyBox && (
            <div className="selection union" style={{ left: manyBox.x * z, top: manyBox.y * z, width: manyBox.w * z, height: manyBox.h * z }}>
              {dragLabel && <div className="drag-label" style={{ transform: 'translateX(-50%)' }}>{dragLabel}</div>}
            </div>
          )}
          {marquee && <div className="marquee" style={{ left: marquee.x * z, top: marquee.y * z, width: marquee.w * z, height: marquee.h * z }} />}
          {tiltQuad && <svg className="tilt-outline" width={1} height={1}><polygon points={tiltQuad} /></svg>}
          {bgBox && (
            <div className="selection bg" style={{ left: bgBox.x * z, top: bgBox.y * z, width: bgBox.w * z, height: bgBox.h * z }}>
              {(Object.keys(HANDLES) as Handle[]).map((h) => (
                <div key={h} className={`handle h-${h}`} data-bg-handle={h} />
              ))}
              {dragLabel && <div className="drag-label" style={{ transform: 'translateX(-50%)' }}>{dragLabel}</div>}
            </div>
          )}
          {sel && (
            <div
              className={`selection${sel.locked ? ' locked' : ''}${errorIds.has(sel.id) ? ' has-error' : ''}`}
              style={{ left: sel.x * z, top: sel.y * z, width: sel.w * z, height: sel.h * z, transform: `rotate(${sel.rotation}deg)` }}
            >
              {!sel.locked && (
                <>
                  <div className="rotate-stem" />
                  <div className="handle rotate" data-handle="rotate" title={t('Rotate (Shift: 15° steps)')} />
                  {(Object.keys(HANDLES) as Handle[]).map((h) => (
                    <div key={h} className={`handle h-${h}`} data-handle={h} />
                  ))}
                  {sel.type === 'device' && <div className="handle tilt" data-handle="tilt" title={t('Tilt in 3D (Shift: 5° steps)')} />}
                </>
              )}
              {dragLabel && <div className="drag-label" style={{ transform: `translateX(-50%) rotate(${-sel.rotation}deg)` }}>{dragLabel}</div>}
            </div>
          )}
        </div>
      </div>
      {dropTarget === '*' && <div className="drop-hint">{bgEdit ? t('Drop to replace the background image') : t('Drop on a phone or lens to replace the capture, anywhere else to add an image')}</div>}
      {bgBox && (
        <div className="bg-bar" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
          <span className="bg-bar-title"><Icon name="image" /> {t('Background')}</span>
          <span className="bg-bar-hint">{t('Drag to move, use the handles to resize. Other layers stay put.')}</span>
          <button type="button" className="mini-btn bg-bar-done" title={t('Exit background mode (Esc)')} onClick={() => onBgEdit(false)}>{t('Done')}</button>
        </div>
      )}
    </div>
  );
});
