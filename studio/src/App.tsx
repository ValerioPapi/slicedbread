import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getLang, t } from '../shared/i18n.ts';
import { localeInfo } from '../shared/model.ts';
import { ProjectSummary, api } from './api.ts';
import { AppIcon } from './AppIcon.tsx';
import { Editor } from './Editor.tsx';
import { useLang } from './i18n.ts';
import { LangPicker } from './LangPicker.tsx';
import { NewProject } from './NewProject.tsx';
import { ProjectStore, toast, useToasts } from './store.ts';
import { Icon } from './ui.tsx';

function currentId(): string | null {
  return new URLSearchParams(location.search).get('p');
}

function Toasts() {
  const list = useToasts();
  return (
    <div className="toasts">
      {list.map((item) => <div key={item.id} className={`toast ${item.kind}`}>{item.text}</div>)}
    </div>
  );
}

// ---------- Your projects ----------

type Sort = 'recent' | 'name';
const SORT_KEY = 'studio.home.sort';

/**
 * Thumbnails loaded two at a time: the service draws them one by one, and the
 * waiting requests must not take all the browser connections (opening a project
 * would have to wait). A card that leaves the screen before its turn frees the slot.
 */
const thumbSlots = { free: 2, waiting: [] as (() => void)[] };
function takeSlot(start: () => void): () => void {
  let state: 'waiting' | 'running' | 'done' = 'waiting';
  const run = () => {
    state = 'running';
    start();
  };
  if (thumbSlots.free > 0) {
    thumbSlots.free--;
    run();
  } else thumbSlots.waiting.push(run);
  return () => {
    if (state === 'waiting') thumbSlots.waiting.splice(thumbSlots.waiting.indexOf(run), 1);
    else if (state === 'running') {
      const next = thumbSlots.waiting.shift();
      if (next) next();
      else thumbSlots.free++;
    }
    state = 'done';
  };
}

const THUMB_H = 156;

function ProjectThumb({ project }: { project: ProjectSummary }) {
  const box = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  const release = useRef<(() => void) | null>(null);
  const url = `/api/projects/${encodeURIComponent(project.id)}/thumb.png?v=${encodeURIComponent(project.thumb)}`;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    setState('idle');
    setSrc(null);
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      setState('loading');
      release.current = takeSlot(() => setSrc(url));
    }, { rootMargin: '400px 0px' });
    observer.observe(el);
    return () => {
      observer.disconnect();
      release.current?.();
      release.current = null;
    };
  }, [url]);

  const done = (ok: boolean) => {
    release.current?.();
    release.current = null;
    setState(ok ? 'ready' : 'failed');
  };
  const size = { width: `min(100%, ${Math.round(THUMB_H * project.aspect)}px)`, aspectRatio: String(project.aspect) };
  return (
    <div ref={box} className={`tile-thumb ${state}`}>
      {state !== 'ready' && <span className="tile-ph" style={{ ...size, background: project.tint }} />}
      {src && <img src={src} alt="" style={size} decoding="async" onLoad={() => done(true)} onError={() => done(false)} />}
    </div>
  );
}

function ago(iso: string): string {
  const then = new Date(iso).getTime();
  const s = (then - Date.now()) / 1000;
  const fmt = new Intl.RelativeTimeFormat(getLang(), { numeric: 'auto' });
  const abs = Math.abs(s);
  if (abs < 60) return fmt.format(Math.round(s), 'second');
  if (abs < 3600) return fmt.format(Math.round(s / 60), 'minute');
  if (abs < 86400) return fmt.format(Math.round(s / 3600), 'hour');
  if (abs < 7 * 86400) return fmt.format(Math.round(s / 86400), 'day');
  return new Date(iso).toLocaleDateString(getLang(), { day: 'numeric', month: 'short', year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

function fold(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function Home({ open }: { open(id: string): void }) {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>(() => (localStorage.getItem(SORT_KEY) === 'name' ? 'name' : 'recent'));

  // Saved templates are project folders, but they are chosen from "New project".
  const load = useCallback(() => api.listProjects().then((list) => setProjects(list.filter((p) => !p.template)), (e: Error) => setError(e.message)), []);
  useEffect(() => {
    document.title = 'Sliced Bread Studio';
    void load();
  }, [load]);

  const chooseSort = (next: Sort) => {
    setSort(next);
    localStorage.setItem(SORT_KEY, next);
  };

  const shown = useMemo(() => {
    const q = fold(query.trim());
    const list = (projects ?? []).filter((p) => !q || fold(p.name).includes(q));
    return sort === 'name' ? [...list].sort((a, b) => a.name.localeCompare(b.name, getLang())) : list;
  }, [projects, query, sort]);

  const trash = async (p: ProjectSummary) => {
    if (!confirm(t('Move "{name}" to the project trash? The folder can still be recovered from projects/.cestino.', { name: p.name }))) return;
    await api.deleteProject(p.id).catch((e: Error) => toast(e.message, 'error'));
    void load();
  };

  return (
    <div className="home">
      <header className="home-bar">
        <div className="home-brand"><AppIcon size={28} /><strong>Sliced Bread Studio</strong></div>
        <label className="home-search">
          <Icon name="lens" size={15} />
          <input type="search" value={query} placeholder={t('Search projects')} aria-label={t('Search projects')} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="home-actions">
          <select className="home-sort" value={sort} aria-label={t('Sort by')} onChange={(e) => chooseSort(e.target.value as Sort)}>
            <option value="recent">{t('Recent')}</option>
            <option value="name">{t('Name')}</option>
          </select>
          <LangPicker />
          <button type="button" className="btn primary" onClick={() => setCreating(true)}><Icon name="plus" /> {t('New project')}</button>
        </div>
      </header>

      <main className="home-main">
        <h1>{t('Your projects')}</h1>
        {error && <p className="error-text">{error}</p>}
        <div className="album">
          {!query && (
            <button type="button" className="tile tile-new" onClick={() => setCreating(true)}>
              <span className="tile-plus"><Icon name="plus" size={26} /></span>
              <strong>{t('New project')}</strong>
              <span>{t('From a template or blank')}</span>
            </button>
          )}
          {shown.map((p) => (
            <div key={p.id} className={`tile${p.frames >= 6 ? ' wide' : ''}`}>
              <button type="button" className="tile-open" onClick={() => open(p.id)}>
                <ProjectThumb project={p} />
                <span className="tile-meta">
                  <strong>{p.name}</strong>
                  <span>{p.frames === 1 ? t('{n} image', { n: p.frames }) : t('{n} images', { n: p.frames })} · {p.locales.map((l) => localeInfo(l).flag).join(' ')} · {ago(p.updatedAt)}</span>
                </span>
              </button>
              <button type="button" className="icon-btn danger tile-trash" title={t('Move to project trash')} aria-label={t('Move to project trash')} onClick={() => void trash(p)}><Icon name="trash" /></button>
            </div>
          ))}
        </div>
        {projects && projects.length === 0 && <p className="hint home-empty">{t('No projects yet. Create one to get started.')}</p>}
        {projects && projects.length > 0 && query && shown.length === 0 && <p className="hint home-empty">{t('No projects match “{q}”.', { q: query.trim() })}</p>}
      </main>
      {creating && <NewProject onClose={() => setCreating(false)} onCreated={open} />}
    </div>
  );
}

export function App() {
  // When the language changes everything is redrawn, without losing the project and the undo history.
  useLang();
  const [id, setId] = useState<string | null>(currentId);
  const [store, setStore] = useState<ProjectStore | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const pop = () => setId(currentId());
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);

  useEffect(() => {
    setStore(null);
    setError(null);
    if (!id) return;
    let s: ProjectStore | null = null;
    let cancelled = false;
    api.getProject(id).then(
      (project) => {
        if (cancelled) return;
        s = new ProjectStore(project);
        s.connect();
        setStore(s);
      },
      (e: Error) => !cancelled && setError(e.message),
    );
    return () => {
      cancelled = true;
      s?.disconnect();
    };
  }, [id]);

  const go = (next: string | null) => {
    history.pushState(null, '', next ? `?p=${next}` : location.pathname);
    setId(next);
  };

  return (
    <>
      {!id && <Home open={go} />}
      {id && store && <Editor key={id} store={store} onHome={() => go(null)} />}
      {id && !store && (
        <div className="loading">
          {error ? (
            <>
              <p className="error-text">{error}</p>
              <button type="button" className="btn" onClick={() => go(null)}>{t('Back to projects')}</button>
            </>
          ) : <div className="spinner" />}
        </div>
      )}
      <Toasts />
    </>
  );
}
