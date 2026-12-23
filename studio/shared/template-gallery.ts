// Starting templates based on the structure of real App Store screenshot sets
// (position of the phones, titles, lifted pieces, awards), with their own colors,
// fonts and texts. Each template has four images and uses the two captures "list"
// and "detail".

import { Fill, Project, TextHighlight } from './model.ts';
import {
  AVENIR, BLACK, Build, CASLON, CONDENSED, DIDOT, FUTURA, HELVETICA, HOEFLER, IOWAN, MONO, PIECE, Piece, ROUNDED, SANS, SERIF, builder, frames, merge, numbered,
} from './template-kit.ts';
import type { TemplateInfo } from './template.ts';


export const GALLERY: TemplateInfo[] = [
  { id: 'nocturne', name: 'Nocturne', description: 'Dark teal and coral: laurel with the headline stat, phone tilted across the first two, highlighted word, card popping out of the screen' },
  { id: 'lagoon', name: 'Lagoon', description: 'Blue band across the first two: feature list with icons, two laurels, three-quarter phone; then a screen taken apart into pieces' },
  { id: 'ruby', name: 'Ruby', description: 'Deep red and gold: big word above the title, three accolades in a column, lens and boxes popping out of the phone' },
  { id: 'tomato', name: 'Tomato', description: 'Tomato red and cream: tilted sticker title, phone from the top, scattered cards, button wider than the phone' },
  { id: 'paper', name: 'Paper', description: 'Warm white and black: big titles, dark labels over the screen, last image just a list' },
  { id: 'forest', name: 'Forest', description: 'Alternating forest green and cream: giant number, staggered labels, review card without a phone' },
  { id: 'cloud', name: 'Cloud', description: 'Pastel with clouds and serif titles: 3D phone, three numbered steps, box popping out to the side' },
  { id: 'terracotta', name: 'Terracotta', description: 'Terracotta and sand, left-aligned serif titles: phone straddling the first two, rotated card' },
  { id: 'ice', name: 'Ice', description: 'Monochrome ice blue: icons inside the titles, phones from the top and bottom in the same image' },
  { id: 'ember', name: 'Ember', description: 'Ember night and amber: hexagon badge, fade over the bottom of the phone with laurel, widgets as pieces' },
  { id: 'velvet', name: 'Velvet', description: 'Midnight blue and serif titles: stickers around the phone, phone from the top, three phones fanned out' },
  { id: 'sunflower', name: 'Sunflower', description: 'Butter to yellow: big left-aligned title, rotated phones, then title and subtitle above phones cropped at the bottom' },
];

/**
 * Template texts that state a fact: awards, user numbers, ratings, press names,
 * reviews, invented app names. As long as they stay as in the template, the final
 * export is blocked (text-placeholder).
 */
export const CLAIMS: Record<string, string[]> = {
  nocturne: ['tag_1', 'press_label', 'press_1', 'press_2', 'press_3', 'title_2'],
  lagoon: ['title_2', 'award_1', 'award_2'],
  ruby: ['badge_big_1', 'badge_big_2', 'badge_small_3', 'badge_big_3'],
  tomato: ['count_1', 'title_3'],
  paper: ['rank_1', 'rank_label_1'],
  forest: ['logo_1', 'big_1', 'pill_1a', 'pill_1b', 'award_1', 'sub_2', 'quote_3', 'note_3'],
  cloud: ['logo_1'],
  terracotta: ['logo_1', 'rating_1', 'rating_label_1'],
  ice: ['logo_1'],
  ember: ['badge_text_1', 'count_1', 'quote_2', 'who_2', 'aotd_3'],
};

const pill = (W: number, color: string, pad = 0.03, radius = 0.03): TextHighlight => ({ color, padX: Math.round(W * pad), padY: Math.round(W * pad * 0.4), radius: Math.round(W * radius) });
const radialGlow = (color: string): Fill => ({ type: 'radial', stops: [{ color, pos: 0 }, { color: `${color}00`, pos: 100 }] });
const fit = { autoFit: true };
/** Warnings the template causes on purpose (same texts across languages, planned overlaps). */
const accept = (project: Project, code: string, ids: string[]) => {
  project.acceptedIssues = [...(project.acceptedIssues ?? []), ...ids.map((id) => `${code}:${id}`)];
};

export const galleryBuilders: Record<string, Build> = {
  // Reference: focus music. A single dark background, keyword on a colored box, huge
  // tilted phone across the first two images.
  nocturne(project: Project) {
    const b = builder(project);
    const { W } = b;
    project.frames = frames(['Top spot', 'Community', 'Tools', 'Modes']);
    project.background = { type: 'linear', angle: 160, stops: [{ color: '#06161b', pos: 0 }, { color: '#0b2b31', pos: 55 }, { color: '#12403f', pos: 100 }] };
    const coral = '#ff5b3a';
    const title = { fontFamily: AVENIR, fontWeight: 800, letterSpacing: -2, color: '#ffffff', accentBackground: coral, lineHeight: 1.06, ...fit, minFontSize: Math.round(W * 0.08) };
    b.shape('glow_a', 'Glow', { xW: 0.9, yH: 0.32, wW: 1.4, hW: 1.4, ellipse: true, fill: radialGlow('#1f8a7a'), opacity: 0.55 });
    b.shape('glow_b', 'Glow', { xW: 2.0, yH: 0.4, wW: 1.2, hW: 1.2, ellipse: true, fill: radialGlow(coral), opacity: 0.28 });
    b.shape('glow_c', 'Glow', { xW: 3.0, yH: 0.4, wW: 1.2, hW: 1.2, ellipse: true, fill: radialGlow('#1f8a7a'), opacity: 0.5 });
    // Image 1: laurel with the top ranking, phone that slides into the second one.
    b.graphic('wreath_1', 'Laurel', 'laurel-wreath', { xW: 0.1, yH: 0.03, wW: 0.8, color: '#ffffffb3' });
    b.text('tag_1', 'Label 1', 0, { fontFamily: AVENIR, fontWeight: 700, letterSpacing: 3, color: coral, xW: 0.25, wW: 0.5, yH: 0.068, hH: 0.03, sizeW: 0.036 });
    b.text('title_1', 'Title 1', 0, { ...title, xW: 0.24, wW: 0.52, yH: 0.1, hH: 0.1, sizeW: 0.085 });
    b.phone('phone_1', 'Tilted phone', 'list', { centerW: 0.98, yH: 0.3, wW: 0.95, rotation: -24, tiltX: 12, tiltY: 20 });
    b.text('press_label', 'Featured in', 0, { fontFamily: MONO, fontWeight: 700, letterSpacing: 2, color: '#ffffff99', align: 'left', xW: 0.07, wW: 0.5, yH: 0.7, hH: 0.025, sizeW: 0.03 });
    b.text('press_1', 'Publication 1', 0, { fontFamily: DIDOT, fontWeight: 700, italic: true, letterSpacing: -1, align: 'left', xW: 0.07, wW: 0.4, yH: 0.735, hH: 0.055, sizeW: 0.075 });
    b.text('press_2', 'Publication 2', 0, { fontFamily: BLACK, fontWeight: 900, letterSpacing: -1, align: 'left', xW: 0.07, wW: 0.4, yH: 0.805, hH: 0.05, sizeW: 0.062 });
    b.text('press_3', 'Publication 3', 0, { fontFamily: SERIF, fontWeight: 700, letterSpacing: -1, align: 'left', xW: 0.07, wW: 0.4, yH: 0.87, hH: 0.055, sizeW: 0.072 });
    // Image 2: two cards floating next to the phone.
    b.text('title_2', 'Title 2', 1, { ...title, yH: 0.05, hH: 0.16, sizeW: 0.1 });
    b.cutout('card_2a', 'Back card', 'list', PIECE.listCard(0), { centerW: 1.62, yH: 0.3, wW: 0.66, rotation: 8, shadow: ['#00000080', 0.06, 0.03] });
    b.cutout('card_2b', 'Front card', 'list', PIECE.listCard(1), { centerW: 1.56, yH: 0.53, wW: 0.68, rotation: -5, shadow: ['#00000080', 0.06, 0.03] });
    // Images 3 and 4: straight phone, cut at the bottom; in the fourth a card comes out of the screen.
    b.text('title_3', 'Title 3', 2, { ...title, yH: 0.05, hH: 0.16, sizeW: 0.1 });
    b.phone('phone_3', 'Phone 3', 'detail', { centerW: 2.5, yH: 0.27, wW: 0.8 });
    b.text('title_4', 'Title 4', 3, { ...title, yH: 0.05, hH: 0.16, sizeW: 0.1 });
    b.phone('phone_4', 'Phone 4', 'list', { centerW: 3.5, yH: 0.27, wW: 0.8 });
    b.lift('card_4', 'Lifted card', 'phone_4', PIECE.listCard(1), { scale: 1.16, rotate: -4 });
    project.elements = b.elements;
    accept(project, 'text-untranslated', ['press_2']);
    return merge(
      { en: { tag_1: '#1 APP FOR', press_label: 'FEATURED IN', press_1: 'The Ledger', press_2: 'PIXELWIRE', press_3: 'Northside' },
        it: { tag_1: 'N.1 PER', press_label: 'NE PARLANO', press_1: 'Il Taccuino', press_2: 'PIXELWIRE', press_3: 'Nordest' } },
      numbered('title',
        ['Outdoor\nPlanning', 'Join *1.5M+*\ntop planners', 'Ready in *minutes*\nwith smart tools', 'A mode for\nevery *trip*'],
        ['Gite\nall’aperto', 'Unisciti a\n*1,5 milioni*', 'Pronto in\n*pochi minuti*', 'Un modo per\nogni *gita*']),
    );
  },

  // Reference: food step counter. The first two images share a colored band and a
  // three-quarter phone; the third takes the screen apart.
  lagoon(project: Project) {
    const b = builder(project);
    const { W } = b;
    project.frames = frames(['Promise', 'Accolades', 'In pieces', 'Every day']);
    project.background = { type: 'solid', color: '#edf3fb' };
    const navy = '#0e1b3d';
    b.band('band', 'Blue band', 0, 2, { yH: 0, hH: 1, fill: { type: 'linear', angle: 115, stops: [{ color: '#0b8fa8', pos: 0 }, { color: '#1f6fd6', pos: 60 }, { color: '#3f47d8', pos: 100 }] } });
    const white = { color: '#ffffff', fontFamily: AVENIR, fontWeight: 800, letterSpacing: -2 };
    // Image 1
    b.text('title_1', 'Title 1', 0, { ...white, ...fit, minFontSize: Math.round(W * 0.075), align: 'left', valign: 'top', yH: 0.045, hH: 0.12, sizeW: 0.09, lineHeight: 1.04 });
    b.text('sub_1', 'Subtitle 1', 0, { ...white, fontWeight: 500, letterSpacing: 0, align: 'left', valign: 'top', yH: 0.165, hH: 0.1, sizeW: 0.046, lineHeight: 1.2 });
    const icons = [':pin:', ':sun:', ':chart:', ':bell:', ':heart:'];
    icons.forEach((_, i) => {
      const y = 0.48 + i * 0.085;
      b.shape(`dot_${i + 1}`, `Circle ${i + 1}`, { xW: 0.07, yH: y, wW: 0.13, hW: 0.13, ellipse: true, fill: '#ffffff', shadow: ['#0e1b3d33', 0.03, 0.01] });
      b.text(`icon_${i + 1}`, `Icon ${i + 1}`, 0, { color: navy, fontWeight: 600, xW: 0.07, wW: 0.13, yH: y + 0.005, hH: 0.05, sizeW: 0.062, letterSpacing: 0 });
      b.text(`feat_${i + 1}`, `Feature ${i + 1}`, 0, { color: '#ffffff', fontFamily: AVENIR, fontWeight: 600, letterSpacing: 0, align: 'left', xW: 0.24, wW: 0.42, yH: y + 0.008, hH: 0.045, sizeW: 0.052 });
    });
    b.phone('phone_1', 'Three-quarter phone', 'list', { centerW: 1.0, yH: 0.31, wW: 0.96, tiltX: 6, tiltY: -32 });
    // Image 2
    b.text('title_2', 'Title 2', 1, { ...white, ...fit, minFontSize: Math.round(W * 0.075), yH: 0.045, hH: 0.12, sizeW: 0.092 });
    for (const [k, cx] of [[1, 1.28], [2, 1.72]] as const) {
      b.graphic(`laurel_${k}a`, `Branch ${k}`, 'laurel-branch', { xW: cx - 0.21, yH: 0.175, wW: 0.075, color: '#ffffff' });
      b.graphic(`laurel_${k}b`, `Branch ${k}`, 'laurel-branch', { xW: cx + 0.135, yH: 0.175, wW: 0.075, color: '#ffffff', flipX: true });
      b.text(`award_${k}`, `Accolade ${k}`, 1, { ...white, fontWeight: 700, letterSpacing: 0, xW: cx - 1 - 0.13, wW: 0.26, yH: 0.18, hH: 0.06, sizeW: 0.044, lineHeight: 1.12 });
    }
    b.shape('callout', 'Speech bubble', { xW: 1.07, yH: 0.76, wW: 0.86, hH: 0.115, radiusW: 0.035, fill: '#ffffff', shadow: ['#0e1b3d40', 0.04, 0.015] });
    b.text('callout_2', 'Bubble text', 1, { color: navy, fontFamily: AVENIR, fontWeight: 500, letterSpacing: 0, align: 'left', xW: 0.12, wW: 0.76, yH: 0.77, hH: 0.095, sizeW: 0.042, lineHeight: 1.25 });
    // Image 3: the screen taken apart into floating pieces.
    const ink = { color: navy, fontFamily: AVENIR, fontWeight: 800, letterSpacing: -2, ...fit, minFontSize: Math.round(W * 0.075) };
    b.text('title_3', 'Title 3', 2, { ...ink, yH: 0.045, hH: 0.07, sizeW: 0.092 });
    b.cutout('hero_3', 'Photo', 'detail', PIECE.hero, { centerW: 2.5, yH: 0.14, wW: 0.88, rotation: -2, stroke: ['#ffffff', 0.012], shadow: ['#0e1b3d40', 0.05, 0.02] });
    [0, 1, 2].forEach((i) => b.cutout(`tile_3${'abc'[i]}`, `Tile ${i + 1}`, 'list', PIECE.tile(i, i === 1 ? 'mid' : 'right'), { centerW: 2.2 + i * 0.3, yH: 0.365, wW: 0.27, rotation: [-4, 3, -2][i], stroke: ['#ffffff', 0.008], shadow: ['#0e1b3d33', 0.04, 0.015] }));
    b.cutout('card_3', 'Card', 'list', PIECE.listCard(1), { centerW: 2.5, yH: 0.5, wW: 0.86, rotation: 2, shadow: ['#0e1b3d33', 0.05, 0.02] });
    b.cutout('button_3', 'Button', 'detail', PIECE.button, { centerW: 2.5, yH: 0.79, wW: 0.88, shadow: ['#0e1b3d40', 0.04, 0.015] });
    // Image 4: a piece wider than the phone.
    b.text('title_4', 'Title 4', 3, { ...ink, yH: 0.045, hH: 0.07, sizeW: 0.092 });
    b.phone('phone_4', 'Phone 4', 'detail', { centerW: 3.5, yH: 0.2, wW: 0.76 });
    b.lift('hero_4', 'Lifted photo', 'phone_4', PIECE.hero, { scale: 1.2 });
    project.elements = b.elements;
    accept(project, 'text-over-screen', ['callout_2']);
    accept(project, 'text-untranslated', icons.map((_, i) => `icon_${i + 1}`));
    return merge(
      { en: { sub_1: 'Routes, weather and huts\nin one place, ready\nwhenever you are', callout_2: 'Welcome! Save a trail with one tap,\nadd notes and photos, then\ntap Start when you’re ready.' },
        it: { sub_1: 'Percorsi, meteo e rifugi\nin un solo posto, pronti\nquando lo sei tu', callout_2: 'Benvenuto! Salva un percorso con\nun tocco, aggiungi note e foto\ne premi Parti quando vuoi.' } },
      numbered('icon', icons, icons),
      numbered('feat', ['Maps', 'Weather', 'Stats', 'Alerts', 'Favorites'], ['Mappe', 'Meteo', 'Statistiche', 'Avvisi', 'Preferiti']),
      numbered('award', ['50K+\nreviews', 'Loved by\nhikers'], ['50K+\nrecensioni', 'Amata dagli\nutenti']),
      numbered('title',
        ['Plan smarter.\nHike happier.', '2M+ trips\nplanned', 'Just snap it', 'Track with ease'],
        ['Pianifica meglio.\nCammina felice.', 'Oltre 2 milioni\ndi gite', 'Basta un tocco', 'Tutto sotto controllo']),
    );
  },

  // Reference: coin identification. Huge word above a quieter title, three awards in
  // a column, then pieces that come out of the phone.
  ruby(project: Project) {
    const b = builder(project);
    const { W } = b;
    project.frames = frames(['Accolades', 'Close up', 'The stat', 'Collections']);
    project.background = { type: 'solid', color: '#3a0a14' };
    const gold = '#ffc65a';
    for (let i = 0; i < 4; i++) b.shape(`glow_${i + 1}`, `Glow ${i + 1}`, { xW: i - 0.35, yH: 0.08, wW: 1.7, hW: 1.7, ellipse: true, fill: radialGlow('#b3344a'), opacity: 0.85 });
    const word = { fontFamily: FUTURA, fontWeight: 700, letterSpacing: -1, color: gold, lineHeight: 1, ...fit, minFontSize: Math.round(W * 0.11) };
    const line = { fontFamily: AVENIR, fontWeight: 500, letterSpacing: -1, color: '#ffffff', lineHeight: 1, ...fit, minFontSize: Math.round(W * 0.06) };
    for (let i = 0; i < 4; i++) {
      b.text(`word_${i + 1}`, `Word ${i + 1}`, i, { ...word, yH: 0.035, hH: 0.075, sizeW: 0.15 });
      b.text(`title_${i + 1}`, `Title ${i + 1}`, i, { ...line, yH: 0.12, hH: 0.05, sizeW: 0.085 });
    }
    // Image 1: three awards between laurel branches.
    for (let k = 0; k < 3; k++) {
      const y = 0.25 + k * 0.165;
      b.graphic(`badge_${k + 1}a`, `Branch ${k + 1}`, 'laurel-branch', { xW: 0.04, yH: y, wW: 0.085, color: gold });
      b.graphic(`badge_${k + 1}b`, `Branch ${k + 1}`, 'laurel-branch', { xW: 0.44, yH: y, wW: 0.085, color: gold, flipX: true });
      b.text(`badge_small_${k + 1}`, `Accolade ${k + 1}`, 0, { fontFamily: AVENIR, fontWeight: 700, letterSpacing: 0, color: '#ffffff', xW: 0.12, wW: 0.33, yH: y + 0.006, hH: 0.025, sizeW: 0.031 });
      b.text(`badge_big_${k + 1}`, `Number ${k + 1}`, 0, { fontFamily: AVENIR, fontWeight: 800, letterSpacing: -1, color: '#ffffff', xW: 0.12, wW: 0.33, yH: y + 0.038, hH: 0.042, sizeW: 0.075 });
    }
    b.graphic('stars_1', 'Stars', 'stars', { xW: 0.18, yH: 0.665, wW: 0.21, color: gold });
    b.phone('phone_1', 'Tilted phone', 'list', { centerW: 0.8, yH: 0.3, wW: 0.8, rotation: 12, tiltY: -16 });
    // Image 2: magnifier on the photo of the detail screen.
    b.phone('phone_2', 'Phone 2', 'detail', { centerW: 1.42, yH: 0.27, wW: 0.82, rotation: -9 });
    b.lens('lens_2', 'Lens', 'detail', { centerW: 1.68, yH: 0.48, wW: 0.54, focusX: 0.62, focusY: 0.22, zoom: 2.1, stroke: [gold, 0.012] });
    // Images 3 and 4: pieces that come out of the screen.
    b.phone('phone_3', 'Phone 3', 'detail', { centerW: 2.5, yH: 0.25, wW: 0.8 });
    b.lift('hero_3', 'Lifted photo', 'phone_3', PIECE.hero, { scale: 1.18, rotate: -4 });
    b.phone('phone_4', 'Phone 4', 'list', { centerW: 3.42, yH: 0.25, wW: 0.8 });
    b.lift('card_4', 'Lifted card', 'phone_4', PIECE.listCard(1), { scale: 0.9, rotate: 5, dxW: 0.2 });
    project.elements = b.elements;
    accept(project, 'text-untranslated', ['word_2', 'badge_big_1', 'badge_big_2', 'badge_big_3']);
    return merge(
      numbered('word', ['TRAIL', 'ZOOM', 'GET', 'CREATE'], ['SENTIERI', 'ZOOM', 'OGNI', 'CREA']),
      numbered('title', ['FINDER', 'INTO EVERY PATH', 'TRAIL DETAIL', 'COLLECTIONS'], ['DA SCOPRIRE', 'SU OGNI TAPPA', 'DETTAGLIO', 'RACCOLTE']),
      numbered('badge_small', ['TRUSTED BY', 'TRAILS', 'USERS’ CHOICE'], ['SCELTA DA', 'PERCORSI', 'SCELTA UTENTI']),
      numbered('badge_big', ['1M+', '50K+', '2026'], ['1M+', '50K+', '2026']),
    );
  },

  // Reference: guided experiences for couples. Tilted sticker title, phone coming
  // down from the top, cards scattered as on a table.
  tomato(project: Project) {
    const b = builder(project);
    const { W } = b;
    project.frames = frames(['Sticker', 'From top', 'Categories', 'Get started']);
    project.background = { type: 'solid', color: '#fff4e6' };
    const ink = '#22163a', tomato = '#f0432a';
    b.band('band', 'Tomato background', 0, 1, { yH: 0, hH: 1, fill: { type: 'linear', angle: 170, stops: [{ color: '#ff5f3a', pos: 0 }, { color: '#e3351c', pos: 100 }] } });
    // Image 1
    b.graphic('wreath_1', 'Laurel', 'laurel-wreath', { xW: 0.14, yH: 0.04, wW: 0.72, color: '#ffffff' });
    b.text('approved_1', 'Above the number', 0, { fontFamily: AVENIR, fontWeight: 600, letterSpacing: 0, xW: 0.28, wW: 0.44, yH: 0.072, hH: 0.028, sizeW: 0.04 });
    b.text('count_1', 'Number', 0, { fontFamily: AVENIR, fontWeight: 800, letterSpacing: -2, xW: 0.25, wW: 0.5, yH: 0.104, hH: 0.048, sizeW: 0.072, ...fit, minFontSize: Math.round(W * 0.055) });
    b.text('who_1', 'Below the number', 0, { fontFamily: AVENIR, fontWeight: 700, letterSpacing: 0, xW: 0.28, wW: 0.44, yH: 0.156, hH: 0.032, sizeW: 0.048, ...fit, minFontSize: Math.round(W * 0.036) });
    b.graphic('stars_1', 'Stars', 'stars', { xW: 0.36, yH: 0.218, wW: 0.28, color: '#ffffff' });
    b.cutout('card_1', 'Card', 'list', PIECE.listCard(0), { centerW: 0.5, yH: 0.31, wW: 0.8, rotation: 6, shadow: ['#5a0e0066', 0.06, 0.03] });
    const sticker = { fontFamily: BLACK, fontWeight: 900, italic: true, letterSpacing: -1, color: ink, align: 'left' as const, rotation: -7, highlight: pill(W, '#ffffff', 0.025, 0.012), lineHeight: 1 };
    b.text('sticker_1', 'Sticker 1', 0, { ...sticker, xW: 0.07, wW: 0.88, yH: 0.64, hH: 0.07, sizeW: 0.09 });
    b.text('sticker_2', 'Sticker 2', 0, { ...sticker, xW: 0.3, wW: 0.6, yH: 0.722, hH: 0.07, sizeW: 0.09 });
    b.text('sticker_3', 'Sticker 3', 0, { ...sticker, xW: 0.08, wW: 0.88, yH: 0.805, hH: 0.085, sizeW: 0.11, ...fit, minFontSize: Math.round(W * 0.08) });
    // Image 2: phone coming down from the top, title below.
    const title = { fontFamily: AVENIR, fontWeight: 800, letterSpacing: -2.5, color: ink, accentColor: tomato, lineHeight: 1.04, ...fit, minFontSize: Math.round(W * 0.075) };
    b.phone('phone_2', 'Phone from above', 'list', { centerW: 1.5, yH: -0.33, wW: 0.82 });
    b.text('title_2', 'Title 2', 1, { ...title, yH: 0.62, hH: 0.25, sizeW: 0.1 });
    // Image 3: pill label and scattered cards.
    b.text('title_3', 'Title 3', 2, { fontFamily: AVENIR, fontWeight: 800, letterSpacing: -1.5, color: '#ffffff', highlight: pill(W, tomato, 0.05, 0.07), yH: 0.05, hH: 0.065, sizeW: 0.09 });
    const scatter: [string, Piece, number, number, number, number][] = [
      ['card_3a', PIECE.listCard(0), 2.36, 0.15, 0.62, -5],
      ['tile_3a', PIECE.tile(2), 2.76, 0.35, 0.32, 6],
      ['card_3b', PIECE.listCard(1), 2.42, 0.5, 0.64, 3],
      ['tile_3b', PIECE.tile(2, 'mid'), 2.27, 0.75, 0.32, -7],
      ['tile_3c', PIECE.tile(1, 'mid'), 2.74, 0.74, 0.32, 5],
    ];
    scatter.forEach(([id, piece, cx, y, w, rot], i) => b.cutout(id, `Piece ${i + 1}`, 'list', piece, { centerW: cx, yH: y, wW: w, rotation: rot, stroke: ['#ffffff', 0.008], shadow: ['#22163a33', 0.04, 0.02] }));
    // Image 4: button wider than the phone.
    b.text('title_4', 'Title 4', 3, { ...title, yH: 0.035, hH: 0.2, sizeW: 0.095 });
    b.phone('phone_4', 'Phone 4', 'detail', { centerW: 3.5, yH: 0.25, wW: 0.78 });
    b.lift('button_4', 'Lifted button', 'phone_4', PIECE.button, { scale: 1.3 });
    project.elements = b.elements;
    accept(project, 'text-overlap', ['sticker_2', 'sticker_3']);
    return merge(
      { en: { approved_1: 'Loved by', count_1: '+400,000', who_1: 'hikers', sticker_1: 'GUIDED TRIPS', sticker_2: 'FOR', sticker_3: 'EXPLORERS' },
        it: { approved_1: 'Amata da', count_1: '+400.000', who_1: 'escursionisti', sticker_1: 'GITE GUIDATE', sticker_2: 'PER', sticker_3: 'ESPLORATORI' } },
      numbered('title',
        ['', '30-minute\n*guided*\nwalks', '+10 categories', 'Plan your\n*best summer*\nin one month'],
        ['', 'Passeggiate\n*guidate*\nda 30 minuti', '+10 categorie', 'L’estate\n*più bella*\nin un mese']),
    );
  },

  // Reference: AI notes. White, large black titles, dark labels over the screen, the
  // last image is a list.
  paper(project: Project) {
    const b = builder(project);
    const { W } = b;
    project.frames = frames(['First', 'Track', 'Summaries', 'For everything']);
    project.background = { type: 'solid', color: '#f7f6f2' };
    const ink = '#141414', warm = '#ff6a3d';
    const title = { fontFamily: AVENIR, fontWeight: 800, letterSpacing: -2.5, color: ink, lineHeight: 1.04, ...fit, minFontSize: Math.round(W * 0.08) };
    for (let i = 0; i < 4; i++) b.text(`title_${i + 1}`, `Title ${i + 1}`, i, { ...title, yH: 0.05, hH: 0.15, sizeW: 0.105 });
    // Image 1
    b.graphic('wreath_1', 'Laurel', 'laurel-wreath', { xW: 0.2, yH: 0.215, wW: 0.6, color: '#a3a19b' });
    b.text('rank_1', 'Rank', 0, { fontFamily: AVENIR, fontWeight: 800, letterSpacing: -2, color: ink, xW: 0.32, wW: 0.36, yH: 0.232, hH: 0.06, sizeW: 0.1 });
    b.text('rank_label_1', 'Category', 0, { fontFamily: AVENIR, fontWeight: 500, letterSpacing: 0, color: '#55534e', xW: 0.3, wW: 0.4, yH: 0.297, hH: 0.03, sizeW: 0.045 });
    b.phone('phone_1', 'Phone 1', 'list', { centerW: 0.5, yH: 0.39, wW: 0.66 });
    // Images 2 and 3
    b.phone('phone_2', 'Phone 2', 'detail', { centerW: 1.5, yH: 0.25, wW: 0.7 });
    b.phone('phone_3', 'Phone 3', 'detail', { centerW: 2.5, yH: 0.25, wW: 0.7 });
    const tag = { fontFamily: AVENIR, fontWeight: 700, letterSpacing: -0.5, color: '#ffffff', align: 'left' as const, highlight: pill(W, ink, 0.032, 0.03), sizeW: 0.06, hH: 0.04 };
    b.text('tag_3a', 'Label 1', 2, { ...tag, xW: 0.07, wW: 0.8, yH: 0.5 });
    b.text('tag_3b', 'Label 2', 2, { ...tag, xW: 0.36, wW: 0.6, yH: 0.6 });
    b.text('tag_3c', 'Label 3', 2, { ...tag, xW: 0.1, wW: 0.8, yH: 0.7 });
    // Image 4: list only.
    b.text('list_4', 'List', 3, { fontFamily: AVENIR, fontWeight: 600, letterSpacing: -0.5, color: ink, accentColor: warm, align: 'left', valign: 'top', xW: 0.1, wW: 0.86, yH: 0.24, hH: 0.7, sizeW: 0.068, lineHeight: 1.62 });
    project.elements = b.elements;
    accept(project, 'text-over-screen', ['tag_3a', 'tag_3b', 'tag_3c']);
    const list = (items: string[]) => items.map((t) => `*:check:* ${t}`).join('\n');
    return merge(
      { en: { rank_1: '#1', rank_label_1: 'Trail planner', tag_3a: ':chart: Elevation profile', tag_3b: ':pin: Key stops', tag_3c: ':check: Packing list',
          list_4: list(['Day hikes', 'Hut-to-hut treks', 'Family walks', 'Trail running', 'Via ferrata', 'Snowshoe tours', 'Photo spots', 'Lake loops', 'Sunrise climbs', 'Weekend getaways']) },
        it: { rank_1: 'N.1', rank_label_1: 'Per le gite', tag_3a: ':chart: Profilo altimetrico', tag_3b: ':pin: Tappe chiave', tag_3c: ':check: Cosa portare',
          list_4: list(['Gite di un giorno', 'Trekking fra rifugi', 'Passeggiate in famiglia', 'Corsa in montagna', 'Vie ferrate', 'Ciaspolate', 'Punti panoramici', 'Giri dei laghi', 'Albe in quota', 'Fine settimana']) } },
      numbered('title',
        ['Never plan\nalone again', 'Record\nevery step', 'Smart\nsummaries', 'Made for\nevery trip'],
        ['Mai più gite\nimprovvisate', 'Registra\nogni passo', 'Riassunti\nintelligenti', 'Fatta per\nogni gita']),
    );
  },

  // Reference: personal finance. Alternating dark and light backgrounds, giant
  // figure, staggered labels, card with a review and no phone.
  forest(project: Project) {
    const b = builder(project);
    const { W } = b;
    project.frames = frames(['Number', 'Promise', 'Review', 'Control']);
    project.background = { type: 'solid', color: '#f3efe4' };
    const forest = '#143c2e', cream = '#f3efe4', salmon = '#ff8466';
    b.band('dark_1', 'Dark background 1', 0, 1, { yH: 0, hH: 1, fill: forest });
    b.band('dark_3', 'Dark background 3', 2, 1, { yH: 0, hH: 1, fill: forest });
    const left = { align: 'left' as const, xW: 0.07, wW: 0.86 };
    // Image 1
    b.text('logo_1', 'Brand', 0, { ...left, wW: 0.6, fontFamily: ROUNDED, fontWeight: 700, letterSpacing: -1, color: forest, highlight: pill(W, cream, 0.035, 0.05), yH: 0.04, hH: 0.06, sizeW: 0.08 });
    b.text('sub_1', 'Subtitle 1', 0, { ...left, fontFamily: HELVETICA, fontWeight: 500, letterSpacing: -0.5, color: cream, yH: 0.135, hH: 0.075, sizeW: 0.046, lineHeight: 1.2 });
    b.text('lead_1', 'Before the number', 0, { ...left, fontFamily: HELVETICA, fontWeight: 700, letterSpacing: -2, color: cream, yH: 0.265, hH: 0.05, sizeW: 0.09 });
    b.text('big_1', 'Number', 0, { ...left, wW: 0.9, fontFamily: HELVETICA, fontWeight: 800, letterSpacing: -10, color: salmon, yH: 0.322, hH: 0.13, sizeW: 0.26, lineHeight: 1 });
    const tag = { fontFamily: HELVETICA, fontWeight: 600, letterSpacing: -0.5, color: forest, align: 'left' as const, sizeW: 0.052, hH: 0.04 };
    b.text('pill_1a', 'Label 1', 0, { ...tag, highlight: pill(W, cream, 0.035, 0.035), xW: 0.07, wW: 0.7, yH: 0.49 });
    b.text('pill_1b', 'Label 2', 0, { ...tag, highlight: pill(W, salmon, 0.035, 0.035), xW: 0.24, wW: 0.5, yH: 0.555 });
    b.shape('award_box', 'Award box', { xW: 0.07, yH: 0.76, wW: 0.86, hH: 0.13, radiusW: 0.04, fill: '#0c2b20' });
    b.graphic('award_a', 'Branch', 'laurel-branch', { xW: 0.13, yH: 0.782, wW: 0.075, color: cream });
    b.graphic('award_b', 'Branch', 'laurel-branch', { xW: 0.795, yH: 0.782, wW: 0.075, color: cream, flipX: true });
    b.text('award_1', 'Award', 0, { fontFamily: HELVETICA, fontWeight: 600, letterSpacing: -0.5, color: cream, xW: 0.22, wW: 0.56, yH: 0.785, hH: 0.08, sizeW: 0.05, lineHeight: 1.2 });
    b.phone('phone_1', 'Straddling phone', 'list', { centerW: 1.42, yH: 0.3, wW: 0.94, rotation: -26, tiltY: 10 });
    // Image 2
    const title = { fontFamily: HELVETICA, fontWeight: 800, letterSpacing: -3.5, lineHeight: 1, accentItalic: true, ...fit, minFontSize: Math.round(W * 0.08) };
    b.text('title_2', 'Title 2', 1, { ...title, color: forest, yH: 0.05, hH: 0.15, sizeW: 0.11 });
    b.text('sub_2', 'Subtitle 2', 1, { fontFamily: HELVETICA, fontWeight: 600, letterSpacing: -1, color: forest, accentColor: '#e0603f', yH: 0.2, hH: 0.04, sizeW: 0.055 });
    // Image 3: card and review, no phone.
    b.text('title_3', 'Title 3', 2, { ...title, color: cream, accentColor: salmon, yH: 0.05, hH: 0.15, sizeW: 0.11 });
    b.text('sub_3', 'Subtitle 3', 2, { fontFamily: HELVETICA, fontWeight: 500, letterSpacing: -0.5, color: cream, accentItalic: true, yH: 0.2, hH: 0.04, sizeW: 0.052 });
    b.cutout('card_3', 'Card', 'list', PIECE.listCard(0), { centerW: 2.5, yH: 0.28, wW: 0.86, shadow: ['#00000066', 0.05, 0.02] });
    b.graphic('stars_3', 'Stars', 'stars', { xW: 2.3, yH: 0.6, wW: 0.4, color: salmon });
    b.text('quote_3', 'Review', 2, { fontFamily: HELVETICA, fontWeight: 600, letterSpacing: -1, color: cream, yH: 0.64, hH: 0.13, sizeW: 0.058, lineHeight: 1.12 });
    b.text('note_3', 'Source', 2, { fontFamily: HELVETICA, fontWeight: 400, letterSpacing: 0, color: '#f3efe4b3', yH: 0.785, hH: 0.025, sizeW: 0.032 });
    // Image 4
    b.text('title_4', 'Title 4', 3, { ...title, color: '#c94a2a', yH: 0.05, hH: 0.09, sizeW: 0.11 });
    b.text('sub_4', 'Subtitle 4', 3, { fontFamily: HELVETICA, fontWeight: 500, letterSpacing: -1, color: forest, accentItalic: true, yH: 0.14, hH: 0.04, sizeW: 0.058 });
    b.phone('phone_4', 'Phone 4', 'detail', { centerW: 3.5, yH: 0.24, wW: 0.8 });
    project.elements = b.elements;
    accept(project, 'text-untranslated', ['logo_1']);
    return {
      en: {
        logo_1: 'altura', sub_1: 'The planner standing between\nyou and a wasted weekend.', lead_1: 'Save up to', big_1: '$250', pill_1a: 'No sign-up fees', pill_1b: 'No ads',
        award_1: 'Rated 4.9\nby 50K hikers', title_2: 'Plans meet\n*maps*', sub_2: 'Join *8M+* hikers', title_3: '*Walk at*\nyour pace', sub_3: '( *without* a coach )',
        quote_3: '“Thanks to this app I finally\nplan my weekends”', note_3: 'Sample review', title_4: 'Budget', sub_4: 'without feeling *restricted*',
      },
      it: {
        logo_1: 'altura', sub_1: 'Il pianificatore fra te\ne un fine settimana sprecato.', lead_1: 'Risparmia fino a', big_1: '250 €', pill_1a: 'Nessun costo', pill_1b: 'Niente pubblicità',
        award_1: 'Voto 4,9 da\n50.000 utenti', title_2: 'I piani\nincontrano le *mappe*', sub_2: 'Con *8 milioni* di escursionisti', title_3: '*Cammina*\ncon il tuo passo', sub_3: '( *senza* allenatore )',
        quote_3: '“Grazie a questa app\norganizzo i miei weekend”', note_3: 'Recensione di esempio', title_4: 'Spese', sub_4: 'senza sentirti *a dieta*',
      },
    };
  },

  // Reference: travel eSIM. Pastels and clouds, serif titles, 3D phone that slides
  // into the second image, three numbered steps.
  cloud(project: Project) {
    const b = builder(project);
    const { W } = b;
    project.frames = frames(['Brand', 'Three steps', 'Feature', 'Together']);
    project.background = { type: 'linear', angle: 100, stops: [{ color: '#fdeee6', pos: 0 }, { color: '#f3eaf7', pos: 50 }, { color: '#e6eefc', pos: 100 }] };
    const ink = '#2b2a35', soft = '#55535f';
    const cloud: Fill = { type: 'linear', angle: 180, stops: [{ color: '#ffffff', pos: 0 }, { color: '#f6d9e6', pos: 70 }, { color: '#d9e4fb', pos: 100 }] };
    b.shape('cloud_1', 'Cloud 1', { kind: 'blob', amount: 0.5, xW: 0.6, yH: 0.1, wW: 0.55, hW: 0.24, fill: cloud, blurW: 0.008, opacity: 0.95 });
    b.shape('cloud_2', 'Cloud 2', { kind: 'blob', amount: 0.55, xW: 1.15, yH: 0.04, wW: 0.62, hW: 0.22, fill: cloud, blurW: 0.008, opacity: 0.9 });
    b.shape('cloud_3', 'Cloud 3', { kind: 'blob', amount: 0.5, xW: 1.78, yH: 0.72, wW: 0.6, hW: 0.22, fill: cloud, blurW: 0.008, opacity: 0.95 });
    const serifPlain = { fontFamily: HOEFLER, fontWeight: 400, letterSpacing: -2, color: ink, lineHeight: 1.04 };
    const serif = { ...serifPlain, ...fit, minFontSize: Math.round(W * 0.08) };
    const sub = { fontFamily: SANS, fontWeight: 400, letterSpacing: -0.3, color: soft, lineHeight: 1.3 };
    // Image 1
    b.text('logo_1', 'Brand', 0, { fontFamily: AVENIR, fontWeight: 700, letterSpacing: -1, color: ink, align: 'left', xW: 0.07, wW: 0.6, yH: 0.035, hH: 0.04, sizeW: 0.06 });
    b.phone('phone_1', '3D phone', 'list', { centerW: 0.82, yH: 0.08, wW: 0.76, tiltX: 30, tiltY: 28, rotation: -22, bezel: 'silver' });
    b.text('title_1', 'Title 1', 0, { ...serif, align: 'left', valign: 'bottom', xW: 0.07, wW: 0.86, yH: 0.7, hH: 0.14, sizeW: 0.105 });
    b.text('sub_1', 'Subtitle 1', 0, { ...sub, align: 'left', xW: 0.07, wW: 0.86, yH: 0.85, hH: 0.035, sizeW: 0.048 });
    // Image 2: three steps, the cards end at the right edge.
    b.text('title_2', 'Title 2', 1, { ...serif, yH: 0.1, hH: 0.14, sizeW: 0.105 });
    for (let k = 0; k < 3; k++) {
      const y = 0.36 + k * 0.105;
      b.shape(`step_${k + 1}`, `Step ${k + 1}`, { xW: 1.2, yH: y, wW: 0.8, hH: 0.082, radiusW: 0.035, fill: '#ffffffc7', shadow: ['#2b2a3514', 0.03, 0.01] });
      b.text(`num_${k + 1}`, `Number ${k + 1}`, 1, { ...serifPlain, align: 'left', xW: 0.27, wW: 0.1, yH: y + 0.012, hH: 0.058, sizeW: 0.075 });
      b.text(`step_label_${k + 1}`, `Step ${k + 1}`, 1, { fontFamily: AVENIR, fontWeight: 500, letterSpacing: -0.5, color: ink, align: 'left', xW: 0.39, wW: 0.58, yH: y + 0.02, hH: 0.042, sizeW: 0.054 });
    }
    // Image 3: a box comes out of the phone towards the left.
    b.text('title_3', 'Title 3', 2, { ...serif, yH: 0.055, hH: 0.07, sizeW: 0.105 });
    b.text('sub_3', 'Subtitle 3', 2, { ...sub, yH: 0.135, hH: 0.07, sizeW: 0.048 });
    b.phone('phone_3', 'Phone 3', 'list', { centerW: 2.5, yH: 0.3, wW: 0.76, bezel: 'silver' });
    b.lift('tile_3', 'Lifted tile', 'phone_3', PIECE.tile(0), { scale: 1.9, dxW: 0.09, dyH: 0.02, rotate: 6 });
    // Image 4
    b.text('title_4', 'Title 4', 3, { ...serif, yH: 0.055, hH: 0.07, sizeW: 0.105 });
    b.text('sub_4', 'Subtitle 4', 3, { ...sub, yH: 0.135, hH: 0.07, sizeW: 0.048 });
    b.phone('phone_4', 'Phone 4', 'detail', { centerW: 3.5, yH: 0.3, wW: 0.76, bezel: 'silver' });
    project.elements = b.elements;
    accept(project, 'text-untranslated', ['logo_1', 'num_1', 'num_2', 'num_3']);
    return merge(
      { en: { logo_1: ':sparkle: Waypoint', sub_1: 'Maps, weather and huts, anywhere.', sub_3: 'Walk without worrying\nabout the signal.', sub_4: 'Share routes and meet up\nwherever you are.' },
        it: { logo_1: ':sparkle: Waypoint', sub_1: 'Mappe, meteo e rifugi, ovunque.', sub_3: 'Cammina senza pensare\nal segnale.', sub_4: 'Condividi i percorsi e\nritrovatevi ovunque.' } },
      numbered('num', ['1', '2', '3'], ['1', '2', '3']),
      numbered('step_label', ['Sign up', 'Pick a trail', 'You’re off!'], ['Iscriviti', 'Scegli il percorso', 'Si parte!']),
      numbered('title',
        ['The global\ntrail plan', 'Ready in\nthree steps', 'Offline maps', 'Hike together'],
        ['Il piano per\nogni sentiero', 'Pronto in\ntre passi', 'Mappe offline', 'Insieme in gita']),
    );
  },

  // Reference: cycle and seasons. Serif titles on the left, phone across the first
  // two images, rotated card that comes out of the screen.
  terracotta(project: Project) {
    const b = builder(project);
    const { W } = b;
    project.frames = frames(['Brand', 'Seasons', 'The moment', 'What to bring']);
    project.background = { type: 'solid', color: '#f5e9da' };
    const ink = '#3b2216', clay = '#c0502c';
    b.band('band', 'Terracotta background', 0, 2, { yH: 0, hH: 1, fill: { type: 'linear', angle: 160, stops: [{ color: '#c95a33', pos: 0 }, { color: '#a63d22', pos: 100 }] } });
    b.shape('sun_1', 'Sun', { xW: -0.35, yH: 0.42, wW: 1.2, hW: 1.2, ellipse: true, fill: radialGlow('#ffcf9a'), opacity: 0.55 });
    const serifPlain = { fontFamily: IOWAN, fontWeight: 700, letterSpacing: -2.5, lineHeight: 1.04, align: 'left' as const, valign: 'top' as const, xW: 0.07, wW: 0.88 };
    const serif = { ...serifPlain, ...fit, minFontSize: Math.round(W * 0.08) };
    // Image 1
    b.text('logo_1', 'Brand', 0, { fontFamily: ROUNDED, fontWeight: 700, letterSpacing: -1, color: '#ffffff', align: 'left', xW: 0.07, wW: 0.6, yH: 0.04, hH: 0.06, sizeW: 0.095 });
    b.text('title_1', 'Title 1', 0, { ...serif, color: '#ffffff', yH: 0.125, hH: 0.15, sizeW: 0.105 });
    b.graphic('wreath_1', 'Laurel', 'laurel-wreath', { xW: 0.07, yH: 0.82, wW: 0.38, color: '#ffd9ae' });
    b.text('rating_1', 'Rating', 0, { fontFamily: AVENIR, fontWeight: 800, letterSpacing: -1, color: '#ffffff', xW: 0.13, wW: 0.26, yH: 0.832, hH: 0.035, sizeW: 0.058 });
    b.text('rating_label_1', 'Below the rating', 0, { fontFamily: AVENIR, fontWeight: 600, letterSpacing: 0, color: '#ffffff', xW: 0.11, wW: 0.3, yH: 0.869, hH: 0.02, sizeW: 0.028 });
    b.phone('phone_1', 'Straddling phone', 'list', { centerW: 1.12, yH: 0.31, wW: 0.88 });
    // Image 2
    b.text('title_2', 'Title 2', 1, { ...serif, color: '#ffffff', yH: 0.05, hH: 0.21, sizeW: 0.095 });
    // Image 3
    b.text('title_3', 'Title 3', 2, { ...serif, color: ink, yH: 0.05, hH: 0.21, sizeW: 0.105 });
    b.graphic('heart_3', 'Heart', 'heart', { xW: 2.8, yH: 0.205, wW: 0.085, color: clay, rotation: 14 });
    b.phone('phone_3', 'Phone 3', 'detail', { centerW: 2.5, yH: 0.33, wW: 0.82 });
    // Image 4
    b.text('title_4', 'Title 4', 3, { ...serif, color: ink, yH: 0.05, hH: 0.15, sizeW: 0.105 });
    b.text('sub_4', 'Subtitle 4', 3, { ...serifPlain, color: '#6b4a3a', fontWeight: 400, letterSpacing: -1, yH: 0.2, hH: 0.07, sizeW: 0.055, lineHeight: 1.15 });
    b.phone('phone_4', 'Phone 4', 'list', { centerW: 3.5, yH: 0.34, wW: 0.82 });
    b.lift('card_4', 'Lifted card', 'phone_4', PIECE.listCard(1), { scale: 1.12, rotate: -8, dxW: 0.06 });
    project.elements = b.elements;
    accept(project, 'text-untranslated', ['logo_1']);
    return merge(
      { en: { logo_1: ':sun: soleo', rating_1: '4.9 :star:', rating_label_1: 'Average rating', sub_4: 'Every season needs\ndifferent gear' },
        it: { logo_1: ':sun: soleo', rating_1: '4,9 :star:', rating_label_1: 'Voto medio', sub_4: 'Ogni stagione vuole\nla sua attrezzatura' } },
      numbered('title',
        ['Your trips,\nyour rhythm.', 'Hiking,\nreimagined as\nfour seasons', 'Know exactly\nwhen to\nset off', 'Pack light,\nwalk far'],
        ['Le tue gite,\nil tuo ritmo.', 'Camminare\nnelle quattro\nstagioni', 'Sapere\nesattamente\nquando partire', 'Zaino leggero,\npasso lungo']),
    );
  },

  // Reference: work shifts. A single color, icons inside the titles, one phone coming
  // down from the top and one rising from the bottom in the same image.
  ice(project: Project) {
    const b = builder(project);
    const { W } = b;
    project.frames = frames(['Brand', 'Simple', 'Hours', 'Fast']);
    project.background = { type: 'solid', color: '#e5eef5' };
    const ink = '#14283b';
    const title = { fontFamily: AVENIR, fontWeight: 800, letterSpacing: -2, color: ink, lineHeight: 1.08, ...fit, minFontSize: Math.round(W * 0.07) };
    // Image 1
    b.text('logo_1', 'Brand', 0, { fontFamily: AVENIR, fontWeight: 800, italic: true, letterSpacing: -3, color: ink, yH: 0.035, hH: 0.06, sizeW: 0.1 });
    b.graphic('wreath_1', 'Laurel', 'laurel-wreath', { xW: 0.12, yH: 0.11, wW: 0.76, color: ink });
    b.text('motto_1', 'Tagline', 0, { fontFamily: AVENIR, fontWeight: 700, letterSpacing: -1, color: ink, xW: 0.27, wW: 0.46, yH: 0.158, hH: 0.07, sizeW: 0.054, lineHeight: 1.1 });
    b.text('tags_1', 'Keywords', 0, { fontFamily: AVENIR, fontWeight: 500, letterSpacing: 0, color: ink, xW: 0.25, wW: 0.5, yH: 0.232, hH: 0.025, sizeW: 0.032 });
    b.text('title_1', 'Title 1', 0, { ...title, yH: 0.33, hH: 0.11, sizeW: 0.085 });
    b.phone('phone_1', 'Phone 1', 'list', { centerW: 0.5, yH: 0.5, wW: 0.84 });
    // Image 2: phone from the top, title in the middle, phone from the bottom.
    b.phone('phone_2a', 'Phone from above', 'list', { centerW: 1.5, yH: -0.46, wW: 0.84 });
    b.text('title_2', 'Title 2', 1, { ...title, yH: 0.42, hH: 0.11, sizeW: 0.085 });
    b.phone('phone_2b', 'Phone from below', 'detail', { centerW: 1.5, yH: 0.6, wW: 0.84 });
    // Images 3 and 4
    b.text('title_3', 'Title 3', 2, { ...title, yH: 0.05, hH: 0.11, sizeW: 0.085 });
    b.phone('phone_3', 'Phone 3', 'detail', { centerW: 2.5, yH: 0.22, wW: 0.82 });
    b.text('title_4', 'Title 4', 3, { ...title, yH: 0.05, hH: 0.11, sizeW: 0.085 });
    b.phone('phone_4', 'Phone 4', 'list', { centerW: 3.5, yH: 0.22, wW: 0.82 });
    project.elements = b.elements;
    accept(project, 'text-untranslated', ['logo_1']);
    return merge(
      { en: { logo_1: 'routa', motto_1: 'Trips, organized', tags_1: 'Plan · Track · Share' },
        it: { logo_1: 'routa', motto_1: 'Gite in ordine', tags_1: 'Pianifica · Segui · Condividi' } },
      numbered('title',
        ['Your trips :calendar: and\nmaps :pin: in one view', 'Clean and simple\ntrip :calendar: plans', 'Track distance\nand :clock: hours', 'Add a trip\nin :bolt: seconds'],
        ['Gite :calendar: e mappe :pin:\nin un colpo d’occhio', 'Programmi :calendar:\nchiari e semplici', 'Distanze\ne :clock: ore', 'Una gita\nin :bolt: un attimo']),
    );
  },

  // Reference: moon phases. Badge that rests on the phone; the bottom of the phone
  // fades into the page color, with laurel and figures on top.
  ember(project: Project) {
    const b = builder(project);
    const { W } = b;
    project.frames = frames(['Award', 'Review', 'Widget', 'Dawn']);
    project.background = { type: 'linear', angle: 180, stops: [{ color: '#140b08', pos: 0 }, { color: '#2a120a', pos: 55 }, { color: '#5c2410', pos: 100 }] };
    const amber = '#ffb15c', dim = '#ffffffa6';
    const fade: Fill = { type: 'linear', angle: 180, stops: [{ color: '#3a160c00', pos: 0 }, { color: '#45190cf5', pos: 38 }, { color: '#5c2410', pos: 100 }] };
    const title = { fontFamily: SANS, fontWeight: 800, letterSpacing: -2.5, color: '#ffffff', lineHeight: 1.04, ...fit, minFontSize: Math.round(W * 0.08) };
    for (let i = 0; i < 4; i++) b.text(`title_${i + 1}`, `Title ${i + 1}`, i, { ...title, yH: 0.045, hH: 0.15, sizeW: 0.105 });
    // Image 1
    b.phone('phone_1', 'Phone 1', 'list', { centerW: 0.5, yH: 0.22, wW: 0.78 });
    b.shape('badge_1', 'Badge', { kind: 'polygon', points: 6, xW: 0.6, yH: 0.15, wW: 0.34, hW: 0.34, fill: '#2a120aeb', stroke: [amber, 0.005], shadow: ['#00000080', 0.04, 0.015] });
    b.text('badge_text_1', 'Badge text', 0, { fontFamily: SANS, fontWeight: 700, letterSpacing: -0.5, color: '#ffffff', xW: 0.62, wW: 0.3, yH: 0.175, hH: 0.105, sizeW: 0.045, lineHeight: 1.05 });
    b.band('fade_1', 'Fade 1', 0, 1, { yH: 0.5, hH: 0.5, fill: fade });
    b.graphic('wreath_1', 'Laurel', 'laurel-wreath', { xW: 0.18, yH: 0.705, wW: 0.64, color: amber });
    b.text('trust_1', 'Above the number', 0, { fontFamily: SANS, fontWeight: 600, letterSpacing: 0, color: '#ffffff', xW: 0.3, wW: 0.4, yH: 0.722, hH: 0.025, sizeW: 0.04 });
    b.text('count_1', 'Number', 0, { fontFamily: SANS, fontWeight: 800, letterSpacing: -2, color: '#ffffff', xW: 0.28, wW: 0.44, yH: 0.75, hH: 0.05, sizeW: 0.09 });
    b.text('who_1', 'Below the number', 0, { fontFamily: SANS, fontWeight: 600, letterSpacing: 0, color: '#ffffff', xW: 0.3, wW: 0.4, yH: 0.805, hH: 0.025, sizeW: 0.04 });
    b.text('keywords_1', 'Keywords', 0, { fontFamily: SANS, fontWeight: 500, letterSpacing: 0, color: dim, yH: 0.885, hH: 0.06, sizeW: 0.032, lineHeight: 1.35 });
    // Image 2
    b.phone('phone_2', 'Phone 2', 'detail', { centerW: 1.5, yH: 0.22, wW: 0.78 });
    b.band('fade_2', 'Fade 2', 1, 1, { yH: 0.5, hH: 0.5, fill: fade });
    b.graphic('stars_2', 'Stars', 'stars', { xW: 1.31, yH: 0.735, wW: 0.38, color: amber });
    b.text('quote_2', 'Review', 1, { fontFamily: SERIF, fontWeight: 700, letterSpacing: -1, color: '#ffffff', yH: 0.775, hH: 0.1, sizeW: 0.058, lineHeight: 1.12 });
    b.text('who_2', 'Author', 1, { fontFamily: SANS, fontWeight: 500, letterSpacing: 0, color: dim, yH: 0.885, hH: 0.025, sizeW: 0.035 });
    // Image 3: pieces as widgets.
    const shadow: [string, number, number] = ['#00000080', 0.05, 0.02];
    b.cutout('card_3', 'Card', 'list', PIECE.listCard(0), { centerW: 2.5, yH: 0.22, wW: 0.86, shadow });
    b.cutout('tile_3a', 'Tile 1', 'list', PIECE.tile(1), { centerW: 2.275, yH: 0.475, wW: 0.41, shadow });
    b.cutout('tile_3b', 'Tile 2', 'list', PIECE.tile(2, 'mid'), { centerW: 2.725, yH: 0.475, wW: 0.41, shadow });
    b.graphic('aotd_3a', 'Branch', 'laurel-branch', { xW: 2.17, yH: 0.745, wW: 0.09, color: amber });
    b.graphic('aotd_3b', 'Branch', 'laurel-branch', { xW: 2.74, yH: 0.745, wW: 0.09, color: amber, flipX: true });
    b.text('aotd_3', 'Award', 2, { fontFamily: SANS, fontWeight: 800, letterSpacing: -1, color: '#ffffff', xW: 0.28, wW: 0.44, yH: 0.752, hH: 0.07, sizeW: 0.062, lineHeight: 1.05 });
    // Image 4
    b.phone('phone_4', 'Phone 4', 'list', { centerW: 3.5, yH: 0.22, wW: 0.78 });
    b.band('fade_4', 'Fade 4', 3, 1, { yH: 0.5, hH: 0.5, fill: fade });
    b.text('keywords_4', 'Keywords', 3, { fontFamily: SANS, fontWeight: 500, letterSpacing: 0, color: dim, yH: 0.86, hH: 0.08, sizeW: 0.036, lineHeight: 1.35 });
    project.elements = b.elements;
    accept(project, 'text-over-screen', ['trust_1', 'count_1', 'who_1', 'keywords_1', 'quote_2', 'who_2', 'keywords_4', 'badge_text_1']);
    accept(project, 'text-untranslated', ['who_2']);
    return merge(
      { en: { badge_text_1: 'Hikers’\nChoice\n2026', trust_1: 'Trusted by', count_1: '100,000+', who_1: 'hikers', keywords_1: 'Maps · Weather · Huts · Offline routes\nWidgets · Live Activity · Alerts',
          quote_2: '“If you love the mountains,\nthis app is for you.”', who_2: '— Giulia R.', aotd_3: 'Top rated\noutdoors', keywords_4: 'Sunrise times · Golden hour\nViewpoints · Weather alerts' },
        it: { badge_text_1: 'Scelta\nutenti\n2026', trust_1: 'Scelta da', count_1: '100.000+', who_1: 'escursionisti', keywords_1: 'Mappe · Meteo · Rifugi · Percorsi offline\nWidget · Attività in tempo reale · Avvisi',
          quote_2: '“Se ami la montagna,\nquesta app è per te.”', who_2: '— Giulia R.', aotd_3: 'Tra le più\nvotate', keywords_4: 'Orari dell’alba · Ora dorata\nPanorami · Allerte meteo' } },
      numbered('title',
        ['Plan by\nthe sun', 'Detailed\ntrail guide', 'Widgets &\nLive Activity', 'Sunrise\ntracker'],
        ['Pianifica\ncon il sole', 'Guida\ndettagliata', 'Widget e\ntempo reale', 'Caccia\nall’alba']),
    );
  },

  // Reference: wallpapers with stickers. White serif titles, stickers around the
  // phone, phone coming down from the top, three phones fanned out.
  velvet(project: Project) {
    const b = builder(project);
    const { W } = b;
    project.frames = frames(['Stickers', 'From top', 'Fan', 'Big']);
    project.background = { type: 'linear', angle: 170, stops: [{ color: '#101633', pos: 0 }, { color: '#1d2552', pos: 100 }] };
    const serif = { fontFamily: CASLON, fontWeight: 500, letterSpacing: -2, color: '#ffffff', lineHeight: 1.02, ...fit, minFontSize: Math.round(W * 0.075) };
    // Image 1: stickers with a white border around the phone.
    b.text('title_1', 'Title 1', 0, { ...serif, yH: 0.045, hH: 0.13, sizeW: 0.095 });
    b.phone('phone_1', 'Phone 1', 'list', { centerW: 0.5, yH: 0.2, wW: 0.7, bezel: 'gold' });
    const sticker = (id: string, graphic: string, color: string, xW: number, yH: number, wW: number, rotation: number) => {
      b.graphic(`${id}_edge`, 'Sticker edge', graphic, { xW: xW - wW * 0.06, yH: yH - (wW * 0.06 * W) / b.H, wW: wW * 1.12, color: '#ffffff', rotation });
      b.graphic(id, 'Sticker', graphic, { xW, yH, wW, color, rotation });
    };
    sticker('heart_1', 'heart', '#ff4d6d', 0.05, 0.42, 0.24, -14);
    sticker('star_1', 'star', '#ffd23f', 0.72, 0.27, 0.22, 12);
    sticker('spark_1', 'sparkle', '#7fd9ff', 0.74, 0.72, 0.2, -8);
    // Image 2
    b.phone('phone_2', 'Phone from above', 'detail', { centerW: 1.5, yH: -0.24, wW: 0.8, bezel: 'gold' });
    b.text('title_2', 'Title 2', 1, { ...serif, yH: 0.72, hH: 0.14, sizeW: 0.095 });
    // Image 3: three phones fanned out.
    b.text('title_3', 'Title 3', 2, { ...serif, yH: 0.045, hH: 0.13, sizeW: 0.095 });
    b.phone('phone_3a', 'Left phone', 'list', { centerW: 2.2, yH: 0.31, wW: 0.62, rotation: -12, bezel: 'gold' });
    b.phone('phone_3c', 'Right phone', 'list', { centerW: 2.8, yH: 0.31, wW: 0.62, rotation: 12, bezel: 'gold' });
    b.phone('phone_3b', 'Middle phone', 'detail', { centerW: 2.5, yH: 0.26, wW: 0.64, bezel: 'gold' });
    // Image 4
    b.text('title_4', 'Title 4', 3, { ...serif, yH: 0.045, hH: 0.13, sizeW: 0.095 });
    b.phone('phone_4', 'Big phone', 'list', { centerW: 3.6, yH: 0.26, wW: 0.92, rotation: 16, tiltX: 8, tiltY: -16, bezel: 'gold' });
    project.elements = b.elements;
    return numbered('title',
      ['Your next trip\nstarts right here.', 'Make every\nroute yours.', 'Maps, colors\n& photos.', 'Make your photos\npop on the trail.'],
      ['La prossima gita\ninizia proprio qui.', 'Ogni percorso\ndiventa tuo.', 'Mappe, colori\ne foto.', 'Foto che\nrisaltano in vetta.']);
  },

  // Reference: podcasts. Large title on the left above a rotated phone, then title
  // and subtitle centered above phones cut at the bottom.
  sunflower(project: Project) {
    const b = builder(project);
    const { W } = b;
    project.frames = frames(['Opener', 'Rotated', 'New', 'Exclusive']);
    project.background = { type: 'linear', angle: 180, stops: [{ color: '#fffaf0', pos: 0 }, { color: '#ffe58a', pos: 45 }, { color: '#ffc83d', pos: 100 }] };
    const ink = '#201a0d';
    const title = { fontFamily: CONDENSED, fontWeight: 700, letterSpacing: -1.5, color: ink, lineHeight: 1.0, ...fit, minFontSize: Math.round(W * 0.075) };
    const sub = { fontFamily: AVENIR, fontWeight: 500, letterSpacing: -0.5, color: '#3d3420', lineHeight: 1.22 };
    // Image 1
    b.text('title_1', 'Title 1', 0, { ...title, align: 'left', valign: 'top', xW: 0.07, wW: 0.88, yH: 0.045, hH: 0.25, sizeW: 0.112 });
    b.phone('phone_1', 'Rotated phone', 'list', { centerW: 0.6, yH: 0.36, wW: 0.9, rotation: -14, tiltX: 8, tiltY: 16 });
    // Image 2
    b.text('title_2', 'Title 2', 1, { ...title, yH: 0.05, hH: 0.07, sizeW: 0.095 });
    b.text('sub_2', 'Subtitle 2', 1, { ...sub, yH: 0.125, hH: 0.07, sizeW: 0.046 });
    b.phone('phone_2', 'Rotated phone', 'detail', { centerW: 1.56, yH: 0.26, wW: 0.86, rotation: 12, tiltX: 6, tiltY: -12 });
    // Images 3 and 4
    for (const [i, scene] of [[2, 'list'], [3, 'detail']] as const) {
      b.text(`title_${i + 1}`, `Title ${i + 1}`, i, { ...title, yH: 0.05, hH: 0.07, sizeW: 0.095 });
      b.text(`sub_${i + 1}`, `Subtitle ${i + 1}`, i, { ...sub, yH: 0.125, hH: 0.07, sizeW: 0.046 });
      b.phone(`phone_${i + 1}`, `Phone ${i + 1}`, scene, { centerW: i + 0.5, yH: 0.27, wW: 0.8 });
    }
    project.elements = b.elements;
    return merge(
      numbered('title',
        ['The best place\nto plan your\nnext adventure', 'Trails you love', 'Early access', 'Exclusive routes'],
        ['Il posto migliore\nper preparare\nogni avventura', 'Sentieri da amare', 'In anteprima', 'Percorsi esclusivi']),
      numbered('sub',
        ['', 'Lakes, ridges, forests,\nhuts & more', 'Get new routes\nbefore everyone else', 'Unlock guided routes\nand bonus maps'],
        ['', 'Laghi, creste, boschi,\nrifugi e altro', 'Nuovi percorsi\nprima di tutti', 'Sblocca percorsi guidati\ne mappe extra']),
    );
  },
};
