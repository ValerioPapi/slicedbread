import assert from 'node:assert/strict';
import test from 'node:test';
import { type CapturePlan, localeArguments, planProblems, scenesForLocale } from '../shared/capture-plan.ts';

const plan = (over: Partial<CapturePlan> = {}): CapturePlan => ({ app: 'A.app', locales: ['en-US', 'it'], scenes: [{ name: 'home', steps: [{ wait: 'home.title' }] }], ...over });

test('a correct plan has no problems', () => {
  assert.deepEqual(planProblems(plan()), []);
});

test('the errors of a plan come out all together, with the exact place', () => {
  const bad = { ...plan(), locale: 'it', scenes: [{ name: 'Home', steps: [{ tapp: 'x' }, { tap: { label: { it: 'Avanti' } } }] }, { name: 'b' }, { name: 'b' }] } as unknown as CapturePlan;
  const found = planProblems(bad).join('\n');
  for (const part of ['unknown field "locale"', 'scenes[0].name', 'scenes[0].steps[0]: unknown field "tapp"', 'scenes[0].steps[1].tap.label: no value for en-US', '"b" is used twice']) assert.ok(found.includes(part), part);
  assert.deepEqual(planProblems([] as unknown as CapturePlan), ['The plan must be a JSON object']);
});

test('translated labels are chosen by language, also from a code without a country', () => {
  const p = plan({ scenes: [{ name: 'home', steps: [{ tap: { label: { en: 'Settings', it: 'Impostazioni' }, type: 'button' } }], anchors: { card: { contains: { en: 'Trip', it: 'Gita' } } } }] });
  assert.deepEqual(planProblems(p), []);
  assert.deepEqual(scenesForLocale(p, 'en-US'), [{ name: 'home', steps: [{ tap: { label: 'Settings', type: 'button' } }], anchors: { card: { contains: 'Trip' } } }]);
  assert.match(JSON.stringify(scenesForLocale(p, 'it')), /Impostazioni.*Gita/);
});

test('the text to type can change with the language too', () => {
  const p = plan({ scenes: [{ name: 'home', steps: [{ type: { en: 'A long walk', it: 'Una passeggiata' }, into: 'answer' }] }] });
  assert.deepEqual(planProblems(p), []);
  assert.deepEqual(scenesForLocale(p, 'it'), [{ name: 'home', steps: [{ type: 'Una passeggiata', into: 'answer' }] }]);
  assert.match(planProblems({ ...p, locales: ['en-US', 'fr'] }).join(), /no value for fr/);
});

test('each language opens the app in its own country', () => {
  assert.deepEqual(localeArguments('it'), ['-AppleLanguages', '(it)', '-AppleLocale', 'it_IT']);
  assert.deepEqual(localeArguments('en-GB'), ['-AppleLanguages', '(en-GB)', '-AppleLocale', 'en_GB']);
  assert.deepEqual(localeArguments('zh-Hans'), ['-AppleLanguages', '(zh-Hans)', '-AppleLocale', 'zh_CN']);
});
