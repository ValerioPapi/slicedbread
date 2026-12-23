// The images as the store shows them: separate crops, each one its own portion of
// the continuous composition.

import { Project, canvasSize, formatOf, frameX } from '../shared/model.ts';
import { Composition } from './Composition.tsx';

export function FrameCrop({ project, locale, index, width, radius, mock }: { project: Project; locale: string; index: number; width: number; radius: number; mock?: boolean }) {
  const fmt = formatOf(project);
  const scale = width / fmt.width;
  return (
    <div className="crop" style={{ width, height: fmt.height * scale, borderRadius: radius, overflow: 'hidden', flex: 'none', position: 'relative' }}>
      <div style={{ transform: `scale(${scale}) translateX(${-frameX(project, index)}px)`, transformOrigin: '0 0', width: 'max-content' }}>
        <Composition project={project} locale={locale} mock={mock} />
      </div>
    </div>
  );
}

/**
 * Thumbnail of all the images with a single composition, clipped to rounded
 * rectangles. PreviewStrip draws a whole one per image: in a list of templates that
 * means four times the nodes. The gap between the images is the project's, scaled;
 * if it is too narrow to be seen, it falls back to separate crops.
 */
export function ThumbStrip({ project, locale, frameWidth, gap, radius, mock }: { project: Project; locale: string; frameWidth: number; gap: number; radius: number; mock?: boolean }) {
  const fmt = formatOf(project);
  const scale = frameWidth / fmt.width;
  if (project.frames.length > 1 && project.cropGap * scale < 2) {
    return <PreviewStrip project={project} locale={locale} frameWidth={frameWidth} gap={gap} radius={radius} mock={mock} />;
  }
  const size = canvasSize(project);
  const r = radius / scale;
  // If the scaled project gap is narrower than the requested one, each crop gives up
  // a sliver on its sides: the images still look separate at a glance.
  const inset = Math.max(0, (gap / scale - project.cropGap) / 2);
  const w = fmt.width - 2 * inset;
  const clip = project.frames
    .map((_, i) => {
      const x = frameX(project, i) + inset;
      return `M${x + r} 0h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${fmt.height - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(fmt.height - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
    })
    .join('');
  return (
    <div style={{ width: size.width * scale, height: size.height * scale, flex: 'none', overflow: 'hidden', contain: 'strict' }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0', width: size.width, height: size.height, clipPath: `path('${clip}')` }}>
        <Composition project={project} locale={locale} mock={mock} />
      </div>
    </div>
  );
}

export function PreviewStrip({ project, locale, frameWidth, gap, radius, count, mock }: { project: Project; locale: string; frameWidth: number; gap: number; radius?: number; count?: number; mock?: boolean }) {
  const frames = project.frames.slice(0, count ?? project.frames.length);
  return (
    <div style={{ display: 'flex', gap }}>
      {frames.map((f, i) => (
        <FrameCrop key={f.id} project={project} locale={locale} index={i} width={frameWidth} radius={radius ?? frameWidth * 0.07} mock={mock} />
      ))}
    </div>
  );
}
