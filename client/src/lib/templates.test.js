import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, templateRows, uniqueTemplateIdentity } from './templates.js';
import { suggestSlug, validateFieldName, validateSlug } from './validators.js';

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

test('uniqueTemplateIdentity: unused slug is unchanged', () => {
  const id = { name: 'Users', slug: 'users' };
  assert.deepEqual(uniqueTemplateIdentity(id, ['posts']), id);
  assert.deepEqual(uniqueTemplateIdentity(id, []), id);
});

test('uniqueTemplateIdentity: one collision gives my- prefix', () => {
  assert.deepEqual(uniqueTemplateIdentity({ name: 'Users', slug: 'users' }, ['users']), { name: 'My Users', slug: 'my-users' });
});

test('uniqueTemplateIdentity: chains to -2 and -3', () => {
  const id = { name: 'Products', slug: 'products' };
  assert.deepEqual(uniqueTemplateIdentity(id, ['products', 'my-products']), { name: 'My Products 2', slug: 'my-products-2' });
  assert.deepEqual(
    uniqueTemplateIdentity(id, ['products', 'my-products', 'my-products-2']),
    { name: 'My Products 3', slug: 'my-products-3' },
  );
});

test('uniqueTemplateIdentity: Blog posts and Set input', () => {
  const t = TEMPLATES.find((x) => x.id === 'posts');
  const id = { name: t.name, slug: suggestSlug(t.name) };
  assert.equal(id.slug, 'blog-posts');
  assert.deepEqual(uniqueTemplateIdentity(id, new Set(['blog-posts'])), { name: 'My Blog posts', slug: 'my-blog-posts' });
  assert.deepEqual(
    uniqueTemplateIdentity(id, new Set(['blog-posts', 'my-blog-posts'])),
    { name: 'My Blog posts 2', slug: 'my-blog-posts-2' },
  );
});

test('uniqueTemplateIdentity: result stays within 40 chars and valid', () => {
  const slug = 'a'.repeat(36) + '-bcd'; // 40 chars
  const taken = [slug];
  for (let i = 0; i < 12; i++) {
    const r = uniqueTemplateIdentity({ name: 'X', slug }, taken);
    assert.equal(validateSlug(r.slug), null, r.slug);
    assert.ok(r.slug.length <= 40);
    assert.ok(!taken.includes(r.slug));
    taken.push(r.slug);
  }
  // trimming must not leave a trailing hyphen
  const r = uniqueTemplateIdentity({ name: 'X', slug: 'a'.repeat(36) + '-b' }, ['a'.repeat(36) + '-b']);
  assert.equal(validateSlug(r.slug), null);
});
