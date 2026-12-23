// Compares two export folders, image by image, tolerating the noise of the
// graphics card.
//
//   npx tsx tests/export-diff.ts <folder before> <folder after>
//
// Why it is needed: the same project exported twice does not give byte-identical
// PNGs. Chrome draws with the graphics card, and the result changes by one level
// out of 255 over wide areas, plus a few pixels on slanted edges. Measured on
// December 14, 2026 on 24 images of 1320×2868, the same version against itself:
// maximum difference 40/255, at most 174 pixels beyond 16/255 in one image.
// The thresholds below are above that noise and far below a real change: a text
// moved by one pixel changes thousands of pixels by more than 100/255.
//
// Exits with 1 if an image exceeds the thresholds or is missing on either side.

import fs from 'node:fs';
import path from 'node:path';
import { type Bitmap, decodePng as decode } from '../server/png.ts';

/** Beyond this difference a single pixel is enough to say that the image has changed. */
const MAX_DELTA = 64;
/** Pixels per image allowed beyond NOISY_DELTA. */
const MAX_NOISY_PIXELS = 1000;
const NOISY_DELTA = 16;

function decodePng(file: string): Bitmap {
  return decode(fs.readFileSync(file), file);
}

function pngFiles(dir: string, base = dir): string[] {
  return fs.readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) return pngFiles(full, base);
    return name.endsWith('.png') ? [path.relative(base, full)] : [];
  });
}

const [before, after] = process.argv.slice(2);
if (!before || !after) {
  console.error('Usage: npx tsx tests/export-diff.ts <folder before> <folder after>');
  process.exit(2);
}

const names = [...new Set([...pngFiles(before), ...pngFiles(after)])].sort();
let changed = 0;
let noisy = 0;
for (const name of names) {
  const fileA = path.join(before, name);
  const fileB = path.join(after, name);
  if (!fs.existsSync(fileA) || !fs.existsSync(fileB)) {
    console.log(`CHANGED  ${name}: missing in ${fs.existsSync(fileA) ? 'after' : 'before'}`);
    changed++;
    continue;
  }
  const a = decodePng(fileA);
  const b = decodePng(fileB);
  if (a.width !== b.width || a.height !== b.height || a.channels !== b.channels) {
    console.log(`CHANGED  ${name}: ${a.width}×${a.height} versus ${b.width}×${b.height}`);
    changed++;
    continue;
  }
  let different = 0;
  let overNoise = 0;
  let max = 0;
  for (let i = 0; i < a.data.length; i += a.channels) {
    let delta = 0;
    for (let c = 0; c < a.channels; c++) delta = Math.max(delta, Math.abs(a.data[i + c] - b.data[i + c]));
    if (!delta) continue;
    different++;
    if (delta > NOISY_DELTA) overNoise++;
    if (delta > max) max = delta;
  }
  if (max > MAX_DELTA || overNoise > MAX_NOISY_PIXELS) {
    console.log(`CHANGED  ${name}: ${different} different pixels, ${overNoise} beyond ${NOISY_DELTA}/255, maximum difference ${max}/255`);
    changed++;
  } else if (different) {
    console.log(`noise    ${name}: ${different} different pixels, ${overNoise} beyond ${NOISY_DELTA}/255, maximum difference ${max}/255`);
    noisy++;
  }
}
console.log(`${names.length} images: ${changed} changed, ${noisy} equal within noise, ${names.length - changed - noisy} identical.`);
process.exit(changed ? 1 : 0);
