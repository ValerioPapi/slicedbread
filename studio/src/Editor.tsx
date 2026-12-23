// Editor shell: top bar, columns, shortcuts, checks and export.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Issue, TextMeasure, measureChecks, staticChecks } from '../shared/checks.ts';
import { Element, Project, ShapeKind, WATCH_MODELS, WatchModel, canvasSize, deviceAspect, formatOf, frameX, localeInfo, newId, usesCapture } from '../shared/model.ts';
import { SHAPES, shapeInfo } from '../shared/shapes.ts';
import { resolveForLocale } from '../shared/resolve.ts';
import { applyAccepted, canAccept } from '../shared/quality.ts';
import type { Op } from '../shared/ops.ts';
import { newBackgroundImage } from '../shared/background.ts';
import { ClipItem, copyOps, expandGroups, frameIndexOf, snapshotItems, unionBounds } from '../shared/layout.ts';
import { CheckReport, ExportResult, api } from './api.ts';
import { GRAPHICS, graphicAspect } from '../shared/graphics.ts';
import { EditorContext, GraphicGlyph, Inspector, ShapeGlyph } from './Inspector.tsx';
import { CapturesModal } from './Captures.tsx';
import { PreviewModal } from './PreviewModal.tsx';
import { Sidebar } from './Sidebar.tsx';
import { Stage, StageHandle } from './Stage.tsx';
import { ProjectStore, toast, useProject } from './store.ts';
import { Icon, IconButton, Popover, pickFile } from './ui.tsx';
import { t } from '../shared/i18n.ts';
import { issueText } from '../shared/messages.ts';
import { useLang } from './i18n.ts';
import { LangPicker } from './LangPicker.tsx';

/** Editor clipboard: it is kept when moving from one project to another. */
let clipboard: { projectId: string; items: ClipItem[]; frameX: number; pastes: number } | null = null;

function imageSize(file: File): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 600, h: img.naturalHeight || 600 });
    img.onerror = () => resolve({ w: 600, h: 600 });
    img.src = URL.createObjectURL(file);
  });
}

/**
 * Export result in the interface language. The service writes the message in English:
 * here it is rebuilt with the same data and the same phrases.
 */
function exportMessage(r: ExportResult): string {
  if (!r.exported) {
    if (!r.errors) return t('Export canceled: the images produced don’t have the expected size.');
    return r.errors === 1 ? t('Final export blocked: {n} issue to fix.', { n: r.errors }) : t('Final export blocked: {n} issues to fix.', { n: r.errors });
  }
  const n = r.files.length;
  const langs = new Set(r.files.map((f) => f.locale)).size;
  if (!r.draft) return langs === 1 ? t('Final export complete: {n} PNGs in {langs} language.', { n, langs }) : t('Final export complete: {n} PNGs in {langs} languages.', { n, langs });
  const done = langs === 1 ? t('Draft exported ({n} PNGs in {langs} language).', { n, langs }) : t('Draft exported ({n} PNGs in {langs} languages).', { n, langs });
  const rest = !r.errors
    ? t('No blocking issues.')
    : r.errors === 1 ? t('1 issue still blocks the final export.') : t('{n} issues still block the final export.', { n: r.errors });
  return `${done} ${rest}`;
}

function IssueList({ issues, onPick, onAccept }: { issues: Issue[]; onPick(i: Issue): void; onAccept?(i: Issue): void }) {
  if (issues.length === 0) return <p className="all-good"><Icon name="check" /> {t('No issues: ready for final export.')}</p>;
  const sorted = [...issues].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1));
  return (
    <ul className="issue-list">
      {sorted.map((i, n) => (
        <li key={n} className={i.severity} onClick={() => onPick(i)}>
          <span className="sev">{i.severity === 'error' ? t('Blocks') : t('Warning')}</span>
          <span className="msg">{issueText(i)}</span>
          {onAccept && canAccept(i) && i.key && (
            <button type="button" className="mini-btn ghost accept" title={t('I checked: it’s fine. The warning won’t come back for this element in this language.')} onClick={(e) => { e.stopPropagation(); onAccept(i); }}>{t('It’s fine')}</button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function Editor({ store, onHome }: { store: ProjectStore; onHome(): void }) {
  const { project, canUndo, canRedo, saving, online } = useProject(store);
  useLang();
  const [locale, setLocaleState] = useState(project.sourceLocale);
  const [picked, setSelectedIds] = useState<string[]>([]);
  // An element can disappear (undo, change by the agent): it does not stay selected.
  const selectedIds = useMemo(() => picked.filter((id) => project.elements.some((e) => e.id === id)), [picked, project.elements]);
  const selectedId = selectedIds.length === 1 ? selectedIds[0] : null;
  const setSelectedId = useCallback((id: string | null) => setSelectedIds(id ? [id] : []), []);
  // Background mode: only valid with no selected elements and with a background image.
  const [bgWanted, setBgWanted] = useState(false);
  const bgEdit = bgWanted && selectedIds.length === 0 && !!project.backgroundImage;
  useEffect(() => {
    if (bgWanted && !bgEdit) setBgWanted(false);
  }, [bgWanted, bgEdit]);
  const editBackground = useCallback((on: boolean) => {
    if (on) setSelectedIds([]);
    setBgWanted(on);
  }, []);
  const [canPaste, setCanPaste] = useState(clipboard !== null);
  const [measures, setMeasures] = useState<{ locale: string; list: TextMeasure[] }>({ locale: '', list: [] });
  const [zoom, setZoom] = useState(0.1);
  const [preview, setPreview] = useState(false);
  const [captures, setCaptures] = useState(false);
  const openCaptures = useCallback(() => setCaptures(true), []);
  const [fullReport, setFullReport] = useState<CheckReport | null>(null);
  const [checking, setChecking] = useState(false);
  const [exporting, setExporting] = useState<null | 'final' | 'draft'>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [name, setName] = useState(project.name);
  const stage = useRef<StageHandle>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => setName(project.name), [project.name]);
  useEffect(() => {
    document.title = `${project.name} · Sliced Bread Studio`;
  }, [project.name]);

  // The current language can disappear (removed by another client).
  const activeLocale = project.locales.includes(locale) ? locale : project.sourceLocale;
  const setLocale = useCallback((l: string) => setLocaleState(l), []);
  // The layout as it appears in the language shown: that language's tweaks and cutouts that follow the anchors.
  const view = useMemo(() => resolveForLocale(project, activeLocale), [project, activeLocale]);
  const [localWanted, setLocalWanted] = useState(false);
  const localLayout = localWanted && activeLocale !== project.sourceLocale;
  useLayoutEffect(() => store.setLayoutContext(activeLocale, localLayout), [store, activeLocale, localLayout]);
  const layoutCount = Object.keys(project.localeLayout?.[activeLocale] ?? {}).length;
  const fmt = formatOf(project);

  const onMeasures = useCallback((list: TextMeasure[]) => setMeasures({ locale: activeLocale, list }), [activeLocale]);

  const issues = useMemo(() => {
    const out = staticChecks(project);
    if (fullReport && fullReport.revision === project.revision) {
      // Contrast is measured only by the service, on the pixels: it applies to the language shown too.
      out.push(...fullReport.issues.filter((i) => (i.code.startsWith('text-') || i.code === 'headline-size') && !['text-empty', 'text-untranslated'].includes(i.code) && (i.locale !== activeLocale || i.code === 'text-contrast')));
    }
    if (measures.locale === activeLocale) out.push(...measureChecks(project, activeLocale, measures.list));
    return applyAccepted(project, out);
  }, [project, measures, activeLocale, fullReport]);
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.length - errorCount;
  const errorIds = useMemo(
    () => new Set(issues.filter((i) => i.severity === 'error' && i.locale === activeLocale && i.elementId).map((i) => i.elementId!)),
    [issues, activeLocale],
  );
  const allLocalesMeasured = project.locales.length === 1 || (fullReport?.revision === project.revision);

  const pickIssue = (i: Issue) => {
    if (i.locale) setLocale(i.locale);
    if (i.elementId) setSelectedId(i.elementId);
    else if (i.code.startsWith('background')) editBackground(true);
    setExportResult(null);
  };

  const uploadCapture = useCallback(async (scene: string, file: File, loc?: string) => {
    try {
      store.adopt((await api.setCapture(store.id, loc ?? activeLocale, scene, file)).project);
      toast(t('Capture {code}/{scene} updated', { code: loc ?? activeLocale, scene }), 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }, [store, activeLocale]);

  const simulatorCapture = useCallback(async (scene: string, loc: string = activeLocale) => {
    try {
      const r = await api.captureSimulator(store.id, loc, scene);
      store.adopt(r.project);
      toast(t('Capture {code}/{scene} taken from {device}. Make sure the simulator was in the right language.', { code: loc, scene, device: r.device.name }), 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }, [store, activeLocale]);

  const removeCapture = useCallback(async (scene: string, loc: string = activeLocale) => {
    try {
      store.adopt((await api.removeCapture(store.id, loc, scene)).project);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }, [store, activeLocale]);

  const duplicate = useCallback((ids: string[]) => {
    const p = store.getSnapshot().project;
    const { ops, ids: made } = copyOps(p, snapshotItems(p, ids), 40, 40);
    if (ops.length && store.commit(ops)) setSelectedIds(made);
  }, [store]);

  const remove = useCallback((ids: string[]) => {
    if (ids.length && store.commit(ids.map((id) => ({ op: 'element.remove' as const, id })))) setSelectedIds([]);
  }, [store]);

  /** Copies the elements to the same position in the image on the right. */
  const repeatRight = useCallback((ids: string[]) => {
    const p = store.getSnapshot().project;
    const items = snapshotItems(p, ids);
    if (!items.length) return;
    if (frameIndexOf(p, unionBounds(items.map((i) => i.element))) >= p.frames.length - 1) {
      toast(t('Already in the last image: add one to repeat on the right'), 'error');
      return;
    }
    const { ops, ids: made } = copyOps(p, items, formatOf(p).width + p.cropGap, 0, false);
    if (store.commit(ops)) {
      setSelectedIds(made);
      toast(items.length === 1 ? t('Repeated in the image on the right') : t('{n} elements repeated in the image on the right', { n: items.length }), 'success');
    }
  }, [store]);

  const copy = useCallback((ids: string[]) => {
    const p = store.getSnapshot().project;
    const items = snapshotItems(p, ids);
    if (!items.length) return;
    clipboard = { projectId: p.id, items, frameX: frameX(p, frameIndexOf(p, unionBounds(items.map((i) => i.element)))), pastes: 0 };
    setCanPaste(true);
    toast(items.length === 1 ? t('Copied') : t('{n} elements copied', { n: items.length }), 'success');
  }, [store]);

  const group = useCallback((ids: string[]) => {
    if (ids.length < 2) return;
    const id = newId('g');
    store.commit(ids.map((e) => ({ op: 'element.update' as const, id: e, patch: { group: id } })));
  }, [store]);

  const ungroup = useCallback((ids: string[]) => {
    const p = store.getSnapshot().project;
    const all = expandGroups(p, ids).filter((id) => p.elements.find((e) => e.id === id)?.group);
    store.commit(all.map((e) => ({ op: 'element.update' as const, id: e, patch: { group: null } })));
  }, [store]);

  const frameAtCenter = (p: Project): number => {
    const c = stage.current?.center() ?? { x: 0, y: 0 };
    const step = formatOf(p).width + p.cropGap;
    return Math.min(p.frames.length - 1, Math.max(0, Math.floor(c.x / step)));
  };

  /**
   * Pastes at the same relative position, in the image under the pointer (shortcut)
   * or in the one at the center of the view (button).
   */
  const paste = () => {
    if (!clipboard) return;
    const p = store.getSnapshot().project;
    let items = clipboard.items;
    if (clipboard.projectId !== p.id) {
      // The image files are in the other project's folder.
      const kept = items.filter((i) => i.element.type !== 'image');
      if (kept.length < items.length) toast(t('Uploaded images don’t carry over between projects: add them again'), 'error');
      items = kept;
    }
    if (!items.length) return;
    const at = stage.current?.pointer();
    const target = at ? frameIndexOf(p, { x: at.x, y: 0, w: 0, h: 0 }) : frameAtCenter(p);
    const dx = frameX(p, target) - clipboard.frameX;
    // In the same image the copies are offset so they do not cover the original.
    const shift = dx === 0 && clipboard.projectId === p.id ? 40 * (clipboard.pastes + 1) : 0;
    const { ops, ids: made } = copyOps(p, items, dx + shift, shift, false);
    if (store.commit(ops)) {
      clipboard.pastes += 1;
      setSelectedIds(made);
    }
  };

  const addElement = async (type: Element['type'] | 'watch', file?: File, at?: { x: number; y: number }, graphic?: string, watchModel: WatchModel = 'ultra', shape: ShapeKind = 'rect') => {
    const p = store.getSnapshot().project;
    const f = formatOf(p);
    const fx = frameX(p, frameAtCenter(p));
    const base = { rotation: 0, opacity: 1 };
    let element: Element;
    let texts: Record<string, string> | undefined;
    const before: Op[] = [];
    if (type === 'graphic') {
      const id = graphic ?? GRAPHICS[0].id;
      const w = Math.round(f.width * (id === 'laurel-wreath' ? 0.5 : id === 'stars' ? 0.36 : 0.16));
      const graphicName = GRAPHICS.find((g) => g.id === id)?.name;
      element = { ...base, id: newId('graphic'), name: graphicName ? t(graphicName) : t('Graphic'), type: 'graphic', graphic: id, color: '#ffffff', x: fx + Math.round((f.width - w) / 2), y: Math.round(f.height * 0.45), w, h: Math.round(w * graphicAspect(id)) };
    } else if (type === 'watch') {
      const scene = p.scenes.includes('watch') ? 'watch' : 'watch';
      if (!p.scenes.includes('watch')) before.push({ op: 'scene.add', scene });
      const w = Math.round(f.width * 0.7);
      element = {
        ...base, id: newId('watch'), name: WATCH_MODELS[watchModel].label.replace('Apple ', ''), type: 'device', device: 'watch', watchModel, scene, bezel: 'silver', shadow: true,
        x: fx + Math.round((f.width - w) / 2), y: Math.round(f.height * 0.3), w, h: Math.round(w * deviceAspect(p, 'silver', 'watch', watchModel, watchModel === 'ultra' ? 'alpine' : 'sport')),
      };
    } else if (type === 'text') {
      const w = Math.round(f.width * 0.84);
      element = {
        ...base, id: newId('text'), name: t('Title'), type: 'text', x: fx + Math.round((f.width - w) / 2), y: Math.round(f.height * 0.06), w, h: Math.round(f.height * 0.15),
        fontFamily: 'system-ui, -apple-system, "Helvetica Neue", sans-serif', fontSize: Math.round(f.width * 0.1), fontWeight: 800, color: '#ffffff',
        align: 'center', valign: 'middle', lineHeight: 1.08, letterSpacing: -1.5,
      };
      texts = { [p.sourceLocale]: t('New title') };
    } else if (type === 'device') {
      const w = Math.round(f.width * 0.74);
      element = {
        ...base, id: newId('phone'), name: t('Phone'), type: 'device', scene: p.scenes[0] ?? '', bezel: 'black', shadow: true,
        x: fx + Math.round((f.width - w) / 2), y: Math.round(f.height * 0.26), w, h: Math.round(w * deviceAspect(p, 'black')),
      };
    } else if (type === 'shape') {
      const info = shapeInfo(shape);
      const w = Math.round(f.width * 0.5);
      // The rectangle starts as a translucent card; the other shapes start solid.
      element = {
        ...base, id: newId('shape'), name: shape === 'rect' ? t('Shape') : t(info.name), type: 'shape', x: fx + Math.round((f.width - w) / 2), y: Math.round(f.height * 0.4), w, h: Math.round(w * info.aspect),
        fill: { type: 'solid', color: '#ffffff' }, radius: shape === 'rect' ? 80 : info.radius ? 24 : 0, opacity: shape === 'rect' ? 0.2 : 1, ...(shape === 'rect' ? {} : { shape }),
      };
    } else if (type === 'cutout') {
      // From the capture of the selected phone, if any; the piece starts from the first available anchor.
      const sel = p.elements.find((e) => e.id === selectedId);
      const scene = sel && 'scene' in sel && sel.scene ? sel.scene : p.scenes[0] ?? '';
      if (!scene) {
        toast(t('You need a capture first: add a phone or open “Captures”'), 'error');
        return;
      }
      const anchor = Object.keys(p.captures[p.sourceLocale]?.[scene]?.anchors ?? {})[0];
      const w = Math.round(f.width * 0.82);
      element = {
        ...base, id: newId('cutout'), name: anchor ? t('Piece {anchor}', { anchor }) : t('Piece'), type: 'cutout', scene, sx: 0.04, sy: 0.3, sw: 0.92, sh: 0.12, ...(anchor ? { anchor } : {}),
        radius: Math.round(f.width * 0.03), dropShadow: { color: '#00000059', blur: Math.round(w * 0.09), y: Math.round(w * 0.045) },
        x: fx + Math.round((f.width - w) / 2), y: Math.round(f.height * 0.45), w, h: Math.round(w * 0.3),
      };
    } else if (type === 'lens') {
      const w = Math.round(f.width * 0.44);
      element = {
        ...base, id: newId('lens'), name: t('Lens'), type: 'lens', scene: p.scenes[0] ?? '', focusX: 0.5, focusY: 0.3, zoom: 2.4, radius: 60, ellipse: true,
        strokeColor: '#ffffff', strokeWidth: Math.round(f.width * 0.008), shadow: true, x: fx + Math.round((f.width - w) / 2), y: Math.round(f.height * 0.36), w, h: w,
      };
    } else {
      const picked = file ?? (await pickFile('image/*'))[0];
      if (!picked) return;
      try {
        const [{ file: path }, dim] = await Promise.all([api.uploadAsset(p.id, picked), imageSize(picked)]);
        const w = Math.round(Math.min(f.width * 0.7, dim.w));
        const h = Math.round((w * dim.h) / dim.w);
        element = {
          ...base, id: newId('image'), name: picked.name.replace(/\.[^.]+$/, '').slice(0, 40) || t('Image'), type: 'image', file: path, fit: 'cover', radius: 0,
          x: Math.round(at ? at.x - w / 2 : fx + (f.width - w) / 2), y: Math.round(at ? at.y - h / 2 : f.height * 0.4), w, h,
        };
      } catch (e) {
        toast((e as Error).message, 'error');
        return;
      }
    }
    if (store.commit([...before, { op: 'element.add', element, texts }])) setSelectedId(element.id);
  };

  /** Chooses or replaces the background image, then opens its mode to adjust it. */
  const chooseBackground = useCallback(async (file?: File) => {
    const picked = file ?? (await pickFile('image/*'))[0];
    if (!picked) return;
    if (!picked.type.startsWith('image/')) {
      toast(t('The background must be an image'), 'error');
      return;
    }
    try {
      const [{ file: path }, dim] = await Promise.all([api.uploadAsset(store.id, picked), imageSize(picked)]);
      const p = store.getSnapshot().project;
      // A replacement keeps the choice made between "All" and "Each image".
      const next = newBackgroundImage(p, path, { width: dim.w, height: dim.h }, p.backgroundImage?.repeat);
      if (store.commit([{ op: 'project.update', patch: { backgroundImage: { ...next, opacity: p.backgroundImage?.opacity ?? 1 } } }])) editBackground(true);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }, [store, editBackground]);

  const removeBackground = useCallback(() => {
    if (store.commit([{ op: 'project.update', patch: { backgroundImage: null } }])) toast(t('Background image removed. ⌘Z brings it back.'), 'info');
    setBgWanted(false);
  }, [store]);

  const onDropFiles = (files: File[], elementId: string | null, point: { x: number; y: number }) => {
    if (bgEdit) {
      const image = files.find((f) => f.type.startsWith('image/'));
      if (image) void chooseBackground(image);
      return;
    }
    const p = store.getSnapshot().project;
    const target = p.elements.find((e) => e.id === elementId);
    if (target && usesCapture(target) && target.scene) {
      const png = files.find((f) => f.type === 'image/png' || f.name.toLowerCase().endsWith('.png'));
      if (png) void uploadCapture(target.scene, png);
      else toast(t('Captures must be PNG'), 'error');
      return;
    }
    files.filter((f) => f.type.startsWith('image/')).forEach((f, i) => void addElement('image', f, { x: point.x + i * 60, y: point.y + i * 60 }));
  };

  const runCheck = async () => {
    setChecking(true);
    try {
      setFullReport(await api.check(store.id));
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setChecking(false);
    }
  };

  const runExport = async (draft: boolean) => {
    setExporting(draft ? 'draft' : 'final');
    try {
      const r = await api.exportProject(store.id, draft);
      setFullReport(r);
      setExportResult(r);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setExporting(null);
    }
  };

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input, textarea, select, [contenteditable]');
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        if (typing && (e.target as HTMLElement).tagName !== 'TEXTAREA') return;
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
        return;
      }
      if (typing) return;
      if (preview || captures || exportResult) return;
      const p = store.getSnapshot().project;
      // Positions as seen in the language shown: moving with the arrow keys starts from there.
      const els = resolveForLocale(p, activeLocale).elements.filter((x) => selectedIds.includes(x.id));
      const el = els.length === 1 ? els[0] : undefined;
      const index = el ? p.elements.findIndex((x) => x.id === el.id) : -1;
      const k = e.key.toLowerCase();
      if (mod && e.key === '0') {
        e.preventDefault();
        stage.current?.fit();
      } else if (mod && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        stage.current?.zoomBy(1.25);
      } else if (mod && e.key === '-') {
        e.preventDefault();
        stage.current?.zoomBy(0.8);
      } else if (bgEdit) {
        // In background mode the keyboard only affects the background.
        const bg = p.backgroundImage;
        if (e.key === 'Escape' || e.key === 'Enter') {
          e.preventDefault();
          editBackground(false);
        } else if ((e.key === 'Backspace' || e.key === 'Delete') && bg) {
          e.preventDefault();
          removeBackground();
        } else if (e.key.startsWith('Arrow') && bg) {
          e.preventDefault();
          const d = e.shiftKey ? 10 : 1;
          const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0;
          const dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
          store.commit([{ op: 'project.update', patch: { backgroundImage: dx ? { x: bg.x + dx } : { y: bg.y + dy } } }], { key: 'nudge:background' });
        } else if (mod && k === 'a') e.preventDefault();
      } else if (e.key === 'Escape') setSelectedIds([]);
      else if (mod && k === 'a') {
        e.preventDefault();
        setSelectedIds(p.elements.filter((x) => !x.hidden && !x.locked).map((x) => x.id));
      } else if (mod && k === 'v') {
        if (!clipboard) return;
        e.preventDefault();
        paste();
      } else if (els.length === 0) return;
      else if (mod && k === 'c') {
        e.preventDefault();
        copy(selectedIds);
      } else if (mod && k === 'x') {
        e.preventDefault();
        copy(selectedIds);
        remove(selectedIds);
      } else if (mod && k === 'd') {
        e.preventDefault();
        if (e.shiftKey) repeatRight(selectedIds);
        else duplicate(selectedIds);
      } else if (mod && k === 'g') {
        e.preventDefault();
        if (e.shiftKey) ungroup(selectedIds);
        else group(selectedIds);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        remove(selectedIds);
      } else if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        const d = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0;
        const dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
        store.commit(
          els.filter((x) => !x.locked).map((x) => ({ op: 'element.update' as const, id: x.id, patch: dx ? { x: x.x + dx } : { y: x.y + dy } })),
          { key: `nudge:${selectedIds.join(',')}` },
        );
      } else if (!el) return;
      else if (e.key === ']') store.commit([{ op: 'element.move', id: el.id, index: index + 1 }]);
      else if (e.key === '[') store.commit([{ op: 'element.move', id: el.id, index: index - 1 }]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const ctx: EditorContext = {
    store, project: view, raw: project, locale: activeLocale, localLayout, setLocalLayout: setLocalWanted, selectedId, selectedIds, select: setSelectedId, selectMany: setSelectedIds, uploadCapture, simulatorCapture, removeCapture, openCaptures,
    duplicate, remove, repeatRight, copy, paste, canPaste, group, ungroup,
    background: { editing: bgEdit, edit: editBackground, choose: chooseBackground, remove: removeBackground },
  };
  const size = canvasSize(project);
  const info = localeInfo(activeLocale);

  return (
    <div className="editor">
      <header className="topbar">
        <button type="button" className="home-btn" title={t('All projects')} onClick={onHome}><Icon name="left" /></button>
        <div className="title-block">
          <input
            className="project-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => {
              if (name.trim() && name.trim() !== project.name) store.commit([{ op: 'project.update', patch: { name: name.trim() } }]);
              else setName(project.name);
            }}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
          <div className="doc-meta">
            <span className="chip" title={t('Export format')}>{t(fmt.label)} · {fmt.width}×{fmt.height}</span>
            <span className={`sync${online ? '' : ' off'}`} title={online ? t('Connected to the local service: agent changes appear right away') : t('Local service unreachable')}>
              <span className="dot" /> {online ? (saving ? t('Saving…') : t('Saved')) : t('Offline')}
            </span>
          </div>
        </div>

        <div className="tool-group">
          <button type="button" className="tool-btn" aria-label={t('Text')} title={t('Add: Text')} onClick={() => void addElement('text')}><Icon name="text" /><span>{t('Text')}</span></button>
          <button type="button" className="tool-btn" aria-label={t('Phone')} title={t('Add: Phone')} onClick={() => void addElement('device')}><Icon name="device" /><span>{t('Phone')}</span></button>
          <Popover trigger={(_, toggle) => <button type="button" className="tool-btn" aria-label="Watch" title={t('Add: Watch')} onClick={toggle}><Icon name="watch" /><span>Watch</span></button>}>
            {(close) => (
              <div className="menu">
                {(Object.keys(WATCH_MODELS) as WatchModel[]).map((m) => (
                  <button key={m} type="button" onClick={() => { close(); void addElement('watch', undefined, undefined, undefined, m); }}>{t(WATCH_MODELS[m].label)}</button>
                ))}
              </div>
            )}
          </Popover>
          <button type="button" className="tool-btn" aria-label={t('Image')} title={t('Add: Image')} onClick={() => void addElement('image')}><Icon name="image" /><span>{t('Image')}</span></button>
          <Popover trigger={(_, toggle) => <button type="button" className="tool-btn" aria-label={t('Shape')} title={t('Add: Shape')} onClick={toggle}><Icon name="shape" /><span>{t('Shape')}</span></button>}>
            {(close) => (
              <div className="graphic-grid in-menu">
                {SHAPES.map((sh) => (
                  <button key={sh.id} type="button" title={t(sh.name)} onClick={() => { close(); void addElement('shape', undefined, undefined, undefined, undefined, sh.id); }}>
                    <ShapeGlyph kind={sh.id} size={34} />
                    <span>{t(sh.name)}</span>
                  </button>
                ))}
              </div>
            )}
          </Popover>
          <Popover trigger={(_, toggle) => <button type="button" className="tool-btn" aria-label={t('Graphic')} title={t('Add: Graphic')} onClick={toggle}><Icon name="graphic" /><span>{t('Graphic')}</span></button>}>
            {(close) => (
              <div className="graphic-grid in-menu">
                {GRAPHICS.map((g) => (
                  <button key={g.id} type="button" title={t(g.name)} onClick={() => { close(); void addElement('graphic', undefined, undefined, g.id); }}>
                    <GraphicGlyph id={g.id} size={34} />
                    <span>{t(g.name)}</span>
                  </button>
                ))}
              </div>
            )}
          </Popover>
          <button type="button" className="tool-btn" aria-label={t('Lens')} title={t('Magnifies a detail of a capture')} onClick={() => void addElement('lens')}><Icon name="lens" /><span>{t('Lens')}</span></button>
          <button type="button" className="tool-btn" aria-label={t('Cutout')} title={t('A piece of a capture (card, button, row) lifted out and placed on top')} onClick={() => void addElement('cutout')}><Icon name="cutout" /><span>{t('Cutout')}</span></button>
        </div>

        <span className="spacer" />
        <div className="bar-group">
          <IconButton icon="paste" label={t('Paste (⌘V): into the image under the pointer, at the same position')} disabled={!canPaste} onClick={paste} />
          <IconButton icon="undo" label={t('Undo (⌘Z)')} disabled={!canUndo} onClick={() => store.undo()} />
          <IconButton icon="redo" label={t('Redo (⇧⌘Z)')} disabled={!canRedo} onClick={() => store.redo()} />
        </div>
        <div className="zoom">
          <button type="button" title={t('Zoom out')} aria-label={t('Zoom out')} onClick={() => stage.current?.zoomBy(0.8)}>−</button>
          <button type="button" className="zoom-value" title={t('Fit to window (⌘0)')} onClick={() => stage.current?.fit()}>{Math.round(zoom * 100)}%</button>
          <button type="button" title={t('Zoom in')} aria-label={t('Zoom in')} onClick={() => stage.current?.zoomBy(1.25)}>+</button>
        </div>

        <Popover align="right" className="checks-pop" trigger={(open, toggle) => (
          <button type="button" className={`checks-btn ${errorCount ? 'bad' : warningCount ? 'warn' : 'ok'}${open ? ' open' : ''}`} onClick={toggle}>
            <Icon name={errorCount ? 'alert' : 'check'} />
            {errorCount
              ? errorCount === 1 ? t('{n} issue', { n: errorCount }) : t('{n} issues', { n: errorCount })
              : warningCount
              ? warningCount === 1 ? t('{n} warning', { n: warningCount }) : t('{n} warnings', { n: warningCount })
              : t('Ready')}
          </button>
        )}>
          {() => (
            <div className="checks">
              <header>
                <strong>{t('Checks before export')}</strong>
                <button type="button" className="mini-btn" disabled={checking} onClick={runCheck}>{checking ? t('Checking…') : t('Check all languages')}</button>
              </header>
              {!allLocalesMeasured && <p className="hint">{t('Cut-off text is measured live only for {lang}. “Check all languages” measures it everywhere; export always does.', { lang: info.name })}</p>}
              <IssueList issues={issues} onPick={pickIssue} onAccept={(i) => store.commit([{ op: 'project.update', patch: { acceptedIssues: [...(project.acceptedIssues ?? []), i.key!] } }], { raw: true })} />
            </div>
          )}
        </Popover>
        <button type="button" className="btn" title={t('The app’s screens, one image per language')} aria-label={t('Captures')} onClick={openCaptures}><Icon name="camera" /><span>{t('Captures')}</span></button>
        <button type="button" className="btn" title={t('How they look in the store')} aria-label={t('Preview')} onClick={() => setPreview(true)}><Icon name="play" /><span>{t('Preview')}</span></button>
        <Popover align="right" trigger={(_, toggle) => (
          <button type="button" className="btn primary" disabled={!!exporting} onClick={toggle}><Icon name="export" /> {exporting ? t('Exporting…') : t('Export')}</button>
        )}>
          {(close) => (
            <div className="menu export-menu">
              <button type="button" onClick={() => { close(); void runExport(false); }}>
                <strong>{t('Final export')}</strong>
                <span>{t('PNGs per language and format + zip. Blocked if there are issues.')}</span>
              </button>
              <button type="button" onClick={() => { close(); void runExport(true); }}>
                <strong>{t('Draft')}</strong>
                <span>{t('Exports anyway, showing what’s missing.')}</span>
              </button>
              <button type="button" onClick={() => { close(); api.reveal(store.id, 'exports').catch(() => toast(t('No exports yet'), 'error')); }}>
                <strong>{t('Open export folder')}</strong>
              </button>
            </div>
          )}
        </Popover>
        <LangPicker />
      </header>

      <div className="workspace">
        <Sidebar ctx={ctx} issues={issues} setLocale={setLocale} focusFrame={(i) => stage.current?.focusFrame(i)} />
        <main className="center">
          <div className="center-info">
            <span>{info.flag} {activeLocale === project.sourceLocale ? t('{lang} · source', { lang: info.name }) : info.name}</span>
            {activeLocale !== project.sourceLocale && (
              <label className={`local-toggle${localLayout ? ' on' : ''}`} title={t('Moves and sizes change only this language; the others stay as they are. Useful when a translation is longer.')}>
                <input type="checkbox" checked={localLayout} onChange={(e) => setLocalWanted(e.target.checked)} />
                {t('Tweak only {lang}', { lang: info.name })}
                {layoutCount ? ` · ${layoutCount === 1 ? t('{n} element tweaked', { n: layoutCount }) : t('{n} elements tweaked', { n: layoutCount })}` : ''}
              </label>
            )}
            <span className="muted">
              {project.frames.length === 1
                ? t('{n} image · composition {w}×{h}px', { n: 1, w: size.width, h: size.height })
                : t('{n} images · composition {w}×{h}px', { n: project.frames.length, w: size.width, h: size.height })}
            </span>
          </div>
          <Stage
            ref={stage}
            store={store}
            project={view}
            locale={activeLocale}
            selectedIds={selectedIds}
            errorIds={errorIds}
            onSelect={setSelectedIds}
            onEditText={(id) => {
              setSelectedId(id);
              setTimeout(() => {
                textRef.current?.focus();
                textRef.current?.select();
              }, 30);
            }}
            onMeasures={onMeasures}
            onDropFiles={onDropFiles}
            onZoom={setZoom}
            bgEdit={bgEdit}
            onBgEdit={editBackground}
          />
        </main>
        <Inspector ctx={ctx} textRef={textRef} />
      </div>

      {captures && <CapturesModal ctx={ctx} onClose={() => setCaptures(false)} />}
      {preview && <PreviewModal project={project} locale={activeLocale} setLocale={setLocale} onClose={() => setPreview(false)} />}

      {exporting && (
        <div className="modal-backdrop">
          <div className="dialog busy"><div className="spinner" /> {exporting === 'final' ? t('Checking and exporting all languages…') : t('Exporting the draft…')}</div>
        </div>
      )}

      {exportResult && (
        <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && setExportResult(null)}>
          <div className="dialog">
            <h2 className={exportResult.exported ? 'ok' : 'bad'}>
              <Icon name={exportResult.exported ? 'check' : 'alert'} size={20} />
              {exportResult.exported ? (exportResult.draft ? t('Draft exported') : t('Final export complete')) : t('Final export blocked')}
            </h2>
            <p>{exportMessage(exportResult)}</p>
            {exportResult.exported && exportResult.folder && <p className="path">{exportResult.folder}</p>}
            {exportResult.issues.length > 0 && <IssueList issues={exportResult.issues} onPick={pickIssue} />}
            <footer>
              {!exportResult.exported && <button type="button" className="btn" onClick={() => void runExport(true)}>{t('Export draft anyway')}</button>}
              {exportResult.exported && <button type="button" className="btn" onClick={() => api.reveal(store.id, exportResult.draft ? 'exports/draft' : 'exports/final')}><Icon name="folder" /> {t('Show in Finder')}</button>}
              <button type="button" className="btn primary" onClick={() => setExportResult(null)}>{t('Close')}</button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
