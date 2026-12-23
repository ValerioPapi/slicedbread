// Left column: languages, images, layers.

import { useState } from 'react';
import type { Issue } from '../shared/checks.ts';
import { t } from '../shared/i18n.ts';
import { KNOWN_LOCALES, fillCss, isValidLocale, localeInfo, newId } from '../shared/model.ts';
import { fileUrl } from './Composition.tsx';
import type { EditorContext } from './Inspector.tsx';
import { Icon, IconButton, Popover, richText } from './ui.tsx';

interface Props {
  ctx: EditorContext;
  issues: Issue[];
  setLocale(locale: string): void;
  focusFrame(index: number): void;
}

function AddLocale({ ctx, onAdded, close }: { ctx: EditorContext; onAdded(l: string): void; close(): void }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  // Search by name in the interface language, by Italian name or by code.
  const options = KNOWN_LOCALES.filter((l) => !ctx.project.locales.includes(l.code))
    .map((l) => ({ ...localeInfo(l.code), it: l.name }))
    .filter((l) => !q || l.name.toLowerCase().includes(q) || l.it.toLowerCase().includes(q) || l.code.toLowerCase().includes(q));
  const custom = query.trim();
  const add = (code: string) => {
    if (ctx.store.commit([{ op: 'locale.add', locale: code }])) {
      onAdded(code);
      close();
    }
  };
  return (
    <div className="locale-picker">
      <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Search or type a code (e.g. fr-CA)')} spellCheck={false} />
      <div className="locale-options">
        {options.map((l) => (
          <button type="button" key={l.code} onClick={() => add(l.code)}>
            <span className="flag">{l.flag}</span> {l.name} <code>{l.code}</code>
          </button>
        ))}
        {options.length === 0 && isValidLocale(custom) && !ctx.project.locales.includes(custom) && (
          <button type="button" onClick={() => add(custom)}>🌐 {richText(t('Add {code}'), { code: <code>{custom}</code> })}</button>
        )}
        {options.length === 0 && !isValidLocale(custom) && <p className="hint">{t('No languages found.')}</p>}
      </div>
      <p className="hint">{t('Titles start from the source language; captures need to be imported for the new language.')}</p>
    </div>
  );
}

/** Stable color to tell the groups in the list apart at a glance. */
function groupColor(group: string): string {
  let h = 0;
  for (const c of group) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 70% 62%)`;
}

export function Sidebar({ ctx, issues, setLocale, focusFrame }: Props) {
  const { project, store, locale, selectedIds } = ctx;
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  // Reordering the layers by dragging: `slot` is the insertion position in the list
  // as it appears (top = above all).
  const [dragId, setDragId] = useState<string | null>(null);
  const [slot, setSlot] = useState<number | null>(null);
  const layers = [...project.elements].reverse();
  const dropLayer = () => {
    const from = layers.findIndex((el) => el.id === dragId);
    if (dragId && slot !== null && from >= 0) {
      const shown = slot > from ? slot - 1 : slot;
      if (shown !== from) store.commit([{ op: 'element.move', id: dragId, index: layers.length - 1 - shown }]);
    }
    setDragId(null);
    setSlot(null);
  };

  const errorsFor = (code: string) => issues.filter((i) => i.locale === code && i.severity === 'error').length;

  return (
    <aside className="sidebar">
      <div className="side-section">
        <header>
          <h3>{t('Languages')}</h3>
          <Popover
            trigger={(_, toggle) => <IconButton icon="plus" label={t('Add language')} onClick={toggle} />}
            className="wide"
          >
            {(close) => <AddLocale ctx={ctx} onAdded={setLocale} close={close} />}
          </Popover>
        </header>
        <ul className="side-list">
          {project.locales.map((code) => {
            const info = localeInfo(code);
            const errors = errorsFor(code);
            const isSource = code === project.sourceLocale;
            return (
              <li key={code} className={code === locale ? 'active' : ''} onClick={() => setLocale(code)}>
                <span className="flag">{info.flag}</span>
                <span className="grow">
                  {info.name}
                  <code>{code}</code>
                </span>
                {isSource && <span className="badge">{t('Source')}</span>}
                {errors > 0 && <span className="count bad" title={errors === 1 ? t('{n} blocking issue', { n: errors }) : t('{n} blocking issues', { n: errors })}>{errors}</span>}
                <Popover align="right" trigger={(_, toggle) => (
                  <button type="button" className="row-menu" aria-label={t('Language actions')} onClick={(e) => { e.stopPropagation(); toggle(); }}>⋯</button>
                )}>
                  {(close) => (
                    <div className="menu" onClick={(e) => e.stopPropagation()}>
                      <button type="button" disabled={isSource} onClick={() => { store.commit([{ op: 'project.update', patch: { sourceLocale: code } }]); close(); }}>{t('Set as source')}</button>
                      <button type="button" className="danger" disabled={isSource} onClick={() => {
                        if (confirm(t('Remove {lang} ({code})? This language’s titles and capture assignments are removed from the project.', { lang: info.name, code }))) {
                          if (locale === code) setLocale(project.sourceLocale);
                          store.commit([{ op: 'locale.remove', locale: code }]);
                        }
                        close();
                      }}>{t('Remove language')}</button>
                    </div>
                  )}
                </Popover>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="side-section">
        <header>
          <h3>{t('Images')}</h3>
          <IconButton icon="plus" label={t('Add image')} disabled={project.frames.length >= 10} onClick={() => {
            store.commit([{ op: 'frame.add', frame: { id: newId('f'), name: t('Image {n}', { n: project.frames.length + 1 }) } }]);
          }} />
        </header>
        <ul className="side-list">
          {project.frames.map((f, i) => (
            <li key={f.id} onClick={() => focusFrame(i)} onDoubleClick={() => { setRenaming(f.id); setDraft(f.name); }}>
              <span className="index">{i + 1}.</span>
              {renaming === f.id ? (
                <input
                  autoFocus
                  className="rename"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={() => {
                    if (draft.trim() && draft !== f.name) store.commit([{ op: 'frame.update', id: f.id, patch: { name: draft.trim() } }]);
                    setRenaming(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    if (e.key === 'Escape') setRenaming(null);
                  }}
                />
              ) : (
                <span className="grow" title={t('Double-click to rename')}>{f.name}</span>
              )}
              <span className="row-tools" onClick={(e) => e.stopPropagation()}>
                <IconButton icon="up" label={t('Move earlier')} disabled={i === 0} onClick={() => store.commit([{ op: 'frame.move', id: f.id, index: i - 1 }])} />
                <IconButton icon="down" label={t('Move later')} disabled={i === project.frames.length - 1} onClick={() => store.commit([{ op: 'frame.move', id: f.id, index: i + 1 }])} />
                <IconButton icon="trash" label={t('Delete image')} disabled={project.frames.length <= 1} onClick={() => {
                  if (confirm(t('Delete the image "{name}" and the elements in it? You can undo with ⌘Z.', { name: f.name }))) store.commit([{ op: 'frame.remove', id: f.id }]);
                }} />
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="side-section grow-section">
        <header><h3>{t('Layers')}</h3></header>
        <ul className="side-list" onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSlot(null); }}>
          {layers.map((el, i) => {
            const hasError = issues.some((i) => i.elementId === el.id && i.locale === locale && i.severity === 'error');
            return (
              <li
                key={el.id}
                className={`${selectedIds.includes(el.id) ? 'active' : ''}${el.hidden ? ' dim' : ''}${dragId === el.id ? ' dragging' : ''}${dragId && slot === i ? ' drop-before' : ''}${dragId && slot === i + 1 && i === layers.length - 1 ? ' drop-after' : ''}`}
                onClick={(e) => {
                  // Shift or ⌘: adds to or removes from the selection. A plain click takes only this layer, even inside a group.
                  if (e.shiftKey || e.metaKey || e.ctrlKey) ctx.selectMany(selectedIds.includes(el.id) ? selectedIds.filter((s) => s !== el.id) : [...selectedIds, el.id]);
                  else ctx.select(el.id);
                }}
                draggable
                title={t('Drag to reorder')}
                onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', el.id); setDragId(el.id); }}
                onDragOver={(e) => {
                  if (!dragId) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  const r = e.currentTarget.getBoundingClientRect();
                  setSlot(e.clientY < r.top + r.height / 2 ? i : i + 1);
                }}
                onDrop={(e) => { e.preventDefault(); dropLayer(); }}
                onDragEnd={() => { setDragId(null); setSlot(null); }}
              >
                <span className="type-icon"><Icon name={el.type} size={15} /></span>
                <span className="grow">{el.type === 'text' ? (project.texts[locale]?.[el.id]?.replace(/\n/g, ' ').replace(/\*([^*]+)\*/g, '$1') || el.name) : el.name}</span>
                {el.group && <span className="group-mark" title={t('Part of a group: on the canvas a click selects them together (⌘-click for just one)')} style={{ background: groupColor(el.group) }} />}
                {hasError && <span className="dot bad" title={t('Issue in this language')} />}
                <span className={`row-tools${el.hidden || el.locked ? ' pinned' : ''}`} onClick={(e) => e.stopPropagation()}>
                  <IconButton icon="copy" label={t('Duplicate (⌘D)')} onClick={() => ctx.duplicate([el.id])} />
                  <IconButton icon={el.locked ? 'lock' : 'unlock'} label={el.locked ? t('Unlock') : t('Lock')} active={!!el.locked} onClick={() => store.commit([{ op: 'element.update', id: el.id, patch: { locked: !el.locked } }])} />
                  <IconButton icon={el.hidden ? 'eyeOff' : 'eye'} label={el.hidden ? t('Show') : t('Hide')} active={!!el.hidden} onClick={() => store.commit([{ op: 'element.update', id: el.id, patch: { hidden: !el.hidden } }])} />
                </span>
              </li>
            );
          })}
          {project.elements.length === 0 && <p className="hint pad">{t('No elements. Add one from the toolbar above.')}</p>}
        </ul>
        {/* The background is the last layer, fixed: it cannot be reordered, and on the canvas it is touched only from its own mode. */}
        <div
          className={`bg-layer${ctx.background.editing ? ' active' : ''}`}
          role="button"
          tabIndex={0}
          title={project.backgroundImage ? t('Background: click to move and resize it') : t('Background: click for the color, + for an image')}
          onClick={() => {
            if (project.backgroundImage) ctx.background.edit(!ctx.background.editing);
            else ctx.select(null);
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            e.stopPropagation();
            if (project.backgroundImage) ctx.background.edit(!ctx.background.editing);
            else ctx.select(null);
          }}
        >
          <span className="bg-swatch" style={{ background: fillCss(project.background) }}>
            {project.backgroundImage && <img src={fileUrl(project, project.backgroundImage.file)} alt="" draggable={false} style={{ opacity: project.backgroundImage.opacity }} />}
          </span>
          <span className="grow">{t('Background')}<small>{project.backgroundImage ? t('Image') : t('Color')}</small></span>
          <span className="row-tools pinned" onClick={(e) => e.stopPropagation()}>
            {project.backgroundImage
              ? <IconButton icon="trash" label={t('Remove background image')} onClick={ctx.background.remove} />
              : <IconButton icon="plus" label={t('Choose a background image')} onClick={() => void ctx.background.choose()} />}
          </span>
          <span className="lock-mark" title={t('Always at the bottom: can’t be reordered')}><Icon name="lock" size={13} /></span>
        </div>
      </div>
    </aside>
  );
}
