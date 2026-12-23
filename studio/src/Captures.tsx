// Captures: each capture is a screen of the app and has one image per language.
// The same cell is used by the full table and by the inspector strip.

import { DragEvent, useEffect, useState } from 'react';
import { CaptureCell as Cell, captureMatrix, guessCapture } from '../shared/captures.ts';
import { t } from '../shared/i18n.ts';
import { formatOf, isValidSceneName, localeInfo } from '../shared/model.ts';
import { fileUrl } from './Composition.tsx';
import type { EditorContext } from './Inspector.tsx';
import { toast } from './store.ts';
import { Icon, IconButton, pickFile, richText } from './ui.tsx';

const isPng = (f: File) => f.type === 'image/png' || f.name.toLowerCase().endsWith('.png');
const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files');

/** Short label of the cell (written in Italian by shared/captures.ts) in the interface language. */
/** Area that accepts dropped files, without letting them reach the canvas below. */
function useDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  return {
    over,
    props: {
      onDragOver: (e: DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(true);
      },
      onDragLeave: () => setOver(false),
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        onFiles(Array.from(e.dataTransfer.files));
      },
    },
  };
}

export function CaptureCell({ ctx, scene, cell, big }: { ctx: EditorContext; scene: string; cell: Cell; big?: boolean }) {
  const { project } = ctx;
  const cap = project.captures[cell.locale]?.[scene];
  const info = localeInfo(cell.locale);
  const fmt = formatOf(project);
  const upload = (file?: File) => {
    if (!file) return;
    if (isPng(file)) void ctx.uploadCapture(scene, file, cell.locale);
    else toast(t('Captures must be PNG'), 'error');
  };
  const drop = useDrop((files) => upload(files[0]));
  const what = `${scene} · ${info.name}`;
  const status = cell.problems.join(' ') || cell.label;
  const tip = cap ? t('{what}: {status}. Click or drag a PNG to replace it.', { what, status }) : t('{what}: {status}. Click or drag a PNG to upload it.', { what, status });
  return (
    <div className={`cap-cell ${cell.status}${big ? ' big' : ''}${drop.over ? ' over' : ''}`} {...drop.props}>
      <button
        type="button"
        className="cap-thumb"
        style={{ aspectRatio: cap ? `${cap.width} / ${cap.height}` : `${fmt.width} / ${fmt.height}` }}
        title={tip}
        onClick={async () => upload((await pickFile('image/png'))[0])}
      >
        {cap ? <img src={fileUrl(project, cap.file, cap.sha)} alt={what} draggable={false} /> : <Icon name="plus" size={big ? 20 : 15} />}
      </button>
      <div className="cap-tools">
        <IconButton icon="camera" label={t('Take from the simulator for {lang}', { lang: info.name })} onClick={() => ctx.simulatorCapture(scene, cell.locale)} />
        {cap && <IconButton icon="trash" label={t('Remove the {lang} capture', { lang: info.name })} onClick={() => ctx.removeCapture(scene, cell.locale)} />}
      </div>
      {!big && <div className="cap-lang">{info.flag} <code>{cell.locale}</code></div>}
      <div className="cap-label">{cell.label}</div>
    </div>
  );
}

/** One capture, one cell per language: for the inspector. */
export function CaptureStrip({ ctx, scene }: { ctx: EditorContext; scene: string }) {
  const row = captureMatrix(ctx.project).find((r) => r.scene === scene);
  if (!row) return null;
  return (
    <div className="cap-strip">
      {row.cells.map((cell) => <CaptureCell key={cell.locale} ctx={ctx} scene={scene} cell={cell} />)}
    </div>
  );
}

interface Pending {
  key: string;
  file: File;
  scene: string;
  locale: string;
}

export function CapturesModal({ ctx, onClose }: { ctx: EditorContext; onClose(): void }) {
  const { project, store } = ctx;
  const rows = captureMatrix(project);
  const [pending, setPending] = useState<Pending[]>([]);
  const [newScene, setNewScene] = useState('');
  const missing = rows.reduce((n, r) => n + r.cells.filter((c) => c.status === 'missing' || c.status === 'error').length, 0);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  /** Assigns the files recognized by name; the others wait for a choice. */
  const assign = async (files: File[], fixed: { scene?: string; locale?: string }) => {
    const pngs = files.filter(isPng);
    if (pngs.length < files.length) toast(t('Captures must be PNG: the other files were ignored'), 'error');
    const waiting: Pending[] = [];
    for (const file of pngs) {
      const guess = guessCapture(file.name, project.locales, project.scenes);
      const scene = fixed.scene ?? guess.scene;
      const locale = fixed.locale ?? guess.locale;
      if (scene && locale) await ctx.uploadCapture(scene, file, locale);
      else waiting.push({ key: `${file.name}-${file.size}-${Math.random()}`, file, scene: scene ?? '', locale: locale ?? '' });
    }
    if (waiting.length) setPending((p) => [...p, ...waiting]);
  };
  const anywhere = useDrop((files) => void assign(files, {}));
  const patch = (key: string, change: Partial<Pending>) => setPending((p) => p.map((x) => (x.key === key ? { ...x, ...change } : x)));
  const drop = (key: string) => setPending((p) => p.filter((x) => x.key !== key));

  const addScene = () => {
    const scene = newScene.trim().toLowerCase().replace(/\s+/g, '-');
    if (!isValidSceneName(scene)) return toast(t('Invalid name: use lowercase letters, numbers and hyphens'), 'error');
    if (store.commit([{ op: 'scene.add', scene }])) setNewScene('');
  };

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`captures-modal${anywhere.over ? ' over' : ''}`} {...anywhere.props}>
        <header className="preview-bar">
          <strong>{t('Captures')}</strong>
          <span className={missing ? 'cap-count bad' : 'cap-count'}>{missing ? t('{n} to fix', { n: missing }) : t('All present')}</span>
          <span className="spacer" />
          <button type="button" className="btn" onClick={async () => void assign(await pickFile('image/png', true), {})}><Icon name="folder" /> {t('Add files…')}</button>
          <IconButton icon="close" label={t('Close (Esc)')} onClick={onClose} />
        </header>
        <div className="captures-body">
          <p className="hint">
            {richText(t('A capture is a screen of the app: it needs <b>one image per language</b>. Drag a PNG onto a cell. To upload many at once, drag them onto a language, a capture or anywhere: they’re assigned by name (for example {first} or {second}).'), {
              first: <code>it/list.png</code>,
              second: <code>lista-it.png</code>,
            })}
          </p>
          <div className="cap-table" style={{ gridTemplateColumns: `minmax(150px, 210px) repeat(${project.locales.length}, 112px)` }}>
            <div />
            {project.locales.map((l) => <LocaleHead key={l} locale={l} source={l === project.sourceLocale} onFiles={(files) => void assign(files, { locale: l })} />)}
            {rows.map((row) => (
              <SceneRow key={row.scene} ctx={ctx} row={row} onFiles={(files) => void assign(files, { scene: row.scene })} />
            ))}
          </div>
          {rows.length === 0 && <p className="hint">{t('No captures. Create one below.')}</p>}
          <form className="inline-form cap-new" onSubmit={(e) => { e.preventDefault(); addScene(); }}>
            <input value={newScene} onChange={(e) => setNewScene(e.target.value)} placeholder={t('new-capture-name')} spellCheck={false} />
            <button type="submit" className="mini-btn" disabled={!newScene.trim()}>{t('Add capture')}</button>
          </form>

          {pending.length > 0 && (
            <div className="cap-pending">
              <strong>{t('Files to assign')}</strong>
              <p className="hint">{t('Their names don’t say where they go: choose capture and language.')}</p>
              {pending.map((x) => (
                <div key={x.key} className="cap-pending-row">
                  <span className="grow" title={x.file.name}>{x.file.name}</span>
                  <select value={x.scene} onChange={(e) => patch(x.key, { scene: e.target.value })}>
                    <option value="">{t('Capture…')}</option>
                    {project.scenes.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <select value={x.locale} onChange={(e) => patch(x.key, { locale: e.target.value })}>
                    <option value="">{t('Language…')}</option>
                    {project.locales.map((l) => <option key={l} value={l}>{localeInfo(l).flag} {localeInfo(l).name}</option>)}
                  </select>
                  <button type="button" className="mini-btn" disabled={!x.scene || !x.locale} onClick={async () => { await ctx.uploadCapture(x.scene, x.file, x.locale); drop(x.key); }}>{t('Assign')}</button>
                  <IconButton icon="close" label={t('Discard file')} onClick={() => drop(x.key)} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function LocaleHead({ locale, source, onFiles }: { locale: string; source: boolean; onFiles(files: File[]): void }) {
  const info = localeInfo(locale);
  const drop = useDrop(onFiles);
  return (
    <div className={`cap-head${drop.over ? ' over' : ''}`} {...drop.props} title={t('Drop {lang} PNGs here: the capture is taken from the file name', { lang: info.name })}>
      <span className="flag">{info.flag}</span> {info.name}
      <code>{locale}</code>
      {source && <span className="badge">{t('Source')}</span>}
    </div>
  );
}

function SceneRow({ ctx, row, onFiles }: { ctx: EditorContext; row: ReturnType<typeof captureMatrix>[number]; onFiles(files: File[]): void }) {
  const drop = useDrop(onFiles);
  return (
    <>
      <div className={`cap-row-head${drop.over ? ' over' : ''}`} {...drop.props} title={t('Drop the PNGs for "{scene}" here: the language is taken from the file name', { scene: row.scene })}>
        <strong>{row.scene}</strong>
        {row.usedBy.length > 0 ? (
          <span className="cap-used">{t('Used by {names}', { names: row.usedBy.join(', ') })}</span>
        ) : (
          <span className="cap-used">
            {t('Not used by any device')}
            <button type="button" className="link-btn" onClick={() => ctx.store.commit([{ op: 'scene.remove', scene: row.scene }])}>{t('Delete')}</button>
          </span>
        )}
      </div>
      {row.cells.map((cell) => <CaptureCell key={cell.locale} ctx={ctx} scene={row.scene} cell={cell} big />)}
    </>
  );
}
