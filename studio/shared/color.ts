// Colors with opacity: in the project they are #rrggbb or #rrggbbaa. In the editor
// the color keeps six digits and the opacity has its own slider.

const HEX6 = /^#[0-9a-f]{6}$/i;

export function splitAlpha(color: string): { hex: string; alpha: number } {
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(color.trim());
  if (!m) return { hex: color, alpha: 1 };
  return { hex: `#${m[1]}`, alpha: m[2] ? parseInt(m[2], 16) / 255 : 1 };
}

export function joinAlpha(hex: string, alpha: number): string {
  if (!HEX6.test(hex) || alpha >= 0.999) return hex;
  return hex + Math.round(Math.min(1, Math.max(0, alpha)) * 255).toString(16).padStart(2, '0');
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const byte = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0');

/**
 * Reads a typed or pasted color. `alpha` is null when the text does not declare it:
 * the caller keeps the one it had.
 *
 * While typing (`loose` false) only six or eight digits count, otherwise `#1f3`
 * halfway through would be taken for a three-digit color. On paste and at the end
 * of the edit (`loose` true) `#rgb`, `#rgba` and `rgb()/rgba()` are valid too.
 */
export function parseColor(input: string, loose = false): { hex: string; alpha: number | null } | null {
  const raw = input.trim().toLowerCase();
  const digits = raw.replace(/^#/, '');
  if (/^[0-9a-f]+$/.test(digits)) {
    if (digits.length === 6) return { hex: `#${digits}`, alpha: null };
    if (digits.length === 8) return { hex: `#${digits.slice(0, 6)}`, alpha: parseInt(digits.slice(6), 16) / 255 };
    if (loose && (digits.length === 3 || digits.length === 4)) {
      const d = [...digits].map((c) => c + c);
      return { hex: `#${d[0]}${d[1]}${d[2]}`, alpha: d[3] ? parseInt(d[3], 16) / 255 : null };
    }
    return null;
  }
  if (!loose) return null;
  const m = /^rgba?\(\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*(?:[,/]\s*([\d.]+)(%)?\s*)?\)$/.exec(raw);
  if (!m) return null;
  const [r, g, b] = [m[1], m[2], m[3]].map(Number);
  if (![r, g, b].every(Number.isFinite)) return null;
  const a = m[4] === undefined ? null : clamp01(Number(m[4]) / (m[5] ? 100 : 1));
  if (a !== null && !Number.isFinite(a)) return null;
  return { hex: `#${byte(r)}${byte(g)}${byte(b)}`, alpha: a };
}
