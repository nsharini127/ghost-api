import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOUR_STEPS, TOUR_SEEN_KEY, resolveSteps } from './tour.js';

test('tour: key and seven steps in exact order with exact texts', () => {
  assert.equal(TOUR_SEEN_KEY, 'ghost-api:tourSeen');
  assert.deepEqual(
    TOUR_STEPS.map((s) => s.text),
    [
      'These are your haunted APIs. Three demo ones are ready to try.',
      'Summon your own: name it and pick the fields you need.',
      'Your live mock link. Use it in your app like a real API.',
      'Call it once and see the data.',
      'Possess it: add delays, errors and vanishing fields.',
      'Fire 20 requests and watch how your API misbehaves.',
      'Every call is recorded here.',
    ],
  );
  assert.deepEqual(
    TOUR_STEPS.map((s) => s.id),
    ['sidebar', 'new', 'url', 'summon', 'chaos', 'storm', 'logs'],
  );
});

test('tour: selectors are data-tour attributes and ids unique', () => {
  for (const s of TOUR_STEPS) assert.match(s.selector, /^\[data-tour="[a-z-]+"\]$/);
  assert.equal(new Set(TOUR_STEPS.map((s) => s.id)).size, TOUR_STEPS.length);
});

test('resolveSteps: skips missing targets and keeps order', () => {
  const missing = new Set(['[data-tour="summon"]', '[data-tour="tab-logs"]']);
  const out = resolveSteps((sel) => !missing.has(sel));
  assert.deepEqual(out.map((s) => s.id), ['sidebar', 'new', 'url', 'chaos', 'storm']);
  assert.deepEqual(resolveSteps(() => false), []);
  assert.equal(resolveSteps(() => true).length, 7);
});

test('tour.js does not import driver.js or react', () => {
  const src = readFileSync(new URL('./tour.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /driver\.js|from\s+['"]react/);
});
