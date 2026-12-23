// Icons to put inside a text by writing :name: (for example "Your shifts :calendar:").
// Our own line drawings, 24×24 grid, in the text color. Emoji already work on
// their own: they are written directly in the text.

export interface InlineIcon {
  id: string;
  name: string;
  /** Stroke-only SVG content, without fill. */
  body: string;
}

export const ICONS: InlineIcon[] = [
  { id: 'calendar', name: 'Calendar', body: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>' },
  { id: 'clock', name: 'Clock', body: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>' },
  { id: 'dollar', name: 'Dollar', body: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.4c-.5-1-1.5-1.7-2.8-1.7-1.6 0-2.8.8-2.8 2 0 2.9 5.6 1.5 5.6 4.4 0 1.2-1.2 2.1-2.8 2.1-1.3 0-2.4-.7-2.9-1.8M12 6v1.7M12 16.3V18"/>' },
  { id: 'euro', name: 'Euro', body: '<circle cx="12" cy="12" r="8.5"/><path d="M15.2 8.4a4 4 0 0 0-6.2 3.6 4 4 0 0 0 6.2 3.6M7.5 10.8h5M7.5 13.2h5"/>' },
  { id: 'bolt', name: 'Bolt', body: '<path d="M13 2.5 5 13.5h6.5L10.5 21.5 19 10h-6.5l.5-7.5z"/>' },
  { id: 'heart', name: 'Heart', body: '<path d="M12 20s-7.5-4.6-8.8-9.3C2.3 7.4 4.3 4.8 7.2 4.8c2 0 3.6 1.2 4.8 3 1.2-1.8 2.8-3 4.8-3 2.9 0 4.9 2.6 4 5.9C19.5 15.4 12 20 12 20z"/>' },
  { id: 'star', name: 'Star', body: '<path d="m12 3.5 2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.8l-5.4 2.9 1.2-5.9-4.4-4.1 6-.7z"/>' },
  { id: 'check', name: 'Checkmark', body: '<path d="m5 12.5 4.5 4.5L19 7.5"/>' },
  { id: 'camera', name: 'Camera', body: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8.5 7 10 4.5h4L15.5 7"/><circle cx="12" cy="13.5" r="3.5"/>' },
  { id: 'mic', name: 'Microphone', body: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>' },
  { id: 'bell', name: 'Bell', body: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15L6 16zM10 20.5a2 2 0 0 0 4 0"/>' },
  { id: 'chart', name: 'Chart', body: '<path d="M4 20.5h16M7 17v-5M12 17V7M17 17v-8"/>' },
  { id: 'lock', name: 'Lock@@icon', body: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>' },
  { id: 'sparkle', name: 'Sparkle', body: '<path d="M12 3.5 13.8 9 19.5 11 13.8 13 12 18.5 10.2 13 4.5 11 10.2 9z"/>' },
  { id: 'globe', name: 'Globe', body: '<circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="3.8" ry="8.5"/><path d="M3.5 12h17"/>' },
  { id: 'music', name: 'Music', body: '<path d="M9 17.5V5.5l10.5-2v11.5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17" cy="15" r="2.5"/>' },
  { id: 'leaf', name: 'Leaf', body: '<path d="M5.5 19C5 11 10.5 5 19.5 4.5 20 13.5 14 19 6 19.5M5.5 19l7-7"/>' },
  { id: 'sun', name: 'Sun', body: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>' },
  { id: 'moon', name: 'Moon', body: '<path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.3 6.3 0 0 0 10.1 10.1z"/>' },
  { id: 'pin', name: 'Location', body: '<path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0 1 13 0c0 5.2-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>' },
  { id: 'chat', name: 'Message', body: '<path d="M4 5.5h16v10.5H9.5L4 20V5.5z"/>' },
  { id: 'user', name: 'Person', body: '<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>' },
  { id: 'shield', name: 'Shield', body: '<path d="M12 3 19.5 6v5.5c0 4.6-3.2 8-7.5 9.5-4.3-1.5-7.5-4.9-7.5-9.5V6z"/><path d="m8.8 12 2.2 2.2 4.2-4.4"/>' },
  { id: 'play', name: 'Play', body: '<path d="M8 5.2v13.6L19 12z"/>' },
  { id: 'trophy', name: 'Trophy', body: '<path d="M8 4h8v5.5a4 4 0 0 1-8 0V4zM8 6H5.2a3 3 0 0 0 3 4.2M16 6h2.8a3 3 0 0 1-3 4.2M12 13.5V17M8.5 20.5h7M10 17h4"/>' },
  { id: 'flame', name: 'Flame', body: '<path d="M12 21a6 6 0 0 0 6-6c0-4.2-3.2-6.4-3.6-10-2.4 1.6-4.9 4.5-4.9 7.6-1-.8-1.5-1.9-1.6-3C6.7 11.1 6 13 6 15a6 6 0 0 0 6 6z"/>' },
  { id: 'book', name: 'Book', body: '<path d="M4.5 5.5a2.5 2.5 0 0 1 2.5-2.5h12.5v15.5H7a2.5 2.5 0 0 0-2.5 2.5V5.5zM4.5 18.5A2.5 2.5 0 0 1 7 16h12.5"/>' },
  { id: 'gift', name: 'Gift', body: '<rect x="4" y="9" width="16" height="11.5" rx="1.5"/><path d="M3 9h18v-.5M12 9v11.5M12 9c-1.5-3.5-5.5-4-5.5-1.5S10 9 12 9zm0 0c1.5-3.5 5.5-4 5.5-1.5S14 9 12 9z"/>' },
  { id: 'search', name: 'Search', body: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>' },
  { id: 'arrow-right', name: 'Arrow', body: '<path d="M4 12h15M13.5 6l6 6-6 6"/>' },
];

const byId = new Map(ICONS.map((i) => [i.id, i]));

export function iconById(id: string): InlineIcon | undefined {
  return byId.get(id);
}

/** Splits a text into plain parts and icons (:name: with a name from the library). */
export function iconParts(text: string): ({ text: string } | { icon: InlineIcon })[] {
  const out: ({ text: string } | { icon: InlineIcon })[] = [];
  let last = 0;
  for (const m of text.matchAll(/:([a-z][a-z-]{1,20}):/g)) {
    const icon = byId.get(m[1]);
    if (!icon) continue;
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ icon });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** The text as a person reads it: without asterisks and with the icons removed (for lists and checks). */
export function plainText(text: string): string {
  return text.replace(/\*([^*\n]+)\*/g, '$1').replace(/:([a-z][a-z-]{1,20}):/g, (m, id: string) => (byId.has(id) ? '' : m)).replace(/ {2,}/g, ' ');
}
