import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChaosTags } from './chaosTags.js';

const NONE = [{ kind: 'none', label: 'none', value: null }];

test('none, empty, whitespace and non-strings yield a single none item', () => {
  for (const v of ['none', '', '   ', undefined, null, 5]) {
    assert.deepEqual(parseChaosTags(v), NONE);
  }
});

test('parses single tags', () => {
  assert.deepEqual(parseChaosTags('delay=1200ms'), [{ kind: 'delay', label: 'delay 1200ms', value: 1200 }]);
  assert.deepEqual(parseChaosTags('error=503'), [{ kind: 'error', label: 'error 503', value: 503 }]);
  assert.deepEqual(parseChaosTags('missing=4'), [{ kind: 'missing', label: 'missing 4', value: 4 }]);
});

test('parses combined tags with and without a space after the comma', () => {
  const expected = [
    { kind: 'delay', label: 'delay 1200ms', value: 1200 },
    { kind: 'missing', label: 'missing 4', value: 4 },
  ];
  assert.deepEqual(parseChaosTags('delay=1200ms, missing=4'), expected);
  assert.deepEqual(parseChaosTags('delay=1200ms,missing=4'), expected);
});

test('skips unknown tags and keeps known ones', () => {
  assert.deepEqual(parseChaosTags('foo=1, error=500, delay=x'), [
    { kind: 'error', label: 'error 500', value: 500 },
  ]);
});

test('only unknown tags yields none', () => {
  assert.deepEqual(parseChaosTags('foo=1, bar'), NONE);
});
