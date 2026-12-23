// Inspector: controls of the selected element, or of the project.

import { CSSProperties, RefObject, useEffect, useState } from 'react';
import { BACKGROUND_SOFT_SCALE, backgroundScale, backgroundTarget, fitBackground } from '../shared/background.ts';
import {
  BackgroundImage, Bezel, CutoutElement, DeviceElement, DropShadow, Element, FORMATS, Fill, GraphicElement, ImageElement, LensElement, Project, SYSTEM_FONTS, ShapeElement, ShapeKind, TextElement,
  WATCH_BANDS, WATCH_FINISHES, WATCH_MODELS, WatchModel, formatOf, frameX, hasAccent, localeInfo, shapeKindOf, watchBandColor, watchBandOf, watchFinishOf, watchModelOf,
} from '../shared/model.ts';
import { SHAPES, ShapeParam, shapeInfo, shapePath } from '../shared/shapes.ts';
import { GRAPHICS, graphicAspect } from '../shared/graphics.ts';
import { MAX_TILT } from '../shared/solid.ts';
import type { Op } from '../shared/ops.ts';
import { cutoutSource, liftCutout, sharedAnchors } from '../shared/cutout.ts';
import { t, tk } from '../shared/i18n.ts';
import { errorText } from '../shared/messages.ts';
import { RegionPicker, RegionValue } from './RegionPicker.tsx';
import { AlignMode, alignBlockOps, alignOps, distributeOps, frameBox, frameIndexOf, unionBounds } from '../shared/layout.ts';
import { api } from './api.ts';
import { CaptureStrip } from './Captures.tsx';
import { fileUrl } from './Composition.tsx';
import { ProjectStore, toast } from './store.ts';
import { ColorField, FillEditor, Icon, IconButton, NumberField, Popover, Row, Section, Segmented, Toggle, pickFile } from './ui.tsx';
import { ICONS } from '../shared/icons.ts';

export interface EditorContext {
  store: ProjectStore;
  /** The project as it appears in the language shown (see resolveForLocale). */
  project: Project;
  /** The saved project, with the tweaks per language still separate. */
  raw: Project;
  locale: string;
  /** Moves and sizes change only the language shown. */
  localLayout: boolean;
  setLocalLayout(on: boolean): void;
  /** The only selected element; null with none or more than one. */
  selectedId: string | null;
  selectedIds: string[];
  select(id: string | null): void;
  selectMany(ids: string[]): void;
  uploadCapture(scene: string, file: File, locale?: string): Promise<void>;
  simulatorCapture(scene: string, locale?: string): Promise<void>;
  removeCapture(scene: string, locale?: string): Promise<void>;
  openCaptures(): void;
  duplicate(ids: string[]): void;
  remove(ids: string[]): void;
  /** Copies the elements to the same position in the image on the right. */
  repeatRight(ids: string[]): void;
  copy(ids: string[]): void;
  paste(): void;
  canPaste: boolean;
  group(ids: string[]): void;
  ungroup(ids: string[]): void;
  /** Background image: a separate layer, with its own mode on the canvas. */
  background: {
    editing: boolean;
    edit(on: boolean): void;
    choose(file?: File): Promise<void>;
    remove(): void;
  };
}

function Geometry({ el, update }: { el: Element; update(patch: Record<string, unknown>, key: string): void }) {
  return (
    <Section title={t('Position')}>
      <div className="grid2">
        <NumberField label="X" value={el.x} onChange={(x) => update({ x }, 'geo')} />
        <NumberField label="Y" value={el.y} onChange={(y) => update({ y }, 'geo')} />
        <NumberField label={t('W')} value={el.w} min={4} onChange={(w) => update({ w }, 'geo')} />
        {el.type === 'device'
          ? <NumberField label={t('H')} value={el.h} onChange={() => undefined} />
          : <NumberField label={t('H')} value={el.h} min={4} onChange={(h) => update({ h }, 'geo')} />}
        <NumberField label="∠" value={el.rotation} suffix="°" onChange={(rotation) => update({ rotation }, 'geo')} />
        <NumberField label="%" value={Math.round(el.opacity * 100)} min={0} max={100} onChange={(o) => update({ opacity: o / 100 }, 'geo')} />
      </div>
    </Section>
  );
}

function TextPanel({ ctx, el, update, textRef }: { ctx: EditorContext; el: TextElement; update(patch: Record<string, unknown>, key: string): void; textRef: RefObject<HTMLTextAreaElement | null> }) {
  const { project, locale, store } = ctx;
  const value = project.texts[locale]?.[el.id] ?? '';
  const source = project.texts[project.sourceLocale]?.[el.id] ?? '';
  const fonts = [
    ...SYSTEM_FONTS.map((f) => ({ label: t(f.label), family: f.family })),
    ...project.fonts.map((f) => ({ label: t('{family} (uploaded)', { family: f.family }), family: `"${f.family}", system-ui, sans-serif` })),
  ];
  const info = localeInfo(locale);
  return (
    <>
      <Section title={t('Text · {flag} {lang}', { flag: info.flag, lang: info.name })}>
        <textarea
          ref={textRef}
          className="text-input"
          value={value}
          rows={3}
          placeholder={t('Write the title…')}
          onChange={(e) => store.commit([{ op: 'text.set', id: el.id, locale, text: e.target.value }], { key: `text:${el.id}:${locale}` })}
        />
        {locale !== project.sourceLocale && (
          <div className="source-text">
            <span>{t('Source ({code})', { code: project.sourceLocale })}</span>
            <p>{source || '—'}</p>
          </div>
        )}
        <div className="text-tools">
          <Popover trigger={(_, toggle) => <button type="button" className="mini-btn" onClick={toggle}>{t('Icon in text…')}</button>}>
            {(close) => (
              <div className="graphic-grid in-menu icons">
                {ICONS.map((icon) => (
                  <button key={icon.id} type="button" title={`${t(icon.name)} · :${icon.id}:`} onClick={() => {
                    close();
                    const area = textRef.current;
                    const at = area ? area.selectionStart : value.length;
                    const end = area ? area.selectionEnd : value.length;
                    store.commit([{ op: 'text.set', id: el.id, locale, text: value.slice(0, at) + `:${icon.id}:` + value.slice(end) }]);
                  }}>
                    <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: icon.body }} />
                  </button>
                ))}
              </div>
            )}
          </Popover>
        </div>
        <p className="hint">{t('The text applies to this language only. Position and style are shared. Write an icon as :name: and it takes the text color; type emoji directly.')}</p>
      </Section>
      <Section title={t('Accent')}>
        <Row label={t('Words between asterisks')} hint={t('Words written between *asterisks* get a different style: color, a box behind, italic. The asterisks don’t appear in the image.')}>
          <Toggle value={hasAccent(el)} onChange={(on) => update(on ? { accentColor: '#ffd60a' } : { accentColor: null, accentBackground: null, accentItalic: null }, 'accent')} />
        </Row>
        {hasAccent(el) && (
          <>
            <Row label={t('Color')}>
              <span className="inline-gap">
                <ColorField value={el.accentColor ?? el.color} onChange={(accentColor) => update({ accentColor }, 'accent')} />
                {el.accentColor && (el.accentBackground || el.accentItalic) && <button type="button" className="mini-btn ghost" title={t('Accented words keep the text color')} onClick={() => update({ accentColor: null }, 'accent')}>{t('Same as text')}</button>}
              </span>
            </Row>
            <Row label={t('Box')} hint={t('A colored rectangle behind the words, like a highlighter or a label.')}>
              <Toggle value={!!el.accentBackground} onChange={(on) => update({ accentBackground: on ? '#ffd60a' : null, ...(on && el.accentColor === '#ffd60a' ? { accentColor: '#111111' } : {}) }, 'accent')} />
            </Row>
            {el.accentBackground && <Row label={t('Box color')}><ColorField value={el.accentBackground} onChange={(accentBackground) => update({ accentBackground }, 'accent')} /></Row>}
            <Row label={t('Italic')}><Toggle value={!!el.accentItalic} onChange={(accentItalic) => update({ accentItalic }, 'accent')} /></Row>
            <button type="button" className="mini-btn" title={t('Select one or more words in the box above, then click')} onClick={() => {
              const area = textRef.current;
              if (!area) return;
              const a = area.selectionStart, b = area.selectionEnd;
              if (a === b) {
                toast(t('Select the words in the text box first'), 'error');
                return;
              }
              const picked = value.slice(a, b);
              // A selection that is already accented goes back to normal.
              const next = /^\*[^*]+\*$/.test(picked) ? value.slice(0, a) + picked.slice(1, -1) + value.slice(b) : value.slice(0, a) + `*${picked.replace(/\*/g, '')}*` + value.slice(b);
              store.commit([{ op: 'text.set', id: el.id, locale, text: next }]);
            }}>{t('Accent selected words')}</button>
            <p className="hint">{t('Applies to this language: in each language you choose which words to accent.')}</p>
          </>
        )}
      </Section>
      <Section title={t('Effects')}>
        <Row label={t('Italic')}><Toggle value={!!el.italic} onChange={(italic) => update({ italic }, 'italic')} /></Row>
        <Row label={t('Line background')} hint={t('A colored label behind each line that follows the text even when it wraps: the “sticker” style.')}>
          <Toggle
            value={!!el.highlight}
            onChange={(on) => update({ highlight: on ? { color: '#ffffff', padX: Math.round(el.fontSize * 0.2), padY: Math.round(el.fontSize * 0.06), radius: Math.round(el.fontSize * 0.14) } : null }, 'highlight')}
          />
        </Row>
        {el.highlight && (
          <>
            <Row label={t('Background color')}><ColorField value={el.highlight.color} onChange={(color) => update({ highlight: { ...el.highlight, color } }, 'highlight')} /></Row>
            <Row label={t('Padding ↔')}><NumberField value={el.highlight.padX} min={0} max={400} suffix="px" onChange={(padX) => update({ highlight: { ...el.highlight, padX } }, 'highlight')} /></Row>
            <Row label={t('Padding ↕')}><NumberField value={el.highlight.padY} min={0} max={400} suffix="px" onChange={(padY) => update({ highlight: { ...el.highlight, padY } }, 'highlight')} /></Row>
            <Row label={t('Corners')}><NumberField value={el.highlight.radius} min={0} max={400} suffix="px" onChange={(radius) => update({ highlight: { ...el.highlight, radius } }, 'highlight')} /></Row>
            <p className="hint">{t('With a line height close to 1 the line backgrounds touch; raise it to separate them.')}</p>
          </>
        )}
        <Row label={t('Outline')} hint={t('Edge around the letters. 0 = none.')}>
          <NumberField value={el.strokeWidth ?? 0} min={0} max={60} suffix="px" onChange={(strokeWidth) => update({ strokeWidth, strokeColor: el.strokeColor ?? '#000000' }, 'stroke')} />
        </Row>
        {!!el.strokeWidth && <Row label={t('Outline color')}><ColorField value={el.strokeColor ?? '#000000'} onChange={(strokeColor) => update({ strokeColor }, 'stroke')} /></Row>}
        <ShadowRows label={t('Shadow')} value={el.textShadow} onChange={(textShadow) => update({ textShadow }, 'shadow')} preset={{ color: '#00000059', blur: Math.round(el.fontSize * 0.25), y: Math.round(el.fontSize * 0.06) }} />
      </Section>
      <Section title={t('Fitting')}>
        <Row label={t('Shrink to fit')} hint={t('In every language the size drops just enough for the text to fit its box, but not below the minimum. Long translations stay inside without tweaks.')}>
          <Toggle value={!!el.autoFit} onChange={(autoFit) => update({ autoFit, ...(autoFit && !el.minFontSize ? { minFontSize: Math.round(el.fontSize * 0.7) } : {}) }, 'fit')} />
        </Row>
        {el.autoFit && (
          <Row label={t('Minimum size')} hint={t('The text never goes below this value: if it still doesn’t fit, the checks flag it.')}>
            <NumberField value={el.minFontSize ?? Math.round(el.fontSize * 0.6)} min={8} max={el.fontSize} suffix="px" onChange={(minFontSize) => update({ minFontSize }, 'fit')} />
          </Row>
        )}
      </Section>
      <Section title={t('Style')}>
        <Row label={t('Font')}>
          <select value={fonts.some((f) => f.family === el.fontFamily) ? el.fontFamily : ''} onChange={(e) => update({ fontFamily: e.target.value }, 'font')}>
            {!fonts.some((f) => f.family === el.fontFamily) && <option value="">{el.fontFamily}</option>}
            {fonts.map((f) => <option key={f.family} value={f.family}>{f.label}</option>)}
          </select>
        </Row>
        <Row label={t('Weight')}>
          <select value={el.fontWeight} onChange={(e) => update({ fontWeight: Number(e.target.value) }, 'font')}>
            {[[300, t('Light@@weight')], [400, t('Regular')], [500, t('Medium')], [600, t('Semibold')], [700, t('Bold')], [800, t('Heavy')], [900, t('Black@@weight')]].map(([w, l]) => <option key={w} value={w}>{l}</option>)}
          </select>
        </Row>
        <Row label={t('Size')}><NumberField value={el.fontSize} min={8} max={1200} suffix="px" onChange={(fontSize) => update({ fontSize }, 'font')} /></Row>
        <Row label={t('Color')}><ColorField value={el.color} onChange={(color) => update({ color }, 'color')} /></Row>
        <Row label={t('Align')}>
          <span className="inline-gap">
            <Segmented value={el.align} onChange={(align) => update({ align }, 'align')} options={[{ value: 'left', icon: 'alignLeft', title: t('Left') }, { value: 'center', icon: 'alignCenter', title: t('Center') }, { value: 'right', icon: 'alignRight', title: t('Right') }]} />
            <Segmented value={el.valign} onChange={(valign) => update({ valign }, 'align')} options={[{ value: 'top', icon: 'top', title: t('Top') }, { value: 'middle', icon: 'middle', title: t('Middle') }, { value: 'bottom', icon: 'bottom', title: t('Bottom') }]} />
          </span>
        </Row>
        <Row label={t('Line height')}><NumberField value={el.lineHeight} min={0.6} max={3} step={0.05} onChange={(lineHeight) => update({ lineHeight }, 'font')} /></Row>
        <Row label={t('Letter spacing')}><NumberField value={el.letterSpacing} min={-20} max={60} step={0.5} suffix="px" onChange={(letterSpacing) => update({ letterSpacing }, 'font')} /></Row>
        <Row label={t('Cross the edge')} hint={t('Let the text span two images without flagging it as cut off')}>
          <Toggle value={!!el.allowSplit} onChange={(allowSplit) => update({ allowSplit }, 'split')} />
        </Row>
      </Section>
    </>
  );
}

function DevicePanel({ ctx, el, update }: { ctx: EditorContext; el: DeviceElement; update(patch: Record<string, unknown>, key: string): void }) {
  const { project, store } = ctx;
  const [newScene, setNewScene] = useState('');
  return (
    <>
      <Section title={t('Capture')}>
        <Row label={t('Capture')} hint={t('The app screen shown in this device. It has one image per language.')}>
          <select value={el.scene} onChange={(e) => update({ scene: e.target.value }, 'scene')}>
            {!el.scene && <option value="">—</option>}
            {project.scenes.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Row>
        {el.scene && <CaptureStrip ctx={ctx} scene={el.scene} />}
        <p className="hint">{t('One image per language: click or drag a PNG onto the cell.')} <button type="button" className="link-btn" onClick={ctx.openCaptures}>{t('Open all captures')}</button></p>
        <form className="inline-form" onSubmit={(e) => {
          e.preventDefault();
          const scene = newScene.trim().toLowerCase();
          if (scene && store.commit([{ op: 'scene.add', scene }, { op: 'element.update', id: el.id, patch: { scene } }])) setNewScene('');
        }}>
          <input value={newScene} onChange={(e) => setNewScene(e.target.value)} placeholder={t('new-capture')} spellCheck={false} />
          <button type="submit" className="mini-btn" disabled={!newScene.trim()}>{t('Create capture')}</button>
        </form>
      </Section>
      <Section title={t('Device')}>
        <Row label={t('Type')}>
          <Segmented<'phone' | 'watch'>
            value={el.device ?? 'phone'}
            options={[{ value: 'phone', label: 'iPhone' }, { value: 'watch', label: 'Apple Watch' }]}
            onChange={(device) => update({ device }, 'device')}
          />
        </Row>
        {el.device === 'watch' ? (
          <>
            <Row label={t('Model')}>
              <select value={watchModelOf(el)} onChange={(e) => update({ watchModel: e.target.value, watchFinish: null }, 'model')}>
                {(Object.keys(WATCH_MODELS) as WatchModel[]).map((m) => <option key={m} value={m}>{t(WATCH_MODELS[m].label)}</option>)}
              </select>
            </Row>
            <Row label={t('Case')}>
              <select
                value={el.bezel === 'none' ? 'none' : watchFinishOf(el)}
                onChange={(e) => update(e.target.value === 'none' ? { bezel: 'none' } : { watchFinish: e.target.value, ...(el.bezel === 'none' ? { bezel: 'black' } : {}) }, 'bezel')}
              >
                {WATCH_FINISHES[watchModelOf(el)].map((f) => <option key={f.id} value={f.id}>{t(f.label)}</option>)}
                <option value="none">{t('Screen only')}</option>
              </select>
            </Row>
            {el.bezel !== 'none' && (
              <>
                <Row label={t('Band')}>
                  <select value={watchBandOf(el)} onChange={(e) => update({ band: e.target.value }, 'band')}>
                    {WATCH_BANDS.map((b) => <option key={b.id} value={b.id}>{t(b.label)}</option>)}
                  </select>
                </Row>
                {watchBandOf(el) !== 'none' && (
                  <Row label={t('Band color')}>
                    <span className="inline-gap">
                      <ColorField alpha={false} value={el.bandColor ?? watchBandColor(watchModelOf(el), watchFinishOf(el), watchBandOf(el))} onChange={(bandColor) => update({ bandColor }, 'bandColor')} />
                      {el.bandColor && <button type="button" className="mini-btn ghost" title={t('Go back to the color matched to the case')} onClick={() => update({ bandColor: null }, 'bandColor')}>{t('Auto')}</button>}
                    </span>
                  </Row>
                )}
              </>
            )}
          </>
        ) : (
          <Row label={t('Bezel')}>
            <select value={el.bezel} onChange={(e) => update({ bezel: e.target.value as Bezel }, 'bezel')}>
              <option value="black">{t('Black@@frame')}</option>
              <option value="silver">{t('Silver')}</option>
              <option value="gold">{t('Gold')}</option>
              <option value="none">{t('None')}</option>
            </select>
          </Row>
        )}
        <Row label={t('Shadow')}><Toggle value={el.shadow} onChange={(shadow) => update({ shadow }, 'shadow')} /></Row>
      </Section>
      <TiltPanel el={el} update={update} />
      {el.device !== 'watch' && el.scene && <LiftSection ctx={ctx} el={el} />}
    </>
  );
}

/** Lifts a piece of the capture from the phone: a card, button or row that comes out of the screen. */
function LiftSection({ ctx, el }: { ctx: EditorContext; el: DeviceElement }) {
  const { raw, store } = ctx;
  const [pick, setPick] = useState<RegionValue>({});
  const [scale, setScale] = useState(112);
  const [rotate, setRotate] = useState(0);
  const locale = raw.captures[raw.sourceLocale]?.[el.scene] ? raw.sourceLocale : ctx.locale;
  const lift = () => {
    const device = raw.elements.find((e) => e.id === el.id);
    if (!device || device.type !== 'device') return;
    try {
      const cut = liftCutout(raw, device, pick, { scale: scale / 100, rotate });
      if (store.commit([{ op: 'element.add', element: cut }], { raw: true })) {
        ctx.select(cut.id);
        setPick({});
      }
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };
  return (
    <Section title={t('Lift out a piece')}>
      <p className="hint">{t('Click an element on the capture, or drag a box. The piece pops out of the screen at the same spot, larger and with a shadow.')}</p>
      <RegionPicker project={raw} scene={el.scene} locale={locale} value={pick} onChange={setPick} />
      <Row label={t('Scale')} hint={t('Relative to how it looks on the phone screen.')}>
        <Slider value={scale} min={100} max={180} suffix="%" onChange={setScale} />
      </Row>
      <Row label={t('Rotation')} hint={t('Added to the phone’s rotation, for a livelier look.')}>
        <Slider value={rotate} min={-15} max={15} suffix="°" onChange={setRotate} />
      </Row>
      <button type="button" className="mini-btn active" disabled={!pick.anchor && !pick.rect} onClick={lift}>
        <Icon name="lift" /> {pick.anchor ? t('Lift out “{name}”', { name: pick.anchor }) : pick.rect ? t('Lift out the box') : t('Lift out')}
      </button>
      {pick.rect && <p className="hint">{t('A free box applies to all languages. With an anchor the piece follows the element even if it moves in another language.')}</p>}
    </Section>
  );
}

const TILT_PRESETS: { label: string; title: string; tiltX: number; tiltY: number }[] = [
  { label: tk('Front'), title: tk('No tilt'), tiltX: 0, tiltY: 0 },
  { label: tk('Left'), title: tk('The screen faces left: the right side shows'), tiltX: 6, tiltY: -26 },
  { label: tk('Right'), title: tk('The screen faces right: the left side shows'), tiltX: 6, tiltY: 26 },
  { label: tk('Resting'), title: tk('Tilted back and turned, as if on a table'), tiltX: 30, tiltY: -22 },
];

function TiltPanel({ el, update, onCanvas = true }: { el: { tiltX?: number; tiltY?: number }; update(patch: Record<string, unknown>, key: string): void; onCanvas?: boolean }) {
  const tiltX = el.tiltX ?? 0, tiltY = el.tiltY ?? 0;
  const slider = (value: number, key: 'tiltX' | 'tiltY') => (
    <span className="tilt-control">
      <input type="range" min={-MAX_TILT} max={MAX_TILT} step={1} value={value} onChange={(e) => update({ [key]: Number(e.target.value) }, 'tilt')} onDoubleClick={() => update({ [key]: 0 }, 'tilt')} />
      <NumberField value={value} min={-MAX_TILT} max={MAX_TILT} suffix="°" onChange={(v) => update({ [key]: v }, 'tilt')} />
    </span>
  );
  return (
    <Section title={t('3D tilt')}>
      <div className="tilt-presets">
        {TILT_PRESETS.map((p) => (
          <button key={p.label} type="button" title={t(p.title)} className={`mini-btn${p.tiltX === tiltX && p.tiltY === tiltY ? ' active' : ''}`} onClick={() => update({ tiltX: p.tiltX, tiltY: p.tiltY }, 'tilt-preset')}>{t(p.label)}</button>
        ))}
      </div>
      <Row label={t('Horizontal')} hint={t('Turns the device around the vertical axis. Positive: the screen faces right.')}>{slider(tiltY, 'tiltY')}</Row>
      <Row label={t('Vertical')} hint={t('Turns the device around the horizontal axis. Positive: the screen faces up.')}>{slider(tiltX, 'tiltX')}</Row>
      <p className="hint">{onCanvas ? t('On the canvas: drag the dot at the bottom right of the selection. Double-click a slider to reset.') : t('Double-click a slider to reset.')}</p>
    </Section>
  );
}

function ImagePanel({ ctx, el, update }: { ctx: EditorContext; el: ImageElement; update(patch: Record<string, unknown>, key: string): void }) {
  const [lifting, setLifting] = useState(false);
  const lift = async () => {
    setLifting(true);
    try {
      const r = await api.liftAsset(ctx.project.id, el.file);
      // The new file is cropped to the subject: same width, height from its proportions.
      update({ file: r.file, fit: 'contain', radius: 0, h: Math.round((el.w * r.height) / r.width), ...(el.dropShadow ? {} : { dropShadow: { color: '#00000066', blur: Math.round(el.w * 0.05), y: Math.round(el.w * 0.03) } }) }, 'lift');
      toast(t('Background removed. ⌘Z restores the image.'), 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setLifting(false);
    }
  };
  return (
    <Section title={t('Image')}>
      <div className="capture-slot">
        <div className="capture-thumb"><img src={fileUrl(ctx.project, el.file)} alt="" /></div>
        <div className="capture-meta">
          <div className="capture-name">{el.file.replace(/^assets\//, '')}</div>
          <div className="capture-sub">{t('Shared across languages')}</div>
          <div className="capture-actions">
            <button type="button" className="mini-btn" onClick={async () => {
              const [file] = await pickFile('image/*');
              if (!file) return;
              try {
                const { file: path } = await api.uploadAsset(ctx.project.id, file);
                update({ file: path }, 'file');
              } catch (e) {
                toast((e as Error).message, 'error');
              }
            }}>{t('Replace')}</button>
            {!/\.svg$/i.test(el.file) && (
              <button type="button" className="mini-btn" disabled={lifting} title={t('Detects the subject (object, person, animal) and removes the background, locally with macOS Vision')} onClick={() => void lift()}>
                {lifting ? t('Removing background…') : t('Remove background')}
              </button>
            )}
          </div>
        </div>
      </div>
      <Row label={t('Scaling')}><Segmented value={el.fit} onChange={(fit) => update({ fit }, 'fit')} options={[{ value: 'cover', label: t('Fill@@action') }, { value: 'contain', label: t('Fit') }]} /></Row>
      <Row label={t('Radius')}><NumberField value={el.radius} min={0} suffix="px" onChange={(radius) => update({ radius }, 'radius')} /></Row>
      <Row label={t('Mirror')}><Toggle value={!!el.flipX} onChange={(flipX) => update({ flipX }, 'flip')} /></Row>
      <ShadowRows value={el.dropShadow} onChange={(dropShadow) => update({ dropShadow }, 'shadow')} preset={{ color: '#00000066', blur: 40, y: 24 }} />
      <p className="hint">{t('With a cut-out PNG the shadow follows the object’s outline.')}</p>
    </Section>
  );
}

/** Small drawing of a shape, for the pickers. */
export function ShapeGlyph({ kind, size = 30 }: { kind: ShapeKind; size?: number }) {
  const info = shapeInfo(kind);
  const w = 100, h = Math.round(Math.min(100, Math.max(32, 100 * info.aspect)));
  const path = shapePath({ shape: kind, radius: kind === 'bubble' ? 16 : info.radius ? 5 : 0 }, w, h);
  return (
    <svg viewBox={`-4 ${-(100 - h) / 2 - 4} 108 108`} width={size} height={size} fill="currentColor">
      {path
        ? <path d={path.d} fillRule={path.evenodd ? 'evenodd' : undefined} />
        : <rect width={w} height={h} rx={kind === 'ellipse' ? w / 2 : kind === 'pill' ? h / 2 : 14} ry={kind === 'ellipse' ? h / 2 : undefined} />}
    </svg>
  );
}

function Slider({ value, min, max, step = 1, suffix, onChange }: { value: number; min: number; max: number; step?: number; suffix?: string; onChange(v: number): void }) {
  return (
    <span className="tilt-control">
      <input type="range" min={min} max={max} step={step} value={value} style={{ '--p': `${((value - min) / (max - min)) * 100}%` } as CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
      <NumberField value={value} min={min} max={max} step={step} suffix={suffix} onChange={onChange} />
    </span>
  );
}

/** Optional shadow: switch, then color, softness and distance. */
function ShadowRows({ value, onChange, label = t('Shadow'), preset = { color: '#00000059', blur: 60, y: 30 } }: { value?: DropShadow; onChange(v: DropShadow | null): void; label?: string; preset?: DropShadow }) {
  return (
    <>
      <Row label={label}><Toggle value={!!value} onChange={(on) => onChange(on ? preset : null)} /></Row>
      {value && (
        <>
          <Row label={t('Shadow color')}><ColorField value={value.color} onChange={(color) => onChange({ ...value, color })} /></Row>
          <Row label={t('Softness')}><NumberField value={value.blur} min={0} max={600} suffix="px" onChange={(blur) => onChange({ ...value, blur })} /></Row>
          <Row label={t('Distance')}><NumberField value={value.y} min={-600} max={600} suffix="px" onChange={(y) => onChange({ ...value, y })} /></Row>
        </>
      )}
    </>
  );
}

function CutoutPanel({ ctx, el, update }: { ctx: EditorContext; el: CutoutElement; update(patch: Record<string, unknown>, key: string): void }) {
  const { project, raw, locale } = ctx;
  const anchors = el.scene ? sharedAnchors(raw, el.scene) : [];
  const src = cutoutSource(raw, el, locale);
  const pct = (v: number) => Math.round(v * 1000) / 10;
  const rect = (key: 'sx' | 'sy' | 'sw' | 'sh', label: string, hint: string) => (
    <Row label={label} hint={hint}>
      <Slider value={pct(el[key])} min={key === 'sw' || key === 'sh' ? 1 : 0} max={100} step={0.5} suffix="%" onChange={(v) => update({ [key]: v / 100 }, 'rect')} />
    </Row>
  );
  return (
    <>
      <Section title={t('Capture')}>
        <Row label={t('Capture')} hint={t('The screen the piece is lifted from. It has one image per language.')}>
          <select value={el.scene} onChange={(e) => update({ scene: e.target.value }, 'scene')}>
            {project.scenes.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Row>
        {el.scene && <CaptureStrip ctx={ctx} scene={el.scene} />}
      </Section>
      <Section title={t('Piece')}>
        <Row label={t('Follows')} hint={t('With an anchor the piece follows the app element in every language: if the card moves down or grows in another language, the cutout follows it. Anchors come from the UI test along with the captures.')}>
          <select value={el.anchor ?? ''} onChange={(e) => update({ anchor: e.target.value || null }, 'anchor')}>
            <option value="">{t('Fixed box')}</option>
            {anchors.map((a) => (
              <option key={a.name} value={a.name}>
                {a.locales.length < project.locales.length ? t('{name} ({n}/{total} languages)', { name: a.name, n: a.locales.length, total: project.locales.length }) : a.name}
              </option>
            ))}
          </select>
        </Row>
        {el.anchor ? (
          <>
            <Row label={t('Padding')} hint={t('Space around the app element, as a percentage of the capture width.')}>
              <Slider value={pct(el.pad ?? 0)} min={0} max={20} step={0.5} suffix="%" onChange={(v) => update({ pad: v / 100 }, 'pad')} />
            </Row>
            {src.anchorMissing && <p className="hint warn">{t('The capture {path} has no anchor “{anchor}”: the source language box is shown here.', { path: `${locale}/${el.scene}`, anchor: el.anchor })}</p>}
          </>
        ) : (
          <>
            {rect('sx', t('From left'), t('Left edge of the piece, as a percentage of the capture width.'))}
            {rect('sy', t('From top'), t('Top edge of the piece, as a percentage of the capture height.'))}
            {rect('sw', t('Width'), t('Width of the piece, as a percentage of the capture.'))}
            {rect('sh', t('Height'), t('Height of the piece, as a percentage of the capture.'))}
            <p className="hint">
              {t('The fixed box applies to all languages: fine if the element sits at the same spot in every capture.')}
              {anchors.length === 0 && ` ${t('To follow it language by language you need anchors from the UI test (see the agent guide).')}`}
            </p>
          </>
        )}
        <Row label={t('Across two images')} hint={t('The piece can straddle the edge between two images without the checks flagging it.')}>
          <Toggle value={!!el.allowSplit} onChange={(allowSplit) => update({ allowSplit }, 'split')} />
        </Row>
      </Section>
      <Section title={t('Appearance')}>
        <Row label={t('Shape')}>
          <Segmented<'box' | 'round'> value={el.ellipse ? 'round' : 'box'} onChange={(v) => update({ ellipse: v === 'round' ? true : null }, 'ellipse')} options={[{ value: 'box', label: t('Box') }, { value: 'round', label: t('Round') }]} />
        </Row>
        {!el.ellipse && <Row label={t('Corners')}><NumberField value={el.radius} min={0} suffix="px" onChange={(radius) => update({ radius }, 'radius')} /></Row>}
        <StrokeRows el={el} update={update} />
        <ShadowRows value={el.dropShadow} onChange={(dropShadow) => update({ dropShadow }, 'shadow')} />
      </Section>
      <TiltPanel el={el} update={update} onCanvas={false} />
    </>
  );
}

function StrokeRows({ el, update }: { el: { strokeColor?: string; strokeWidth?: number }; update(patch: Record<string, unknown>, key: string): void }) {
  return (
    <>
      <Row label={t('Outline')} hint={t('Border thickness, drawn inside the shape. 0 = none.')}>
        <NumberField value={el.strokeWidth ?? 0} min={0} max={400} suffix="px" onChange={(strokeWidth) => update({ strokeWidth, strokeColor: el.strokeColor ?? '#ffffff' }, 'stroke')} />
      </Row>
      {!!el.strokeWidth && <Row label={t('Outline color')}><ColorField value={el.strokeColor ?? '#ffffff'} onChange={(strokeColor) => update({ strokeColor }, 'stroke')} /></Row>}
    </>
  );
}

function ShapePanel({ el, update }: { el: ShapeElement; update(patch: Record<string, unknown>, key: string): void }) {
  const kind = shapeKindOf(el);
  const info = shapeInfo(kind);
  const param = (key: 'points' | 'amount' | 'sweep', p: ShapeParam | undefined, suffix?: string) => p && (
    <Row label={t(p.label)}><Slider value={el[key] ?? p.def} min={p.min} max={p.max} suffix={suffix} onChange={(v) => update({ [key]: v }, key)} /></Row>
  );
  return (
    <>
      <Section title={t('Shape')}>
        <div className="graphic-grid shapes">
          {SHAPES.map((s) => (
            <button
              key={s.id}
              type="button"
              title={t(s.name)}
              className={s.id === kind ? 'on' : ''}
              // The parameters (sides, inset…) go back to the typical ones of the new shape.
              onClick={() => s.id !== kind && update({ shape: s.id === 'rect' ? null : s.id, ellipse: null, points: null, amount: null, sweep: null }, 'shape')}
            >
              <ShapeGlyph kind={s.id} size={26} />
            </button>
          ))}
        </div>
        {param('points', info.points)}
        {param('amount', info.amount, '%')}
        {param('sweep', info.sweep, '°')}
        {info.radius && <Row label={t('Corners')}><NumberField value={el.radius} min={0} suffix="px" onChange={(radius) => update({ radius }, 'radius')} /></Row>}
      </Section>
      <Section title={t('Fill')}>
        <FillEditor fill={el.fill} onChange={(fill: Fill) => update({ fill }, 'fill')} />
      </Section>
      <Section title={t('Border and glow')}>
        <StrokeRows el={el} update={update} />
        <Row label={t('Blur')} hint={t('Softens the edges: a light blurred shape becomes a glow behind phones and titles.')}>
          <Slider value={el.blur ?? 0} min={0} max={400} suffix="px" onChange={(blur) => update({ blur }, 'blur')} />
        </Row>
        <ShadowRows value={el.dropShadow} onChange={(dropShadow) => update({ dropShadow }, 'shadow')} />
      </Section>
    </>
  );
}

function LensPanel({ ctx, el, update }: { ctx: EditorContext; el: LensElement; update(patch: Record<string, unknown>, key: string): void }) {
  const { project } = ctx;
  return (
    <>
      <Section title={t('Capture')}>
        <Row label={t('Capture')} hint={t('The app screen whose detail the lens magnifies. It has one image per language.')}>
          <select value={el.scene} onChange={(e) => update({ scene: e.target.value }, 'scene')}>
            {!el.scene && <option value="">—</option>}
            {project.scenes.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Row>
        {el.scene && <CaptureStrip ctx={ctx} scene={el.scene} />}
      </Section>
      <Section title={t('Detail')}>
        <Row label={t('Magnification')} hint={t('1 = the whole screen is as wide as the lens; 3 = a third of it shows.')}>
          <Slider value={el.zoom} min={1} max={8} step={0.1} suffix="×" onChange={(zoom) => update({ zoom }, 'zoom')} />
        </Row>
        <Row label={t('Point ↔')} hint={t('Which point of the screen sits at the center of the lens, from left to right.')}>
          <Slider value={Math.round(el.focusX * 100)} min={0} max={100} suffix="%" onChange={(v) => update({ focusX: v / 100 }, 'focus')} />
        </Row>
        <Row label={t('Point ↕')} hint={t('From top to bottom.')}>
          <Slider value={Math.round(el.focusY * 100)} min={0} max={100} suffix="%" onChange={(v) => update({ focusY: v / 100 }, 'focus')} />
        </Row>
        <p className="hint">{t('The point applies to all languages: pick a detail that sits at the same place in every capture.')}</p>
      </Section>
      <Section title={t('Appearance')}>
        <Row label={t('Shape')}>
          <Segmented<'round' | 'box'> value={el.ellipse ? 'round' : 'box'} onChange={(v) => update({ ellipse: v === 'round' ? true : null }, 'ellipse')} options={[{ value: 'round', label: t('Round') }, { value: 'box', label: t('Box') }]} />
        </Row>
        {!el.ellipse && <Row label={t('Corners')}><NumberField value={el.radius} min={0} suffix="px" onChange={(radius) => update({ radius }, 'radius')} /></Row>}
        <StrokeRows el={el} update={update} />
        <Row label={t('Shadow')}><Toggle value={el.shadow} onChange={(shadow) => update({ shadow }, 'shadow')} /></Row>
      </Section>
    </>
  );
}

export function GraphicGlyph({ id, size = 34 }: { id: string; size?: number }) {
  const g = GRAPHICS.find((x) => x.id === id) ?? GRAPHICS[0];
  return <svg viewBox={g.viewBox.join(' ')} width={size} height={size} fill="currentColor" preserveAspectRatio="xMidYMid meet" dangerouslySetInnerHTML={{ __html: g.body }} />;
}

function GraphicPanel({ el, update }: { el: GraphicElement; update(patch: Record<string, unknown>, key: string): void }) {
  return (
    <Section title={t('Graphic')}>
      <div className="graphic-grid">
        {GRAPHICS.map((g) => (
          <button key={g.id} type="button" title={t(g.name)} className={g.id === el.graphic ? 'on' : ''} onClick={() => update({ graphic: g.id, h: Math.round(el.w * graphicAspect(g.id)) }, 'graphic')}>
            <GraphicGlyph id={g.id} size={30} />
          </button>
        ))}
      </div>
      <Row label={t('Color')}><ColorField value={el.color} onChange={(color) => update({ color }, 'color')} /></Row>
      <Row label={t('Mirror')}><Toggle value={!!el.flipX} onChange={(flipX) => update({ flipX }, 'flip')} /></Row>
      <p className="hint">{t('To write inside a laurel wreath, place a text on top.')}</p>
    </Section>
  );
}

/** Thumbnail, file name and actions of the background image. */
function BackgroundFile({ ctx, bg }: { ctx: EditorContext; bg: BackgroundImage }) {
  return (
    <div className="capture-slot bg-slot">
      <div className="capture-thumb"><img src={fileUrl(ctx.project, bg.file)} alt="" /></div>
      <div className="capture-meta">
        <div className="capture-name">{bg.file.replace(/^assets\//, '')}</div>
        <div className="capture-sub">{t('{w}×{h} px · shared across languages', { w: bg.width, h: bg.height })}</div>
        <div className="capture-actions">
          {!ctx.background.editing && <button type="button" className="mini-btn active" title={t('Opens background mode on the canvas (also by double-clicking the background)')} onClick={() => ctx.background.edit(true)}>{t('Move and resize')}</button>}
          <button type="button" className="mini-btn" onClick={() => void ctx.background.choose()}>{t('Replace…')}</button>
          <button type="button" className="mini-btn" onClick={ctx.background.remove}>{t('Remove')}</button>
        </div>
      </div>
    </div>
  );
}

/** Background color and background image, in the project panel. */
function BackgroundSections({ ctx }: { ctx: EditorContext }) {
  const { project, store } = ctx;
  const bg = project.backgroundImage;
  return (
    <>
      <Section title={bg ? t('Color under the image') : t('Background · color')}>
        <FillEditor alpha={false} fill={project.background} onChange={(background) => store.commit([{ op: 'project.update', patch: { background } }], { key: 'background' })} />
      </Section>
      {!ctx.background.editing && (
        <Section title={t('Background · image')}>
          {bg ? <BackgroundFile ctx={ctx} bg={bg} /> : (
            <>
              <p className="hint">{t('A photo or texture behind all layers, above the color. You move and resize it in a separate mode, without touching the other layers.')}</p>
              <button type="button" className="mini-btn" onClick={() => void ctx.background.choose()}>{t('Choose image…')}</button>
            </>
          )}
        </Section>
      )}
    </>
  );
}

/** Panel of the background mode: it replaces the project panel while it is active. */
function BackgroundPanel({ ctx, bg }: { ctx: EditorContext; bg: BackgroundImage }) {
  const { project, store } = ctx;
  const set = (patch: Partial<BackgroundImage>, key: string) => store.commit([{ op: 'project.update', patch: { backgroundImage: patch } }], { key: `background:${key}` });
  const target = backgroundTarget(project, bg.repeat);
  const natural = { width: bg.width, height: bg.height };
  const ratio = bg.h / bg.w;
  const scale = backgroundScale(bg);
  // 100% = the image just fills its box.
  const cover = fitBackground(natural, target, 'cover');
  const size = Math.round((bg.w / cover.w) * 100);
  const resizeAroundCenter = (percent: number) => {
    const w = Math.max(8, Math.round((cover.w * percent) / 100));
    const h = Math.round(w * ratio);
    set({ w, h, x: Math.round(bg.x + (bg.w - w) / 2), y: Math.round(bg.y + (bg.h - h) / 2) }, 'size');
  };
  return (
    <aside className="inspector">
      <div className="inspector-head">
        <Icon name="image" /> <strong>{t('Background')}</strong>
        <span className="spacer" />
        <button type="button" className="mini-btn active" title={t('Exit background mode (Esc)')} onClick={() => ctx.background.edit(false)}>{t('Done')}</button>
      </div>
      <Section title={t('Image')}>
        <BackgroundFile ctx={ctx} bg={bg} />
      </Section>
      <Section title={t('Layout')}>
        <Row plain label={t('Covers')} hint={t('All: one image runs across the whole composition. Each image: the same photo, at the same position, behind every screenshot.')}>
          <Segmented<'all' | 'each'>
            value={bg.repeat ? 'each' : 'all'}
            options={[{ value: 'all', label: t('All'), title: t('One image across all the screenshots') }, { value: 'each', label: t('Each image'), title: t('The same photo behind each screenshot') }]}
            onChange={(v) => {
              const repeat = v === 'each';
              if (repeat !== bg.repeat) set({ repeat, ...fitBackground(natural, backgroundTarget(project, repeat), 'cover') }, 'repeat');
            }}
          />
        </Row>
        <Row plain label={t('Scaling')}>
          <span className="inline-gap">
            <button type="button" className="mini-btn" title={t('Fills the whole frame, cropping what’s left over')} onClick={() => set(fitBackground(natural, target, 'cover'), 'fit')}>{t('Fill@@action')}</button>
            <button type="button" className="mini-btn" title={t('Shows the whole image, letting the color show at the sides')} onClick={() => set(fitBackground(natural, target, 'contain'), 'fit')}>{t('Fit@@whole')}</button>
            <button type="button" className="mini-btn" title={t('Centers without changing the size')} onClick={() => set({ x: Math.round(target.x + (target.w - bg.w) / 2), y: Math.round(target.y + (target.h - bg.h) / 2) }, 'fit')}>{t('Center@@action')}</button>
          </span>
        </Row>
        <Row label={t('Size')} hint={t('100% = exactly fills the frame. Grows and shrinks around the image center.')}>
          <span className="tilt-control">
            <input type="range" min={20} max={400} value={Math.min(400, Math.max(20, size))} style={{ '--p': `${((Math.min(400, Math.max(20, size)) - 20) / 380) * 100}%` } as CSSProperties} onChange={(e) => resizeAroundCenter(Number(e.target.value))} />
            <NumberField value={size} min={5} max={2000} suffix="%" onChange={resizeAroundCenter} />
          </span>
        </Row>
        <div className="grid2">
          <NumberField label="X" value={bg.x} onChange={(x) => set({ x }, 'geo')} />
          <NumberField label="Y" value={bg.y} onChange={(y) => set({ y }, 'geo')} />
          <NumberField label={t('W')} value={bg.w} min={8} onChange={(w) => set({ w, h: Math.round(w * ratio) }, 'geo')} />
          <NumberField label={t('H')} value={bg.h} min={8} onChange={(h) => set({ h, w: Math.round(h / ratio) }, 'geo')} />
        </div>
        {bg.repeat && <p className="hint">{t('Position relative to the first image: the others repeat it exactly.')}</p>}
        {scale > BACKGROUND_SOFT_SCALE && !bg.file.toLowerCase().endsWith('.svg') && (
          <p className="hint warn">{t('Enlarged {scale}× compared to the file: it may look grainy in the export. You need a file of at least {w}×{h} px.', { scale: Math.round(scale * 10) / 10, w: Math.round(bg.w), h: Math.round(bg.h) })}</p>
        )}
      </Section>
      <Section title={t('Appearance')}>
        <Row label={t('Opacity')} hint={t('Below 100% the background color shows through.')}>
          <span className="tilt-control">
            <input type="range" min={0} max={100} value={Math.round(bg.opacity * 100)} style={{ '--p': `${Math.round(bg.opacity * 100)}%` } as CSSProperties} onChange={(e) => set({ opacity: Number(e.target.value) / 100 }, 'opacity')} />
            <NumberField value={Math.round(bg.opacity * 100)} min={0} max={100} suffix="%" onChange={(o) => set({ opacity: o / 100 }, 'opacity')} />
          </span>
        </Row>
      </Section>
      <BackgroundSections ctx={ctx} />
      <Section title={t('How to use')}>
        <p className="hint">{t('On the canvas, drag to move and use the handles to resize (Shift: distort). Arrows: 1 px, 10 with Shift. Alt turns off snapping to edges.')}</p>
        <p className="hint">{t('While you’re here the other layers are dimmed and can’t be selected. Exit with Done, Esc or by choosing a layer.')}</p>
      </Section>
    </aside>
  );
}

function ProjectPanel({ ctx }: { ctx: EditorContext }) {
  const { project, store, locale } = ctx;
  const [folder, setFolder] = useState('');
  const [busy, setBusy] = useState(false);
  const [newScene, setNewScene] = useState('');
  const info = localeInfo(locale);
  const usedScenes = new Set(project.elements.flatMap((e) => (e.type === 'device' || e.type === 'lens' ? [e.scene] : [])));

  const importFolder = async () => {
    if (!folder.trim()) return;
    setBusy(true);
    try {
      const r = await api.importFolder(project.id, folder.trim(), false);
      const n = r.imported.length;
      const parts = [n === 1 ? t('{n} capture imported', { n }) : t('{n} captures imported', { n })];
      if (r.skipped.length) {
        const details = r.skipped.map((s) => `${s.file}: ${errorText(s.reason)}`).join('; ');
        parts.push(r.skipped.length === 1 ? t('{n} skipped ({details})@@one', { n: 1, details }) : t('{n} skipped ({details})', { n: r.skipped.length, details }));
      }
      toast(parts.join(' · '), n ? 'success' : 'error');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Section title={t('Project')}>
        <Row label={t('Format')}>
          <select value={project.format} onChange={(e) => store.commit([{ op: 'project.update', patch: { format: e.target.value } }])}>
            {Object.values(FORMATS).map((f) => <option key={f.id} value={f.id}>{t(f.label)} · {f.width}×{f.height}</option>)}
          </select>
        </Row>
        <Row label={t('Compensated gap')} hint={t('Pixels between one crop and the next that do NOT end up in the PNGs. They make an element that crosses two images line up when the store shows them apart.')}>
          <NumberField value={project.cropGap} min={0} max={2000} suffix="px" onChange={(cropGap) => store.commit([{ op: 'project.update', patch: { cropGap } }], { key: 'cropGap' })} />
        </Row>
        <p className="hint">{t('The compensated gap shifts the crops in the composition. The gap shown in Preview is separate and doesn’t change the PNGs.')}</p>
      </Section>
      <BackgroundSections ctx={ctx} />
      <Section title={t('Captures')}>
        <p className="hint">{t('Each capture is an app screen, with one image per language.')}</p>
        {project.scenes.length === 0 && <p className="hint">{t('No captures. Create one from the table.')}</p>}
        {project.scenes.map((scene) => (
          <div key={scene} className="scene-block">
            <div className="scene-name">{scene}{!usedScenes.has(scene) && <span> · {t('not used')}</span>}</div>
            <CaptureStrip ctx={ctx} scene={scene} />
          </div>
        ))}
        <button type="button" className="mini-btn" onClick={ctx.openCaptures}>{t('Open captures table')}</button>
      </Section>
      <Section title={t('Import captures folder')}>
        <p className="hint">{t('Expected structure:')} <code>{t('folder/language/capture.png')}</code>, {t('for example')} <code>it/detail.png</code>.</p>
        <form className="inline-form" onSubmit={(e) => {
          e.preventDefault();
          void importFolder();
        }}>
          <input value={folder} onChange={(e) => setFolder(e.target.value)} placeholder={t('/path/to/captures')} spellCheck={false} />
          <button type="submit" className="mini-btn" disabled={busy || !folder.trim()}>{busy ? t('Importing…') : t('Import')}</button>
        </form>
      </Section>
      <Section title={t('Uploaded fonts')}>
        {project.fonts.map((f) => (
          <div key={f.family} className="font-row">
            <span style={{ fontFamily: `"${f.family}"` }}>{f.family}</span>
            <IconButton icon="close" label={t('Remove font')} onClick={() => store.commit([{ op: 'font.remove', family: f.family }])} />
          </div>
        ))}
        <button type="button" className="mini-btn" onClick={async () => {
          const [file] = await pickFile('.ttf,.otf,.woff,.woff2');
          if (!file) return;
          try {
            store.adopt((await api.uploadFont(project.id, file)).project);
            toast(t('Font "{name}" uploaded', { name: file.name }), 'success');
          } catch (e) {
            toast((e as Error).message, 'error');
          }
        }}>{t('Upload font…')}</button>
      </Section>
      <Section title={t('Template')}>
        <p className="hint">{t('Save this composition among the templates in “New project”: elements, texts, images and fonts, without the captures.')}</p>
        <button type="button" className="mini-btn" onClick={async () => {
          const name = prompt(t('Template name'), project.name)?.trim();
          if (!name) return;
          try {
            await api.saveAsTemplate(project.id, name);
            toast(t('Template “{name}” saved: find it in New project', { name }), 'success');
          } catch (e) {
            toast((e as Error).message, 'error');
          }
        }}>{t('Save as template…')}</button>
      </Section>
    </>
  );
}

const ALIGN: { mode: AlignMode; icon: string; label: string }[] = [
  { mode: 'left', icon: 'edgeLeft', label: tk('Align left') },
  { mode: 'centerX', icon: 'edgeCenterX', label: tk('Align horizontal centers') },
  { mode: 'right', icon: 'edgeRight', label: tk('Align right') },
  { mode: 'top', icon: 'edgeTop', label: tk('Align top') },
  { mode: 'centerY', icon: 'edgeCenterY', label: tk('Align vertical centers') },
  { mode: 'bottom', icon: 'edgeBottom', label: tk('Align bottom') },
];

/** Multiple selection panel: align, distribute, group. */
function MultiPanel({ ctx, els }: { ctx: EditorContext; els: Element[] }) {
  const { project, store } = ctx;
  const [target, setTarget] = useState<'selection' | 'frame'>('selection');
  const ids = els.map((e) => e.id);
  const box = unionBounds(els);
  const groups = new Set(els.map((e) => e.group));
  const oneGroup = groups.size === 1 && !groups.has(undefined);
  const anyGroup = els.some((e) => e.group);
  // Relative to the image the block moves as a whole; relative to the selection each element goes to the common edge.
  const align = (mode: AlignMode) => {
    store.commit(target === 'frame' ? alignBlockOps(els, mode, frameBox(project, frameIndexOf(project, box))) : alignOps(els, mode, box));
  };
  return (
    <aside className="inspector">
      <div className="inspector-head"><Icon name="group" /> <strong>{oneGroup ? t('{n} elements · group', { n: els.length }) : t('{n} elements', { n: els.length })}</strong></div>
      <div className="inspector-actions">
        <span className="action-group">
          <IconButton icon="group" label={t('Group (⌘G): one click selects them together')} disabled={oneGroup} onClick={() => ctx.group(ids)} />
          <IconButton icon="ungroup" label={t('Ungroup (⇧⌘G)')} disabled={!anyGroup} onClick={() => ctx.ungroup(ids)} />
        </span>
        <span className="spacer" />
        <span className="action-group">
          <IconButton icon="copy" label={t('Duplicate (⌘D)')} onClick={() => ctx.duplicate(ids)} />
          <IconButton icon="repeatRight" label={t('Repeat in the image to the right (⇧⌘D)')} onClick={() => ctx.repeatRight(ids)} />
          <IconButton icon="trash" label={t('Delete (⌫)')} danger onClick={() => ctx.remove(ids)} />
        </span>
      </div>
      <Section title={t('Align')}>
        <Row label={t('Relative to')}>
          <Segmented<'selection' | 'frame'> value={target} onChange={setTarget} options={[{ value: 'selection', label: t('Selection'), title: t('Each element moves to the shared edge of the selection') }, { value: 'frame', label: t('Image'), title: t('The whole block aligns to the image that contains it') }]} />
        </Row>
        <div className="align-grid">
          {ALIGN.map((a) => <IconButton key={a.mode} icon={a.icon} label={t(a.label)} onClick={() => align(a.mode)} />)}
        </div>
      </Section>
      <Section title={t('Distribute')}>
        <div className="align-grid">
          <IconButton icon="distributeH" label={t('Equal horizontal spacing')} disabled={els.length < 3} onClick={() => store.commit(distributeOps(els, 'x'))} />
          <IconButton icon="distributeV" label={t('Equal vertical spacing')} disabled={els.length < 3} onClick={() => store.commit(distributeOps(els, 'y'))} />
        </div>
        {els.length < 3 && <p className="hint">{t('Needs at least three elements: the first and last stay put.')}</p>}
      </Section>
      <Section title={t('Together')}>
        <p className="hint">{t('Drag on the canvas to move them together, arrows for 1 px nudges (Shift: 10). Shift-click adds or removes an element; Shift-drag on empty space draws a selection box.')}</p>
        <p className="hint">{t('Bounds: {w} × {h} px', { w: Math.round(box.w), h: Math.round(box.h) })}</p>
      </Section>
    </aside>
  );
}

export function Inspector({ ctx, textRef }: { ctx: EditorContext; textRef: RefObject<HTMLTextAreaElement | null> }) {
  const { project, store, selectedId } = ctx;
  const el = project.elements.find((e) => e.id === selectedId);
  const [name, setName] = useState(el?.name ?? '');
  useEffect(() => setName(el?.name ?? ''), [el?.id, el?.name]);

  const many = ctx.selectedIds.length > 1 ? project.elements.filter((e) => ctx.selectedIds.includes(e.id)) : [];
  if (many.length > 1) return <MultiPanel ctx={ctx} els={many} />;

  if (!el && ctx.background.editing && project.backgroundImage) return <BackgroundPanel ctx={ctx} bg={project.backgroundImage} />;

  if (!el) {
    return (
      <aside className="inspector">
        <div className="inspector-head"><Icon name="home" /> <strong>{t('Project')}</strong></div>
        <ProjectPanel ctx={ctx} />
      </aside>
    );
  }

  const update = (patch: Record<string, unknown>, key: string) => {
    store.commit([{ op: 'element.update', id: el.id, patch }], { key: `el:${el.id}:${key}` });
  };
  const index = project.elements.indexOf(el);
  const fmt = formatOf(project);
  const centerInFrame = () => {
    const step = fmt.width + project.cropGap;
    const fi = Math.min(project.frames.length - 1, Math.max(0, Math.floor((el.x + el.w / 2) / step)));
    update({ x: Math.round(frameX(project, fi) + (fmt.width - el.w) / 2) }, 'center');
  };
  const move = (to: number): Op => ({ op: 'element.move', id: el.id, index: to });

  return (
    <aside className="inspector">
      <div className="inspector-head">
        <Icon name={el.type} />
        <input
          className="name-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name !== el.name && update({ name: name.trim() }, 'name')}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
      </div>
      <div className="inspector-actions">
        <span className="action-group">
          <IconButton icon="centerH" label={t('Center in its image')} onClick={centerInFrame} />
          <IconButton icon="front" label={t('Bring to front')} disabled={index === project.elements.length - 1} onClick={() => store.commit([move(project.elements.length - 1)])} />
          <IconButton icon="up" label={t('Bring forward')} disabled={index === project.elements.length - 1} onClick={() => store.commit([move(index + 1)])} />
          <IconButton icon="down" label={t('Send backward')} disabled={index === 0} onClick={() => store.commit([move(index - 1)])} />
          <IconButton icon="back" label={t('Send to back')} disabled={index === 0} onClick={() => store.commit([move(0)])} />
        </span>
        <span className="spacer" />
        <span className="action-group">
          <IconButton icon="copy" label={t('Duplicate (⌘D)')} onClick={() => ctx.duplicate([el.id])} />
          <IconButton icon="repeatRight" label={t('Repeat in the image to the right (⇧⌘D)')} onClick={() => ctx.repeatRight([el.id])} />
          <IconButton icon="trash" label={t('Delete (⌫)')} danger onClick={() => ctx.remove([el.id])} />
        </span>
      </div>
      {el.type === 'text' && <TextPanel ctx={ctx} el={el} update={update} textRef={textRef} />}
      {el.type === 'device' && <DevicePanel ctx={ctx} el={el} update={update} />}
      {el.type === 'image' && <ImagePanel ctx={ctx} el={el} update={update} />}
      {el.type === 'shape' && <ShapePanel el={el} update={update} />}
      {el.type === 'graphic' && <GraphicPanel el={el} update={update} />}
      {el.type === 'lens' && <LensPanel ctx={ctx} el={el} update={update} />}
      {el.type === 'cutout' && <CutoutPanel ctx={ctx} el={el} update={update} />}
      <Geometry el={el} update={update} />
      <LocaleLayoutSection ctx={ctx} el={el} />
    </aside>
  );
}

const LAYOUT_LABELS: Record<string, string> = { dx: tk('offset ↔'), dy: tk('offset ↕'), w: tk('width'), h: tk('height'), rotation: tk('rotation'), fontSize: tk('size'), hidden: tk('hidden') };

/** Position and size tweaks that apply only to some languages. */
function LocaleLayoutSection({ ctx, el }: { ctx: EditorContext; el: Element }) {
  const { raw, locale, store } = ctx;
  const byLocale = Object.entries(raw.localeLayout ?? {}).filter(([, byId]) => byId[el.id]);
  const here = raw.localeLayout?.[locale]?.[el.id];
  const isSource = locale === raw.sourceLocale;
  if (isSource && byLocale.length === 0) return null;
  if (!isSource && !here && !ctx.localLayout) {
    const lang = localeInfo(locale).name;
    return (
      <Section title={t('This language only')}>
        <p className="hint">{t('If in {lang} the element needs to go elsewhere (longer text, taller card), turn on “Tweak only {lang}” above the canvas: moves will change this language only.', { lang })}</p>
        <button type="button" className="mini-btn" onClick={() => ctx.setLocalLayout(true)}>{t('Tweak only {lang}', { lang })}</button>
      </Section>
    );
  }
  const describe = (patch: Record<string, unknown>) =>
    Object.entries(patch).map(([k, v]) => `${LAYOUT_LABELS[k] ? t(LAYOUT_LABELS[k]) : k} ${typeof v === 'number' ? Math.round(v) : v ? t('yes') : t('no')}`).join(', ');
  return (
    <Section title={t('Per-language tweaks')}>
      {byLocale.length === 0 && <p className="hint">{t('No tweaks: {lang} uses the shared layout.', { lang: localeInfo(locale).name })}</p>}
      {byLocale.map(([loc, byId]) => (
        <div key={loc} className="layout-row">
          <span>{localeInfo(loc).flag} {localeInfo(loc).name}: <span className="muted">{describe(byId[el.id] as Record<string, unknown>)}</span></span>
          <button type="button" className="mini-btn ghost" title={t('The element goes back to the shared layout in this language')} onClick={() => store.commit([{ op: 'layout.clear', id: el.id, locale: loc }], { raw: true })}>{t('Remove')}</button>
        </div>
      ))}
      {isSource && <p className="hint">{t('In the source language you edit the shared layout; the other languages’ tweaks remain relative offsets.')}</p>}
    </Section>
  );
}
