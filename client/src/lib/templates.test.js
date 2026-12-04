import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, templateRows } from './templates.js';
import { validateFieldName } from './validators.js';

const FIELD_TYPES = [
  'id', 'uuid', 'string', 'number', 'boolean', 'name', 'firstName', 'lastName', 'username', 'email',
  'phone', 'avatar', 'image', 'url', 'address', 'city', 'country', 'company', 'jobTitle', 'product',
  'price', 'rating', 'date', 'sentence', 'paragraph', 'color',
];

test('templates: four in order with exact labels', () => {
  assert.deepEqual(TEMPLATES.map((t) => t.label), ['Blank', 'Users', 'Products', 'Blog posts']);
});

test('templates: non-blank fields are valid, typed and unique', () => {
  for (const t of TEMPLATES.filter((x) => x.id !== 'blank')) {
    const names = t.fields.map((f) => f.name);
    assert.equal(new Set(names).size, names.length, t.id);
    for (const f of t.fields) {
      assert.equal(validateFieldName(f.name, names), null, `${t.id}.${f.name}`);
      assert.ok(FIELD_TYPES.includes(f.type), `${t.id}.${f.type}`);
    }
  }
  const blank = TEMPLATES[0];
  assert.equal(blank.fields.length, 1);
  assert.ok(FIELD_TYPES.includes(blank.fields[0].type));
});

test('templates: Products has a color field', () => {
  const p = TEMPLATES.find((t) => t.id === 'products');
  assert.ok(p.fields.some((f) => f.type === 'color'));
});

test('templateRows: unique keys and copied values', () => {
  let n = 0;
  const rows = templateRows(TEMPLATES[1], () => `k${n++}`);
  assert.equal(rows.length, 5);
  assert.equal(new Set(rows.map((r) => r.key)).size, 5);
  assert.deepEqual(rows[0], { key: 'k0', name: 'id', type: 'id' });
});
