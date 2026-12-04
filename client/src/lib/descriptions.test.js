import test from 'node:test';
import assert from 'node:assert/strict';
import { describeEndpoint } from './descriptions.js';

test('describeEndpoint: demo slugs', () => {
  assert.equal(describeEndpoint({ slug: 'users', schema: {} }), 'Fake user profiles with avatars');
  assert.equal(describeEndpoint({ slug: 'products' }), 'Product catalog with prices and ratings');
  assert.equal(describeEndpoint({ slug: 'haunted-posts' }), 'Blog posts with chaos already switched on');
});

test('describeEndpoint: schema-derived fallback', () => {
  const mk = (...names) => ({ slug: 'x', schema: Object.fromEntries(names.map((n) => [n, 'string'])) });
  assert.equal(describeEndpoint(mk('id')), 'id');
  assert.equal(describeEndpoint(mk('id', 'name', 'email')), 'id, name, email');
  assert.equal(describeEndpoint(mk('id', 'name', 'email', 'a')), 'id, name, email +1 more');
  assert.equal(describeEndpoint(mk('id', 'name', 'email', 'a', 'b')), 'id, name, email +2 more');
});

test('describeEndpoint: no fields or bad input', () => {
  assert.equal(describeEndpoint({ slug: 'x', schema: {} }), 'No fields yet');
  assert.equal(describeEndpoint({ slug: 'x' }), 'No fields yet');
  assert.equal(describeEndpoint(null), 'No fields yet');
  assert.equal(describeEndpoint({ slug: 'constructor' }), 'No fields yet');
});
