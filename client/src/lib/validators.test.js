import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SLUG_RE,
  FIELD_NAME_RE,
  RESERVED_FIELD_NAMES,
  validateSlug,
  suggestSlug,
  validateFieldName,
  validateRecordCount,
  validateSchemaRows,
} from './validators.js';

test('validateSlug accepts valid slugs', () => {
  for (const s of ['users', 'a', 'my-api-2', '123', 'a'.repeat(40)]) {
    assert.equal(validateSlug(s), null, s);
  }
});

test('validateSlug rejects invalid slugs', () => {
  for (const s of ['', 'Users', '-a', 'a-', 'a--b', 'a_b', 'a b', 'a'.repeat(41), undefined, 5]) {
    assert.equal(typeof validateSlug(s), 'string', String(s));
  }
});

test('SLUG_RE and FIELD_NAME_RE match the contract', () => {
  assert.equal(SLUG_RE.source, '^[a-z0-9]+(-[a-z0-9]+)*$');
  assert.equal(FIELD_NAME_RE.source, '^[A-Za-z_][A-Za-z0-9_]{0,39}$');
  assert.deepEqual([...RESERVED_FIELD_NAMES], ['__proto__', 'constructor', 'prototype']);
});

test('suggestSlug normalises names', () => {
  assert.equal(suggestSlug('My Cool API!'), 'my-cool-api');
  assert.equal(suggestSlug('  --Users--  '), 'users');
  assert.equal(suggestSlug('Café Münster'), 'cafe-munster');
});

test('suggestSlug caps at 40 characters without trailing hyphen', () => {
  assert.equal(suggestSlug('a'.repeat(60)), 'a'.repeat(40));
  const name = `${'a'.repeat(39)} bbbb`;
  const out = suggestSlug(name);
  assert.equal(out, 'a'.repeat(39));
  assert.equal(validateSlug(out), null);
});

test('suggestSlug returns empty string for symbols-only or empty names', () => {
  assert.equal(suggestSlug('!!! ???'), '');
  assert.equal(suggestSlug(''), '');
  assert.equal(suggestSlug(undefined), '');
});

test('suggestSlug output is valid whenever a letter or digit exists', () => {
  for (const n of ['Ünï', 'x', '9 lives', 'a!!!b']) {
    assert.equal(validateSlug(suggestSlug(n)), null, n);
  }
});

test('validateFieldName accepts and rejects by regex', () => {
  for (const n of ['id', '_x', 'A1_b', 'a'.repeat(40)]) assert.equal(validateFieldName(n, [n]), null, n);
  for (const n of ['', '1a', 'a-b', 'a b', 'a'.repeat(41)]) {
    assert.equal(typeof validateFieldName(n, [n]), 'string', n);
  }
});

test('validateFieldName rejects reserved names and duplicates', () => {
  for (const n of RESERVED_FIELD_NAMES) assert.match(validateFieldName(n, [n]), /reserved/);
  assert.match(validateFieldName('a', ['a', 'b', 'a']), /Duplicate/);
  assert.equal(validateFieldName('a', ['a', 'b']), null);
});

test('validateRecordCount', () => {
  for (const n of [1, 10, 50, '25']) assert.equal(validateRecordCount(n), null, String(n));
  for (const n of [0, 51, 1.5, -1, '', 'abc', NaN, null, undefined]) {
    assert.equal(typeof validateRecordCount(n), 'string', String(n));
  }
});

test('validateSchemaRows', () => {
  const ok = [
    { key: '1', name: 'id', type: 'id' },
    { key: '2', name: 'email', type: 'email' },
  ];
  assert.deepEqual(validateSchemaRows(ok), { valid: true, rowErrors: [null, null], error: null });

  assert.equal(validateSchemaRows([]).valid, false);
  assert.equal(typeof validateSchemaRows([]).error, 'string');

  const dup = validateSchemaRows([
    { key: '1', name: 'a', type: 'id' },
    { key: '2', name: 'a', type: 'id' },
  ]);
  assert.equal(dup.valid, false);
  assert.equal(typeof dup.rowErrors[0], 'string');
  assert.equal(typeof dup.rowErrors[1], 'string');

  assert.equal(validateSchemaRows([{ key: '1', name: 'a', type: '' }]).valid, false);

  const tooMany = Array.from({ length: 21 }, (_, i) => ({ key: String(i), name: `f${i}`, type: 'id' }));
  assert.equal(validateSchemaRows(tooMany).valid, false);
});
