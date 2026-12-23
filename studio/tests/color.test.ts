import assert from 'node:assert/strict';
import test from 'node:test';
import { joinAlpha, parseColor, splitAlpha } from '../shared/color.ts';

test('color and opacity are split and put back together', () => {
  assert.deepEqual(splitAlpha('#1f3b2c'), { hex: '#1f3b2c', alpha: 1 });
  assert.deepEqual(splitAlpha('#1f3b2c80'), { hex: '#1f3b2c', alpha: 128 / 255 });
  assert.equal(joinAlpha('#1f3b2c', 1), '#1f3b2c');
  assert.equal(joinAlpha('#1f3b2c', 0.5), '#1f3b2c80');
  assert.equal(joinAlpha('#1f3b2c', 0), '#1f3b2c00');
  assert.equal(joinAlpha('#1f3b2c', 7), '#1f3b2c');
  // A value that is not hexadecimal stays as it is.
  assert.equal(joinAlpha('red', 0.5), 'red');
});

test('eight pasted digits become color plus opacity', () => {
  assert.deepEqual(parseColor('#FFD60A80'), { hex: '#ffd60a', alpha: 128 / 255 });
  assert.deepEqual(parseColor('ffd60a80'), { hex: '#ffd60a', alpha: 128 / 255 });
  assert.deepEqual(parseColor(' #ffd60a '), { hex: '#ffd60a', alpha: null });
  assert.deepEqual(parseColor('#ffd60a00'), { hex: '#ffd60a', alpha: 0 });
});

test('short forms do not count while typing, they do at the end of the edit', () => {
  for (const partial of ['#', '#1', '#1f3', '#1f3b', '#1f3b2', '#1f3b2c8', 'rgb(1,2,3)', 'red', '']) assert.equal(parseColor(partial), null, partial);
  assert.deepEqual(parseColor('#1f3', true), { hex: '#11ff33', alpha: null });
  assert.deepEqual(parseColor('#1f38', true), { hex: '#11ff33', alpha: 0x88 / 255 });
  assert.deepEqual(parseColor('rgb(255, 214, 10)', true), { hex: '#ffd60a', alpha: null });
  assert.deepEqual(parseColor('rgba(255, 214, 10, 0.5)', true), { hex: '#ffd60a', alpha: 0.5 });
  assert.deepEqual(parseColor('rgb(255 214 10 / 25%)', true), { hex: '#ffd60a', alpha: 0.25 });
  assert.equal(parseColor('rgb(1,2)', true), null);
  assert.equal(parseColor('#12345', true), null);
});
