// The continuous composition. Editor, preview and export use this same component:
// what you see in the editor is what gets cut into the PNGs.

import { CSSProperties, ReactNode, memo, useEffect, useLayoutEffect, useRef } from 'react';
import {
  BackgroundImage, CutoutElement, DEVICE_BEZEL_RATIO, DeviceElement, Element, GraphicElement, ImageElement, LensElement, Project, ShapeElement, TextElement, WATCH_MODELS,
  accentParts, canvasSize, fillCss, formatOf, frameX, hasAccent, watchBandOf, watchFinishOf, watchModelOf, watchView,
} from '../shared/model.ts';
import { captureSize, cutoutSource } from '../shared/cutout.ts';
import { t } from '../shared/i18n.ts';
import { iconParts } from '../shared/icons.ts';
import { resolveForLocale } from '../shared/resolve.ts';
import { fitText } from './measure.ts';
import { graphicById } from '../shared/graphics.ts';
import { shapePath, shapeRadius } from '../shared/shapes.ts';
import { WatchArt, squircle } from './WatchFrame.tsx';
import { Phone3D, Watch3D, planeStyle } from './Device3D.tsx';
import { camera } from '../shared/solid.ts';
import { useLang } from './i18n.ts';

export function fileUrl(project: Project, file: string, version?: string): string {
  return `/files/${project.id}/${file}${version ? `?v=${version}` : ''}`;
}

function boxStyle(el: Element): CSSProperties {
  return {
    position: 'absolute',
    left: el.x,
    top: el.y,
    width: el.w,
    height: el.h,
    transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
    opacity: el.opacity,
  };
}

/** Pixel sizes at the nominal font size, written in em: with fitting they shrink together with the text. */
const em = (px: number, el: TextElement) => `${Math.round((px / el.fontSize) * 10000) / 10000}em`;

function withIcons(text: string, key: string): ReactNode[] {
  return iconParts(text).map((part, i) =>
    'icon' in part ? (
      <svg
        key={`${key}-${i}`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ display: 'inline-block', width: '0.92em', height: '0.92em', verticalAlign: '-0.12em' }}
        dangerouslySetInnerHTML={{ __html: part.icon.body }}
      />
    ) : (
      part.text
    ),
  );
}

function TextView({ el, text }: { el: TextElement; text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const justify = el.valign === 'top' ? 'flex-start' : el.valign === 'bottom' ? 'flex-end' : 'center';
  const fitKey = el.autoFit ? JSON.stringify([text, el.w, el.h, el.fontSize, el.minFontSize, el.fontFamily, el.fontWeight, el.lineHeight, el.letterSpacing, el.italic, el.highlight, el.strokeWidth]) : '';
  // The fitted font size is written on the node (see fitText): the editor and the export compute it the same way.
  useLayoutEffect(() => {
    if (ref.current) fitText(ref.current);
  }, [fitKey]);
  useEffect(() => {
    if (!el.autoFit) return;
    let live = true;
    void document.fonts.ready.then(() => live && ref.current && fitText(ref.current));
    return () => {
      live = false;
    };
  }, [fitKey, el.autoFit]);

  const h = el.highlight;
  // With fills behind the lines the text is drawn in two identical layers: fills below, letters
  // above. In a single layer the fill of one line would cover the descenders of the line above.
  const layered = !!h || !!(hasAccent(el) && el.accentBackground);
  const content = (layer: 'bg' | 'fg' | 'all') => {
    const paint = layer !== 'fg';
    const ink = layer !== 'bg';
    const accentStyle: CSSProperties | undefined = hasAccent(el)
      ? {
          color: ink ? el.accentColor : 'transparent',
          fontStyle: el.accentItalic ? 'italic' : undefined,
          ...(el.accentBackground
            ? { background: paint ? el.accentBackground : 'transparent', padding: '0 0.14em', borderRadius: '0.12em', boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }
            : {}),
        }
      : undefined;
    const parts = accentParts(text, hasAccent(el)).map((part, i) =>
      part.accent ? <span key={i} style={accentStyle}>{withIcons(part.text, `a${i}`)}</span> : withIcons(part.text, `t${i}`),
    );
    if (!h) return parts;
    return (
      <span
        style={{
          background: paint ? h.color : 'transparent',
          padding: `${em(h.padY, el)} ${em(h.padX, el)}`,
          borderRadius: em(h.radius, el),
          boxDecorationBreak: 'clone',
          WebkitBoxDecorationBreak: 'clone',
        }}
      >
        {parts}
      </span>
    );
  };
  const stroke = el.strokeWidth && el.strokeColor ? `${em(el.strokeWidth, el)} ${el.strokeColor}` : undefined;
  const shadow = el.textShadow ? `0 ${em(el.textShadow.y, el)} ${em(el.textShadow.blur, el)} ${el.textShadow.color}` : undefined;
  return (
    <div
      ref={ref}
      data-el={el.id}
      data-type="text"
      data-fit={el.autoFit ? '1' : undefined}
      data-size={el.fontSize}
      data-min={el.autoFit ? (el.minFontSize ?? Math.round(el.fontSize * 0.6)) : undefined}
      style={{ ...boxStyle(el), display: 'flex', flexDirection: 'column', justifyContent: justify }}
    >
      <div
        className="comp-text"
        style={{
          fontFamily: el.fontFamily,
          fontSize: el.fontSize,
          fontWeight: el.fontWeight,
          fontStyle: el.italic ? 'italic' : undefined,
          color: el.color,
          textAlign: el.align,
          lineHeight: el.lineHeight,
          letterSpacing: el.autoFit ? em(el.letterSpacing, el) : el.letterSpacing,
          whiteSpace: 'pre-wrap',
          // With fitting, a long word does not break: it reduces the font size.
          overflowWrap: el.autoFit ? 'normal' : 'break-word',
          width: '100%',
          WebkitTextStroke: stroke,
          paintOrder: stroke ? 'stroke fill' : undefined,
          textShadow: shadow,
          ...(layered ? { display: 'grid' } : {}),
        }}
      >
        {layered ? (
          <>
            <div aria-hidden style={{ gridArea: '1 / 1', color: 'transparent', WebkitTextStroke: '0', textShadow: 'none' }}>{content('bg')}</div>
            <div className="comp-text-fg" style={{ gridArea: '1 / 1' }}>{content('fg')}</div>
          </>
        ) : (
          content('all')
        )}
      </div>
    </div>
  );
}

const BEZELS: Record<string, { body: string; edge: string }> = {
  black: { body: '#18181b', edge: '#3a3a40' },
  silver: { body: '#e6e6e8', edge: '#b9babd' },
  gold: { body: '#ecdcc4', edge: '#c9b698' },
};

// Placeholder screen for the template thumbnails. It follows the proportions of the
// demo captures (list and detail), so the template cutouts take the same piece in
// the preview without captures too. Vertical as a percentage of the height,
// horizontal in hundredths of the width.
function MockScreen({ w, variant }: { w: number; variant: number }) {
  const u = w / 100;
  const box = (left: number, top: number, width: number, height: number, style: CSSProperties = {}): CSSProperties => ({
    position: 'absolute', left: left * u, top: `${top}%`, width: width * u, height: `${height}%`, ...style,
  });
  const bar = (left: number, top: number, width: number, height: number, color: string) => (
    <div style={box(left, top, width, height, { background: color, borderRadius: 2 * u })} />
  );
  const cards = [
    ['#86d1c4', '#1f7155'],
    ['#6e74dc', '#2d2b58'],
    ['#a3d48d', '#2e5e3a'],
    ['#f1a46e', '#b4532e'],
  ];
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', background: '#f2f2f7', overflow: 'hidden' }}>
      {variant === 0 ? (
        <>
          {bar(4.55, 13.2, 30, 2.6, '#1d1d22')}
          {bar(4.55, 17.6, 68, 1.2, '#b9b9c2')}
          {cards.map(([sky, hill], i) => (
            <div key={i} style={box(4.55, 21.16 + i * 26.01, 90.9, 24.26, { background: '#fff', borderRadius: 3.4 * u, overflow: 'hidden', boxShadow: `0 ${0.6 * u}px ${2 * u}px rgba(0,0,0,.06)` })}>
              <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '53.3%', background: `linear-gradient(180deg, ${sky}, ${hill})` }} />
              <div style={{ position: 'absolute', left: 4 * u, top: '62%', width: 46 * u, height: '9%', borderRadius: 2 * u, background: '#1d1d22' }} />
              <div style={{ position: 'absolute', left: 4 * u, top: '75%', width: 40 * u, height: '6%', borderRadius: 2 * u, background: '#c4c4cc' }} />
              <div style={{ position: 'absolute', left: 4 * u, top: '86%', width: 50 * u, height: '6%', borderRadius: 2 * u, background: '#8a8a94' }} />
            </div>
          ))}
        </>
      ) : (
        <>
          <div style={box(4.55, 6.5, 10, 4.6, { background: '#fff', borderRadius: '50%' })} />
          <div style={box(4.55, 12.15, 90.9, 20.89, { borderRadius: 4.5 * u, background: 'linear-gradient(180deg,#86d1c4,#1f7155)' })} />
          {bar(4.55, 35.8, 71, 2.6, '#1d1d22')}
          {bar(4.55, 40.5, 47, 1.2, '#b9b9c2')}
          {[4.55, 35.83, 67.03].map((left, i) => (
            <div key={i} style={box(left, 44.45, 28.35, 10.21, { background: '#fff', borderRadius: 3.3 * u })}>
              <div style={{ position: 'absolute', left: 3 * u, top: '22%', width: 5 * u, height: 5 * u, borderRadius: '50%', background: '#1f7155' }} />
              <div style={{ position: 'absolute', left: 3 * u, top: '48%', width: 14 * u, height: '14%', borderRadius: u, background: '#1d1d22' }} />
              <div style={{ position: 'absolute', left: 3 * u, top: '72%', width: 18 * u, height: '10%', borderRadius: u, background: '#b9b9c2' }} />
            </div>
          ))}
          {bar(4.55, 57.5, 30, 1.6, '#1d1d22')}
          {[90, 88, 90, 60].map((width, i) => <div key={i}>{bar(4.55, 61 + i * 2.3, width, 1.1, '#c4c4cc')}</div>)}
          {bar(4.55, 72, 20, 1.6, '#1d1d22')}
          {[0, 1, 2].map((i) => (
            <div key={i}>
              <div style={box(4.55, 75.2 + i * 3.5, 4, 1.85, { background: '#1f7155', borderRadius: '50%' })} />
              {bar(11.5, 75.6 + i * 3.5, [62, 54, 66][i], 1.1, '#3a3a40')}
            </div>
          ))}
          <div style={box(4.55, 90.37, 90.9, 4.82, { background: '#206f55', borderRadius: 999 })} />
        </>
      )}
    </div>
  );
}

function MockWatch({ w }: { w: number }) {
  const u = w / 100;
  return (
    <div style={{ width: '100%', height: '100%', background: '#000', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 * u }}>
      <div style={{ width: 46 * u, height: 46 * u, borderRadius: '50%', border: `${7 * u}px solid #46d38a`, borderRightColor: '#1f4d38' }} />
      <div style={{ width: 52 * u, height: 9 * u, borderRadius: 5 * u, background: '#f2f2f4' }} />
      <div style={{ width: 34 * u, height: 5 * u, borderRadius: 3 * u, background: '#6f6f78' }} />
    </div>
  );
}

function WatchView({ el, project, locale, mock }: { el: DeviceElement; project: Project; locale: string; mock?: boolean }) {
  const model = watchModelOf(el);
  const spec = WATCH_MODELS[model];
  const band = watchBandOf(el);
  const capture = el.scene ? project.captures[locale]?.[el.scene] : undefined;
  const screen = (width: number) => (mock && !capture ? <MockWatch w={width} /> : capture ? (
    <img src={fileUrl(project, capture.file, capture.sha)} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
  ) : (
    <div className="comp-missing" style={{ fontSize: width * 0.085, padding: width * 0.06 }}>
      <strong>{t('Missing capture')}</strong>
      <span>{locale} / {el.scene || t('no capture')}</span>
    </div>
  ));
  const tilted = !!(el.tiltX || el.tiltY);
  if (el.bezel === 'none') {
    const radius = (el.w * spec.screenRect.r) / spec.screenRect.w;
    if (tilted) {
      const cam = camera(el.w, el.h, el.rotation, el.tiltX, el.tiltY);
      return (
        <div data-el={el.id} data-type="device" style={{ position: 'absolute', left: el.x, top: el.y, width: el.w, height: el.h, opacity: el.opacity }}>
          <div style={{ ...planeStyle(cam, { x: 0, y: 0, w: el.w, h: el.h }), borderRadius: radius, overflow: 'hidden', background: '#000', boxShadow: el.shadow ? `0 ${el.w * 0.05}px ${el.w * 0.12}px rgba(0,0,0,.35)` : undefined }}>
            {screen(el.w)}
          </div>
        </div>
      );
    }
    return (
      <div data-el={el.id} data-type="device" style={{ ...boxStyle(el), borderRadius: radius, overflow: 'hidden', background: '#000', boxShadow: el.shadow ? `0 ${el.w * 0.05}px ${el.w * 0.12}px rgba(0,0,0,.35)` : undefined }}>
        {screen(el.w)}
      </div>
    );
  }
  const view = watchView(model, band);
  const k = el.w / view.w;
  const s = spec.screenRect;
  const display = (
    <div style={{ position: 'absolute', left: (s.x - view.x) * k, top: (s.y - view.y) * k, width: s.w * k, height: s.h * k, clipPath: `path('${squircle(0, 0, s.w * k, s.h * k, s.r * k)}')`, overflow: 'hidden', background: '#000' }}>
      {screen(s.w * k)}
    </div>
  );
  if (tilted) {
    return (
      <Watch3D
        id={el.id} x={el.x} y={el.y} w={el.w} h={el.h} rotation={el.rotation} tiltX={el.tiltX ?? 0} tiltY={el.tiltY ?? 0} opacity={el.opacity}
        shadow={el.shadow} model={model} finish={watchFinishOf(el)} band={band} bandColor={el.bandColor}
      >
        {display}
      </Watch3D>
    );
  }
  return (
    <div data-el={el.id} data-type="device" style={boxStyle(el)}>
      <WatchArt model={model} finish={watchFinishOf(el)} band={band} bandColor={el.bandColor} uid={`w-${el.id}`} shadow={el.shadow} />
      {display}
    </div>
  );
}

function GraphicView({ el }: { el: GraphicElement }) {
  const g = graphicById(el.graphic);
  return (
    <div data-el={el.id} data-type="graphic" style={{ ...boxStyle(el), color: el.color }}>
      <svg
        viewBox={g.viewBox.join(' ')}
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
        fill="currentColor"
        style={{ display: 'block', transform: el.flipX ? 'scaleX(-1)' : undefined }}
        dangerouslySetInnerHTML={{ __html: g.body }}
      />
    </div>
  );
}

function DeviceView({ el, project, locale, mock }: { el: DeviceElement; project: Project; locale: string; mock?: boolean }) {
  if (el.device === 'watch') return <WatchView el={el} project={project} locale={locale} mock={mock} />;
  const fmt = formatOf(project);
  const isPhone = fmt.id.startsWith('iphone');
  const hasBezel = el.bezel !== 'none';
  const screenW = hasBezel ? el.w / (1 + 2 * DEVICE_BEZEL_RATIO) : el.w;
  const bezel = hasBezel ? screenW * DEVICE_BEZEL_RATIO : 0;
  const screenH = (screenW * fmt.height) / fmt.width;
  const screenRadius = screenW * (isPhone ? 0.128 : 0.045);
  const colors = BEZELS[el.bezel] ?? BEZELS.black;
  const capture = el.scene ? project.captures[locale]?.[el.scene] : undefined;
  const shadow = el.shadow ? `0 ${el.w * 0.045}px ${el.w * 0.11}px rgba(0,0,0,.38), 0 ${el.w * 0.01}px ${el.w * 0.025}px rgba(0,0,0,.25)` : undefined;

  const tilted = !!(el.tiltX || el.tiltY);
  const screen = (
    <div
      style={{
        position: hasBezel && !tilted ? 'absolute' : 'relative', left: hasBezel && !tilted ? bezel : undefined, top: hasBezel && !tilted ? bezel : undefined, width: screenW, height: screenH,
        borderRadius: screenRadius, overflow: 'hidden', background: '#0b0b0d',
      }}
    >
      {mock && !capture ? (
        <MockScreen w={screenW} variant={Math.max(0, project.scenes.indexOf(el.scene)) % 2} />
      ) : capture ? (
        <img src={fileUrl(project, capture.file, capture.sha)} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      ) : (
        <div className="comp-missing" style={{ fontSize: screenW * 0.06, padding: screenW * 0.08 }}>
          <strong>{t('Missing capture')}</strong>
          <span>{locale} / {el.scene || t('no capture')}</span>
        </div>
      )}
      {isPhone && hasBezel && (
        <div
          style={{
            position: 'absolute', left: '50%', top: screenH * 0.0125, width: screenW * 0.285, height: screenH * 0.0385,
            transform: 'translateX(-50%)', borderRadius: screenH, background: '#000',
          }}
        />
      )}
    </div>
  );

  if (tilted && hasBezel) {
    return (
      <Phone3D
        id={el.id} x={el.x} y={el.y} w={el.w} h={el.h} rotation={el.rotation} tiltX={el.tiltX ?? 0} tiltY={el.tiltY ?? 0} opacity={el.opacity}
        bezel={el.bezel} shadow={el.shadow} tablet={!isPhone} frame={bezel} radius={screenRadius + bezel} body={colors.body} edge={colors.edge}
      >
        {screen}
      </Phone3D>
    );
  }
  if (tilted) {
    // Screen only: a plane without thickness.
    const cam = camera(el.w, el.h, el.rotation, el.tiltX, el.tiltY);
    return (
      <div data-el={el.id} data-type="device" style={{ position: 'absolute', left: el.x, top: el.y, width: el.w, height: el.h, opacity: el.opacity }}>
        <div style={{ ...planeStyle(cam, { x: 0, y: 0, w: el.w, h: el.h }), borderRadius: screenRadius, boxShadow: shadow }}>{screen}</div>
      </div>
    );
  }

  return (
    <div
      data-el={el.id}
      data-type="device"
      style={{
        ...boxStyle(el),
        borderRadius: screenRadius + bezel,
        background: hasBezel ? colors.body : undefined,
        boxShadow: [shadow, hasBezel ? `inset 0 0 0 ${Math.max(1, bezel * 0.22)}px ${colors.edge}` : undefined].filter(Boolean).join(', ') || undefined,
      }}
    >
      {screen}
    </div>
  );
}

function ImageView({ el, project }: { el: ImageElement; project: Project }) {
  const shadow = el.dropShadow ? `drop-shadow(0 ${el.dropShadow.y}px ${el.dropShadow.blur}px ${el.dropShadow.color})` : undefined;
  return (
    <div data-el={el.id} data-type="image" style={{ ...boxStyle(el), filter: shadow }}>
      <div style={{ width: '100%', height: '100%', borderRadius: el.radius, overflow: 'hidden' }}>
        <img
          src={fileUrl(project, el.file)}
          alt=""
          draggable={false}
          style={{ width: '100%', height: '100%', objectFit: el.fit, display: 'block', transform: el.flipX ? 'scaleX(-1)' : undefined }}
        />
      </div>
    </div>
  );
}

/** Piece of a capture lifted from the phone: card, button, list row. */
function CutoutView({ el, project, locale, mock }: { el: CutoutElement; project: Project; locale: string; mock?: boolean }) {
  const capture = el.scene ? project.captures[locale]?.[el.scene] : undefined;
  const src = cutoutSource(project, el, locale).rect;
  const size = captureSize(project, el.scene, locale);
  const k = el.w / Math.max(1e-6, src.w * size.width);
  const place: CSSProperties = {
    position: 'absolute', left: -src.x * size.width * k, top: -src.y * size.height * k, width: size.width * k, height: size.height * k, maxWidth: 'none', display: 'block',
  };
  const radius = el.ellipse ? '50%' : el.radius;
  const shadow = el.dropShadow ? `0 ${el.dropShadow.y}px ${el.dropShadow.blur}px ${el.dropShadow.color}` : undefined;
  const face: CSSProperties = { borderRadius: radius, overflow: 'hidden', background: '#0b0b0d', boxShadow: shadow };
  const content = (
    <>
      {mock && !capture ? (
        <div style={place}><MockScreen w={size.width * k} variant={Math.max(0, project.scenes.indexOf(el.scene)) % 2} /></div>
      ) : capture ? (
        <img src={fileUrl(project, capture.file, capture.sha)} alt="" draggable={false} style={place} />
      ) : (
        <div className="comp-missing" style={{ fontSize: el.w * 0.07, padding: el.w * 0.06 }}>
          <strong>{t('Missing capture')}</strong>
          <span>{locale} / {el.scene || t('no capture')}</span>
        </div>
      )}
      {!!el.strokeWidth && el.strokeColor && <div style={{ position: 'absolute', inset: 0, borderRadius: radius, boxShadow: `inset 0 0 0 ${el.strokeWidth}px ${el.strokeColor}` }} />}
    </>
  );
  if (el.tiltX || el.tiltY) {
    const cam = camera(el.w, el.h, el.rotation, el.tiltX, el.tiltY);
    return (
      <div data-el={el.id} data-type="cutout" style={{ position: 'absolute', left: el.x, top: el.y, width: el.w, height: el.h, opacity: el.opacity }}>
        <div style={{ ...planeStyle(cam, { x: 0, y: 0, w: el.w, h: el.h }), ...face }}>{content}</div>
      </div>
    );
  }
  return (
    <div data-el={el.id} data-type="cutout" style={{ ...boxStyle(el), ...face }}>
      {content}
    </div>
  );
}

function ShapeView({ el }: { el: ShapeElement }) {
  const path = shapePath(el, el.w, el.h);
  const filter = [
    el.blur ? `blur(${el.blur}px)` : '',
    el.dropShadow ? `drop-shadow(0 ${el.dropShadow.y}px ${el.dropShadow.blur}px ${el.dropShadow.color})` : '',
  ].filter(Boolean).join(' ') || undefined;
  const stroke = el.strokeWidth && el.strokeColor ? { width: el.strokeWidth, color: el.strokeColor } : null;
  if (!path) {
    return (
      <div
        data-el={el.id}
        data-type="shape"
        style={{ ...boxStyle(el), filter, background: fillCss(el.fill), borderRadius: shapeRadius(el, el.w, el.h), boxShadow: stroke ? `inset 0 0 0 ${stroke.width}px ${stroke.color}` : undefined }}
      />
    );
  }
  // The fill is CSS (gradients included) clipped to the path; the outline is drawn at
  // double thickness and stays inside the same clip.
  return (
    <div data-el={el.id} data-type="shape" style={{ ...boxStyle(el), filter }}>
      <div style={{ position: 'absolute', inset: 0, background: fillCss(el.fill), clipPath: `path(${path.evenodd ? 'evenodd, ' : ''}'${path.d}')` }}>
        {stroke && (
          <svg width={el.w} height={el.h} style={{ position: 'absolute', left: 0, top: 0, display: 'block' }}>
            <path d={path.d} fill="none" stroke={stroke.color} strokeWidth={stroke.width * 2} strokeLinejoin="round" />
          </svg>
        )}
      </div>
    </div>
  );
}

/** Enlarged crop of a capture, centered on the chosen point. */
function LensView({ el, project, locale, mock }: { el: LensElement; project: Project; locale: string; mock?: boolean }) {
  const fmt = formatOf(project);
  const capture = el.scene ? project.captures[locale]?.[el.scene] : undefined;
  const iw = el.w * el.zoom;
  const ih = iw * (capture ? capture.height / capture.width : fmt.height / fmt.width);
  // The chosen point is in the center, but the image always covers the magnifier.
  const fit = (size: number, image: number, focus: number) => (image <= size ? (size - image) / 2 : Math.min(0, Math.max(size - image, size / 2 - focus * image)));
  const place: CSSProperties = { position: 'absolute', left: fit(el.w, iw, el.focusX), top: fit(el.h, ih, el.focusY), width: iw, height: ih, maxWidth: 'none', display: 'block' };
  const radius = el.ellipse ? '50%' : el.radius;
  return (
    <div
      data-el={el.id}
      data-type="lens"
      style={{ ...boxStyle(el), borderRadius: radius, overflow: 'hidden', background: '#0b0b0d', boxShadow: el.shadow ? `0 ${el.w * 0.05}px ${el.w * 0.14}px rgba(0,0,0,.4), 0 ${el.w * 0.01}px ${el.w * 0.03}px rgba(0,0,0,.25)` : undefined }}
    >
      {mock && !capture ? (
        <div style={place}><MockScreen w={iw} variant={Math.max(0, project.scenes.indexOf(el.scene)) % 2} /></div>
      ) : capture ? (
        <img src={fileUrl(project, capture.file, capture.sha)} alt="" draggable={false} style={place} />
      ) : (
        <div className="comp-missing" style={{ fontSize: el.w * 0.07, padding: el.w * 0.08 }}>
          <strong>{t('Missing capture')}</strong>
          <span>{locale} / {el.scene || t('no capture')}</span>
        </div>
      )}
      {!!el.strokeWidth && el.strokeColor && <div style={{ position: 'absolute', inset: 0, borderRadius: radius, boxShadow: `inset 0 0 0 ${el.strokeWidth}px ${el.strokeColor}` }} />}
    </div>
  );
}

/**
 * Background image: a direct child of the composition, before the elements. It has
 * no `data-el` and does not receive the pointer: on the canvas only its own mode
 * moves it (see Stage).
 */
function BackgroundView({ project, bg }: { project: Project; bg: BackgroundImage }) {
  const img = (
    <img
      src={fileUrl(project, bg.file)}
      alt=""
      draggable={false}
      style={{ position: 'absolute', left: bg.x, top: bg.y, width: bg.w, height: bg.h, maxWidth: 'none', display: 'block', opacity: bg.opacity }}
    />
  );
  if (!bg.repeat) return <div data-bg style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>{img}</div>;
  const fmt = formatOf(project);
  return (
    <div data-bg style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {project.frames.map((f, i) => (
        <div key={f.id} style={{ position: 'absolute', left: frameX(project, i), top: 0, width: fmt.width, height: fmt.height, overflow: 'hidden' }}>{img}</div>
      ))}
    </div>
  );
}

export interface CompositionProps {
  project: Project;
  locale: string;
  /** Background during a drag, not saved yet. */
  backgroundOverride?: Partial<BackgroundImage> | null;
  /** Dims the elements while working on the background. */
  dimElements?: boolean;
  /** Elements replaced during a drag, not saved yet. */
  overrides?: Record<string, Partial<Element>>;
  /** Shows placeholder screens instead of the missing captures (template thumbnails). */
  mock?: boolean;
}

export const Composition = memo(function Composition({ project: raw, locale, overrides, mock, backgroundOverride, dimElements }: CompositionProps) {
  // The canvas is memoized: it redraws on its own when the interface language changes.
  useLang();
  // Tweaks for this language and cutouts that follow the anchors.
  const project = resolveForLocale(raw, locale);
  const size = canvasSize(project);
  const texts = project.texts[locale] ?? {};
  const bg = project.backgroundImage ? (backgroundOverride ? { ...project.backgroundImage, ...backgroundOverride } : project.backgroundImage) : null;
  return (
    <div className="comp" data-comp style={{ position: 'relative', width: size.width, height: size.height, background: fillCss(project.background), overflow: 'hidden' }}>
      {project.fonts.length > 0 && (
        <style>{project.fonts.map((f) => `@font-face{font-family:"${f.family}";src:url("${fileUrl(project, f.file)}");font-display:block;}`).join('\n')}</style>
      )}
      {bg && <BackgroundView project={project} bg={bg} />}
      {/* Box without effects of its own: it is only used to dim all the elements together. */}
      <div data-layers style={{ position: 'absolute', inset: 0, opacity: dimElements ? 0.4 : undefined, transition: 'opacity .15s' }}>
        {project.elements.map((base) => {
          const el = overrides?.[base.id] ? ({ ...base, ...overrides[base.id] } as Element) : base;
          if (el.hidden) return null;
          switch (el.type) {
            case 'text':
              return <TextView key={el.id} el={el} text={texts[el.id] ?? ''} />;
            case 'device':
              return <DeviceView key={el.id} el={el} project={project} locale={locale} mock={mock} />;
            case 'image':
              return <ImageView key={el.id} el={el} project={project} />;
            case 'shape':
              return <ShapeView key={el.id} el={el} />;
            case 'graphic':
              return <GraphicView key={el.id} el={el} />;
            case 'lens':
              return <LensView key={el.id} el={el} project={project} locale={locale} mock={mock} />;
            case 'cutout':
              return <CutoutView key={el.id} el={el} project={project} locale={locale} mock={mock} />;
          }
        })}
      </div>
    </div>
  );
});
