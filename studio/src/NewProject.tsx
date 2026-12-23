// Creating a project in two steps: choice of the template (or blank), then name,
// format and languages.

import { ReactNode, memo, useEffect, useMemo, useRef, useState } from 'react';
import { getLang, t } from '../shared/i18n.ts';
import { FORMATS, KNOWN_LOCALES, Project, localeInfo } from '../shared/model.ts';
import { BLANK_TEMPLATE, TEMPLATES, TemplateInfo, USER_TEMPLATE_PREFIX, createProject } from '../shared/template.ts';
import { ProjectSummary, api } from './api.ts';
import { ThumbStrip } from './PreviewStrip.tsx';
import { toast } from './store.ts';
import { Icon, IconButton } from './ui.tsx';

/**
 * Thumbnail box: it mounts the content the first time it comes near the visible
 * area, then keeps it. Thirty compositions mounted together at opening were 148
 * thousand nodes, and a Retina screen took one second to draw them after every
 * scroll. Unmounting or hiding (`content-visibility`) the far thumbnails was tried
 * too: each switch costs more than keeping them (measurements in
 * tests/wizard-perf.ts).
 */
function LazyThumb({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(([entry]) => entry.isIntersecting && setSeen(true), { root: el.closest('.wizard-body'), rootMargin: '800px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return <div ref={ref} className="template-thumb">{seen && children}</div>;
}

const imagesLabel = (n: number) => (n === 1 ? t('{n} image', { n }) : t('{n} images', { n }));

/** The thumbnail does not depend on the chosen card: without memo every click redrew all of them. */
const Thumb = memo(function Thumb({ project, locale, frameWidth }: { project: Project; locale: string; frameWidth: number }) {
  return <ThumbStrip project={project} locale={locale} frameWidth={frameWidth} gap={6} radius={8} mock />;
});

function TemplateCard({ info, selected, onPick, onOpen }: { info: TemplateInfo; selected: boolean; onPick(): void; onOpen(): void }) {
  // Thumbnail rendered with the same component as the editor, on an in-memory
  // project, only in the main store language.
  const project = useMemo(() => createProject('preview', '', { template: info.id, sourceLocale: 'en-US' }), [info.id]);
  const blank = info.id === BLANK_TEMPLATE.id;
  return (
    <button type="button" className={`template-card${selected ? ' selected' : ''}`} onClick={onPick} onDoubleClick={onOpen}>
      <LazyThumb>
        {blank ? (
          <div className="template-blank"><Icon name="plus" size={26} /></div>
        ) : (
          <Thumb project={project} locale="en-US" frameWidth={96} />
        )}
      </LazyThumb>
      <div className="template-meta">
        <strong>{t(info.name)}</strong>
        <span>{imagesLabel(project.frames.length)}</span>
      </div>
      <p>{t(info.description)}</p>
    </button>
  );
}

/** Template saved by the user: the thumbnail is the real project, with placeholder screens instead of the captures. */
function UserTemplateCard({ info, selected, onPick, onOpen, onDelete }: { info: ProjectSummary; selected: boolean; onPick(): void; onOpen(): void; onDelete(): void }) {
  const [project, setProject] = useState<Project | null>(null);
  useEffect(() => {
    let cancelled = false;
    api.getProject(info.id).then((p) => !cancelled && setProject(p), () => undefined);
    return () => {
      cancelled = true;
    };
  }, [info.id]);
  return (
    <div className="template-own">
      <button type="button" className={`template-card${selected ? ' selected' : ''}`} onClick={onPick} onDoubleClick={onOpen}>
        <LazyThumb>
          {project && <Thumb project={project} locale={project.sourceLocale} frameWidth={Math.round((96 * 2868 * FORMATS[project.format].width) / (1320 * FORMATS[project.format].height))} />}
        </LazyThumb>
        <div className="template-meta">
          <strong>{info.name}</strong>
          <span>{imagesLabel(info.frames)}</span>
        </div>
        <p>{t('Saved from one of your projects · {format}', { format: FORMATS[info.format] ? t(FORMATS[info.format].label) : info.format })}</p>
      </button>
      <IconButton icon="trash" label={t('Delete this template')} danger onClick={onDelete} />
    </div>
  );
}

export function NewProject({ onClose, onCreated }: { onClose(): void; onCreated(id: string): void }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [template, setTemplate] = useState<string>(TEMPLATES[0].id);
  const [name, setName] = useState('');
  const [format, setFormat] = useState('iphone-6.9');
  const [source, setSource] = useState('en-US');
  const [extra, setExtra] = useState<string[]>(['it']);
  const [busy, setBusy] = useState(false);
  const [own, setOwn] = useState<ProjectSummary[]>([]);
  const loadOwn = () => api.listProjects().then((list) => setOwn(list.filter((p) => p.template)), () => undefined);
  useEffect(() => void loadOwn(), []);
  const ownChosen = template.startsWith(USER_TEMPLATE_PREFIX) ? own.find((tpl) => USER_TEMPLATE_PREFIX + tpl.id === template) : undefined;
  const chosen = ownChosen ?? [BLANK_TEMPLATE, ...TEMPLATES].find((tpl) => tpl.id === template) ?? TEMPLATES[0];
  // The name of a user's own template belongs to the user; the built-in ones have a translation.
  const chosenName = ownChosen ? ownChosen.name : t(chosen.name);
  const pickOwn = (tpl: ProjectSummary) => {
    setTemplate(USER_TEMPLATE_PREFIX + tpl.id);
    // A user's own template brings its format and languages: they remain the initial suggestion.
    setFormat(tpl.format);
    setSource(tpl.sourceLocale);
    setExtra(tpl.locales.filter((l) => l !== tpl.sourceLocale));
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  // Language names in the interface language.
  const locales = KNOWN_LOCALES.map((l) => localeInfo(l.code));

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const p = await api.createProject({ name: name.trim() || t('New project'), format, sourceLocale: source, locales: extra.filter((l) => l !== source), template, lang: getLang() });
      onCreated(p.id);
    } catch (err) {
      toast((err as Error).message, 'error');
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="wizard">
        <header className="wizard-head">
          <div>
            <span className="wizard-step">{t('Step {step} of 2', { step })}</span>
            <h2>{step === 1 ? t('Where do you want to start?') : t('Project details')}</h2>
          </div>
          <IconButton icon="close" label={t('Close (Esc)')} onClick={onClose} />
        </header>

        {step === 1 ? (
          <>
            <div className="wizard-body">
              {own.length > 0 && (
                <>
                  <h3 className="template-title">{t('Your templates')}</h3>
                  <div className="template-grid">
                    {own.map((tpl) => (
                      <UserTemplateCard
                        key={tpl.id}
                        info={tpl}
                        selected={USER_TEMPLATE_PREFIX + tpl.id === template}
                        onPick={() => pickOwn(tpl)}
                        onOpen={() => { pickOwn(tpl); setStep(2); }}
                        onDelete={async () => {
                          if (!confirm(t('Delete the template "{name}"? Projects already created from it won’t change.', { name: tpl.name }))) return;
                          await api.deleteProject(tpl.id).catch((e: Error) => toast(e.message, 'error'));
                          if (USER_TEMPLATE_PREFIX + tpl.id === template) setTemplate(TEMPLATES[0].id);
                          void loadOwn();
                        }}
                      />
                    ))}
                  </div>
                  <h3 className="template-title">{t('Ready-made templates')}</h3>
                </>
              )}
              <div className="template-grid">
                {[BLANK_TEMPLATE, ...TEMPLATES].map((tpl) => (
                  <TemplateCard key={tpl.id} info={tpl} selected={tpl.id === template} onPick={() => setTemplate(tpl.id)} onOpen={() => { setTemplate(tpl.id); setStep(2); }} />
                ))}
              </div>
            </div>
            <footer className="wizard-foot">
              <span className="hint">{t('Templates use placeholder screens: your captures replace them. Everything stays editable. To save your own: in the editor, with nothing selected, “Save as template”.')}</span>
              <button type="button" className="btn primary" onClick={() => setStep(2)}>{t('Continue with “{name}”', { name: chosenName })}</button>
            </footer>
          </>
        ) : (
          <form onSubmit={create} className="wizard-form">
            <div className="wizard-body details">
              <label>{t('Name')}<input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('App name')} autoFocus /></label>
              <label>{t('Format')}
                <select value={format} disabled={!!ownChosen} onChange={(e) => setFormat(e.target.value)}>
                  {Object.values(FORMATS).map((f) => <option key={f.id} value={f.id}>{t(f.label)} · {f.width}×{f.height}</option>)}
                </select>
                {ownChosen && <span className="hint">{t('The format comes from the template: positions are saved in pixels.')}</span>}
              </label>
              <label>{t('Source language')}
                <select value={source} onChange={(e) => setSource(e.target.value)}>
                  {locales.map((l) => <option key={l.code} value={l.code}>{l.flag} {l.name} ({l.code})</option>)}
                </select>
              </label>
              <label>{t('Other languages')}
                <select multiple size={6} value={extra} onChange={(e) => setExtra(Array.from(e.target.selectedOptions, (o) => o.value))}>
                  {locales.filter((l) => l.code !== source).map((l) => <option key={l.code} value={l.code}>{l.flag} {l.name} ({l.code})</option>)}
                </select>
                <span className="hint">{t('⌘-click to choose more than one. You can add more later.')}</span>
              </label>
            </div>
            <footer className="wizard-foot">
              <button type="button" className="btn" onClick={() => setStep(1)}><Icon name="left" /> {t('Template: {name}', { name: chosenName })}</button>
              <button type="submit" className="btn primary" disabled={busy}>{busy ? t('Creating…') : t('Create project')}</button>
            </footer>
          </form>
        )}
      </div>
    </div>
  );
}
