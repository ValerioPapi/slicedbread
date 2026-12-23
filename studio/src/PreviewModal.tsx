// Preview as in the store: images separated by an adjustable gap, and a thumbnail
// of the search results. The gap here does not change the PNGs.

import { CSSProperties, useEffect, useState } from 'react';
import { t } from '../shared/i18n.ts';
import { Project, STORE_GAP, formatOf, localeInfo } from '../shared/model.ts';
import { FrameCrop, PreviewStrip } from './PreviewStrip.tsx';
import { IconButton, Segmented } from './ui.tsx';

export function PreviewModal({ project, locale, setLocale, onClose }: { project: Project; locale: string; setLocale(l: string): void; onClose(): void }) {
  const [view, setView] = useState<'page' | 'search' | 'single'>('page');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [single, setSingle] = useState(0);
  const fmt = formatOf(project);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (view === 'single' && e.key === 'ArrowRight') setSingle((s) => Math.min(project.frames.length - 1, s + 1));
      if (view === 'single' && e.key === 'ArrowLeft') setSingle((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose, view, project.frames.length]);

  const pageWidth = 250;
  // Starts from the project's compensated gap, scaled to the preview; without
  // compensation it still shows the real store gap.
  const [gap, setGap] = useState(() => Math.round(((project.cropGap || STORE_GAP) * pageWidth) / fmt.width));
  const searchWidth = Math.floor((358 - 2 * 8) / 3);
  const singleHeight = Math.min(window.innerHeight - 220, 760);
  const singleWidth = (singleHeight * fmt.width) / fmt.height;
  const index = Math.min(single, project.frames.length - 1);

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`preview-modal theme-${theme}`}>
        <header className="preview-bar">
          <strong>{t('Preview')}</strong>
          <Segmented<'page' | 'search' | 'single'> value={view} onChange={setView} options={[{ value: 'page', label: t('Product page') }, { value: 'search', label: t('Search results') }, { value: 'single', label: t('Single image') }]} />
          <select value={locale} onChange={(e) => setLocale(e.target.value)}>
            {project.locales.map((l) => <option key={l} value={l}>{localeInfo(l).flag} {localeInfo(l).name}</option>)}
          </select>
          {view === 'page' && (
            <label className="gap-control" title={t('Gap the store shows between images. It varies between views: try a few.')}>
              {t('Gap')}
              <input type="range" min={0} max={48} value={gap} style={{ '--p': `${(gap / 48) * 100}%` } as CSSProperties} onChange={(e) => setGap(Number(e.target.value))} />
              <span>{gap}px</span>
            </label>
          )}
          <span className="spacer" />
          <Segmented<'light' | 'dark'> value={theme} onChange={setTheme} options={[{ value: 'light', label: t('Light') }, { value: 'dark', label: t('Dark') }]} />
          <IconButton icon="close" label={t('Close (Esc)')} onClick={onClose} />
        </header>

        <div className="preview-body">
          {view === 'page' && (
            <div className="store-page">
              <div className="store-head">
                <div className="store-icon" />
                <div>
                  <div className="store-title">{project.name}</div>
                  <div className="store-sub">{t('App subtitle')}</div>
                  <div className="store-get">{t('Get')}</div>
                </div>
              </div>
              <div className="store-scroll">
                <PreviewStrip project={project} locale={locale} frameWidth={pageWidth} gap={gap} radius={pageWidth * 0.075} />
              </div>
              <p className="preview-note">
                {t('Gap at 0 = images join as in the composition. The real gap depends on the store view; if an element spanning two images looks broken, adjust “Compensated gap” in the project.')}
              </p>
            </div>
          )}

          {view === 'search' && (
            <div className="search-card">
              <div className="store-head small">
                <div className="store-icon" />
                <div className="grow">
                  <div className="store-title">{project.name}</div>
                  <div className="store-sub">{t('App subtitle')}</div>
                </div>
                <div className="store-get">{t('Get')}</div>
              </div>
              <PreviewStrip project={project} locale={locale} frameWidth={searchWidth} gap={8} radius={10} count={3} />
              <p className="preview-note">{t('Search results show the first three images at this size: titles must work on their own.')}</p>
            </div>
          )}

          {view === 'single' && (
            <div className="single-view">
              <IconButton icon="left" label={t('Previous')} disabled={index === 0} onClick={() => setSingle(index - 1)} />
              <div>
                <FrameCrop project={project} locale={locale} index={index} width={singleWidth} radius={singleWidth * 0.06} />
                <div className="single-caption">{index + 1} / {project.frames.length} · {project.frames[index].name} · {fmt.width}×{fmt.height}</div>
              </div>
              <IconButton icon="chevron" label={t('Next')} disabled={index === project.frames.length - 1} onClick={() => setSingle(index + 1)} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
