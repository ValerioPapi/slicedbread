import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { isLang, setLang } from '../shared/i18n.ts';
import { App } from './App.tsx';
import { initLang } from './i18n.ts';
import { RenderPage } from './RenderPage.tsx';
import './styles.css';

const params = new URLSearchParams(location.search);
const root = createRoot(document.getElementById('root')!);
if (params.has('render')) {
  // The page that draws the exports and the previews for agents stays in English,
  // unless ?lang= is given: so the exports do not depend on the browser.
  const lang = params.get('lang');
  setLang(isLang(lang) ? lang : 'en');
  root.render(<RenderPage params={params} />);
} else {
  initLang();
  root.render(<StrictMode><App /></StrictMode>);
}
