// Page without interface, loaded by Chromium for checks, preview and export.

import { useEffect, useRef, useState } from 'react';
import type { TextMeasure } from '../shared/checks.ts';
import { localeInfo, type Project } from '../shared/model.ts';
import { TEMPLATES, createProject } from '../shared/template.ts';
import { api } from './api.ts';
import { Composition } from './Composition.tsx';
import { fitAll, measureTexts, waitForAssets } from './measure.ts';
import { FrameCrop, PreviewStrip, ThumbStrip } from './PreviewStrip.tsx';

declare global {
  interface Window {
    __studio?: { ready: boolean; error?: string; measures: TextMeasure[] };
  }
}

export function RenderPage({ params }: { params: URLSearchParams }) {
  return params.get('render') === 'templates' ? <TemplateSheet params={params} /> : <ProjectPage params={params} />;
}

/** Catalog of the built-in templates for agents: the English text and placeholder screens, as in "New project". */
function TemplateSheet({ params }: { params: URLSearchParams }) {
  const ref = useRef<HTMLDivElement>(null);
  const fw = Number(params.get('fw') ?? 130);
  const columns = Number(params.get('columns') ?? 2);
  const [projects] = useState(() => (params.get('ids') ?? '').split(',').filter((id) => TEMPLATES.some((t) => t.id === id)).map((id) => createProject(id, id, { template: id, format: params.get('format') ?? undefined })));
  useEffect(() => {
    document.body.classList.add('render-body');
    const root = ref.current!;
    void waitForAssets(root).then(() => {
      fitAll(root);
      requestAnimationFrame(() => (window.__studio = { ready: true, measures: [] }));
    });
  }, []);
  return (
    <div ref={ref} style={{ display: 'inline-block' }}>
      <div id="preview-root" style={{ display: 'inline-grid', gridTemplateColumns: `repeat(${columns}, max-content)`, gap: '24px 36px', padding: 24, background: '#f5f5f7' }}>
        {projects.map((p) => (
          <div key={p.id}>
            <div style={{ font: '700 20px system-ui', color: '#1d1d1f', marginBottom: 8 }}>{p.id}</div>
            <ThumbStrip project={p} locale={p.sourceLocale} frameWidth={fw} gap={Math.round(fw * 0.045)} radius={fw * 0.09} mock />
          </div>
        ))}
      </div>
    </div>
  );
}

function ProjectPage({ params }: { params: URLSearchParams }) {
  const [project, setProject] = useState<Project | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const mode = params.get('render');
  const locale = params.get('locale') ?? '';

  useEffect(() => {
    document.body.classList.add('render-body');
    api.getProject(params.get('project') ?? '').then(setProject, (e: Error) => {
      window.__studio = { ready: true, error: e.message, measures: [] };
    });
  }, [params]);

  useEffect(() => {
    if (!project || !ref.current) return;
    const root = ref.current;
    void waitForAssets(root).then(() => {
      // The fitted font size depends on the fonts: it is computed again when they are ready.
      fitAll(root);
      requestAnimationFrame(() => {
        const comp = root.querySelector<HTMLElement>('[data-comp]');
        window.__studio = { ready: true, measures: mode === 'canvas' && comp ? measureTexts(comp, 1) : [] };
      });
    });
  }, [project, mode]);

  if (!project) return null;
  if (mode === 'sheet') {
    // Sheet for agents: one row per language, the chosen images side by side, with the label.
    const locales = (params.get('locales') ?? locale).split(',').filter((l) => project.locales.includes(l));
    const frames = params.get('frames') ? params.get('frames')!.split(',').map(Number).filter((i) => i >= 0 && i < project.frames.length) : project.frames.map((_, i) => i);
    const fw = Number(params.get('fw') ?? 280);
    const gap = Number(params.get('gap') ?? 16);
    const labels = params.get('labels') !== '0';
    return (
      <div ref={ref} style={{ display: 'inline-block' }}>
        <div id="preview-root" style={{ display: 'inline-flex', flexDirection: 'column', gap: 20, padding: 24, background: params.get('bg') ?? '#f5f5f7', fontFamily: 'system-ui, sans-serif' }}>
          {locales.map((l) => (
            <div key={l}>
              {labels && <div style={{ font: '600 15px system-ui', color: '#1d1d1f', marginBottom: 8 }}>{localeInfo(l).flag} {localeInfo(l, 'en').name} · {l}{l === project.sourceLocale ? ' · source' : ''}</div>}
              <div style={{ display: 'flex', gap }}>
                {frames.map((i) => (
                  <div key={i}>
                    <FrameCrop project={project} locale={l} index={i} width={fw} radius={fw * 0.07} mock={params.get('draft') === '1'} />
                    {labels && frames.length > 1 && <div style={{ font: '500 12px system-ui', color: '#6e6e73', marginTop: 4 }}>{i + 1} · {project.frames[i].name}</div>}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (mode === 'thumb') {
    // Thumbnail for "Your projects": transparent background, a single clipped composition.
    const fw = Number(params.get('fw') ?? 140);
    return (
      <div ref={ref} style={{ display: 'inline-block' }}>
        <div id="preview-root" style={{ display: 'inline-block' }}>
          <ThumbStrip project={project} locale={locale} frameWidth={fw} gap={Math.round(fw * 0.045)} radius={fw * 0.09} mock={params.get('draft') === '1'} />
        </div>
      </div>
    );
  }
  if (mode === 'preview') {
    return (
      <div ref={ref} style={{ display: 'inline-block' }}>
        <div id="preview-root" style={{ display: 'inline-block', padding: 24, background: '#f5f5f7' }}>
          <PreviewStrip project={project} locale={locale} frameWidth={Number(params.get('fw') ?? 280)} gap={Number(params.get('gap') ?? 16)} />
        </div>
      </div>
    );
  }
  return (
    <div ref={ref}>
      <Composition project={project} locale={locale} />
    </div>
  );
}
