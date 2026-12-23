// Picker for the interface language (not for the project languages).

import { LANGS, t } from '../shared/i18n.ts';
import { chooseLang, useLang } from './i18n.ts';
import { Popover } from './ui.tsx';

function Globe() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <circle cx="10" cy="10" r="7" />
      <path d="M3 10h14M10 3c2 2 2.8 4.4 2.8 7S12 15 10 17M10 3C8 5 7.2 7.4 7.2 10S8 15 10 17" />
    </svg>
  );
}

export function LangPicker({ align = 'right' }: { align?: 'left' | 'right' }) {
  const lang = useLang();
  const current = LANGS.find((l) => l.code === lang)!;
  return (
    <Popover align={align} trigger={(open, toggle) => (
      <button type="button" className="lang-btn" aria-haspopup="menu" aria-expanded={open} title={t('Interface language')} onClick={toggle}>
        <Globe /><span>{current.short}</span>
      </button>
    )}>
      {(close) => (
        <div className="menu lang-menu" role="menu">
          {LANGS.map((l) => (
            <button key={l.code} type="button" role="menuitemradio" aria-checked={l.code === lang} lang={l.code} onClick={() => { close(); chooseLang(l.code); }}>
              <span>{l.label}</span>
              {l.code === lang && (
                <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 10.5 8.5 14l7-8" /></svg>
              )}
            </button>
          ))}
        </div>
      )}
    </Popover>
  );
}
