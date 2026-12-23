// Measures the texts rendered in the DOM. Used by the editor (live checks) and by
// the export renderer (checks on all languages).

import type { TextMeasure } from '../shared/checks.ts';

const fits = (box: HTMLElement, inner: HTMLElement) => inner.offsetHeight <= box.clientHeight + 1 && inner.scrollWidth <= box.clientWidth + 1;

/**
 * Font size for a box with fitting ([data-fit]): the largest between the minimum and
 * the nominal one that fits. Without fitting it restores the nominal one.
 * The other text sizes are in em and shrink together.
 */
export function fitText(box: HTMLElement): void {
  const inner = box.querySelector<HTMLElement>('.comp-text');
  const size = Number(box.dataset.size);
  if (!inner || !(size > 0)) return;
  inner.style.fontSize = `${size}px`;
  if (!box.dataset.fit) {
    delete box.dataset.fitted;
    return;
  }
  const min = Math.min(size, Math.max(4, Number(box.dataset.min) || size * 0.6));
  if (fits(box, inner)) {
    box.dataset.fitted = String(size);
    return;
  }
  let lo = min, hi = size;
  inner.style.fontSize = `${lo}px`;
  if (fits(box, inner)) {
    while (hi - lo > 0.5) {
      const mid = (lo + hi) / 2;
      inner.style.fontSize = `${mid}px`;
      if (fits(box, inner)) lo = mid;
      else hi = mid;
    }
  }
  const final = Math.floor(lo * 2) / 2;
  inner.style.fontSize = `${final}px`;
  box.dataset.fitted = String(final);
}

export function fitAll(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('[data-type="text"][data-fit]').forEach(fitText);
}

/** @param root the [data-comp] node; @param scale the scale factor applied to the node. */
export function measureTexts(root: HTMLElement, scale: number): TextMeasure[] {
  fitAll(root);
  const origin = root.getBoundingClientRect();
  const out: TextMeasure[] = [];
  root.querySelectorAll<HTMLElement>('[data-type="text"]').forEach((box) => {
    const inner = box.querySelector<HTMLElement>('.comp-text');
    if (!inner) return;
    const overflow = !fits(box, inner);
    const range = document.createRange();
    // Two-layer text (fills per line): only the letters layer is measured.
    range.selectNodeContents(inner.querySelector('.comp-text-fg') ?? inner);
    const lines = Array.from(range.getClientRects()).map((r) => ({
      x: (r.left - origin.left) / scale,
      y: (r.top - origin.top) / scale,
      w: r.width / scale,
      h: r.height / scale,
    }));
    const fontSize = Number(box.dataset.fitted ?? box.dataset.size) || undefined;
    out.push({ elementId: box.dataset.el!, overflow, lines, fontSize });
  });
  return out;
}

export async function waitForAssets(root: HTMLElement): Promise<void> {
  await document.fonts.ready;
  await Promise.all(
    Array.from(root.querySelectorAll('img')).map((img) =>
      img.complete && img.naturalWidth > 0
        ? img.decode().catch(() => undefined)
        : new Promise<void>((resolve) => {
            img.addEventListener('load', () => resolve(), { once: true });
            img.addEventListener('error', () => resolve(), { once: true });
          }),
    ),
  );
  await document.fonts.ready;
}
