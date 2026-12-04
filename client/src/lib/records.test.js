import test from 'node:test';
import assert from 'node:assert/strict';
import { isImageUrl, toRecordList, cardFields } from './records.js';

test('isImageUrl: extensions in mixed case and with query strings', () => {
  assert.equal(isImageUrl('https://x.com/a.PNG'), true);
  assert.equal(isImageUrl('http://x.com/a.JpEg'), true);
  assert.equal(isImageUrl('https://x.com/a.webp?w=100#h'), true);
  assert.equal(isImageUrl('https://x.com/a.svg'), true);
  assert.equal(isImageUrl('https://x.com/a.gif'), true);
});

test('isImageUrl: real generator avatar and image URLs', () => {
  assert.equal(isImageUrl('https://cdn.jsdelivr.net/gh/faker-js/assets-person-portrait/male/512/0.jpg'), true);
  assert.equal(isImageUrl('https://avatars.githubusercontent.com/u/34556073'), true);
  assert.equal(isImageUrl('https://loremflickr.com/1210/587?lock=1677682837108857'), true);
  assert.equal(isImageUrl('https://picsum.photos/seed/Fpy8c/2741/818'), true);
});

test('isImageUrl: jsdelivr only counts under /gh/faker-js', () => {
  assert.equal(isImageUrl('https://cdn.jsdelivr.net/gh/faker-js/assets/x'), true);
  assert.equal(isImageUrl('https://cdn.jsdelivr.net/npm/lodash/lodash'), false);
});

test('isImageUrl: rejects non-image URLs, other protocols and non-strings', () => {
  assert.equal(isImageUrl('https://example.com/page'), false);
  assert.equal(isImageUrl('https://example.com/a.png.html'), false);
  assert.equal(isImageUrl('javascript:alert(1)//a.png'), false);
  assert.equal(isImageUrl('ftp://x.com/a.png'), false);
  assert.equal(isImageUrl('data:image/png;base64,AAAA'), false);
  assert.equal(isImageUrl('not a url'), false);
  for (const v of [null, undefined, 5, {}, [], true]) assert.equal(isImageUrl(v), false);
});

test('toRecordList: array, mixed array, object, other', () => {
  assert.deepEqual(toRecordList([{ a: 1 }, { b: 2 }]), [{ a: 1 }, { b: 2 }]);
  assert.deepEqual(toRecordList([{ a: 1 }, null, 3, 'x', [1], { b: 2 }]), [{ a: 1 }, { b: 2 }]);
  assert.deepEqual(toRecordList({ a: 1 }), [{ a: 1 }]);
  assert.deepEqual(toRecordList(null), []);
  assert.deepEqual(toRecordList(undefined), []);
  assert.deepEqual(toRecordList('text'), []);
  assert.deepEqual(toRecordList(5), []);
  assert.deepEqual(toRecordList([]), []);
});

test('cardFields: schema order first, then extra keys with null type', () => {
  const fields = cardFields({ extra: 1, b: 'y', a: 'x' }, { a: 'string', b: 'string' });
  assert.deepEqual(
    fields.map((f) => [f.key, f.type, f.kind]),
    [['a', 'string', 'value'], ['b', 'string', 'value'], ['extra', null, 'value']],
  );
});

test('cardFields: vanished fields carry undefined value', () => {
  const [f] = cardFields({}, { email: 'email' });
  assert.deepEqual(f, { key: 'email', type: 'email', value: undefined, kind: 'vanished' });
  const [g] = cardFields({ email: null }, { email: 'email' });
  assert.equal(g.kind, 'value');
});

test('cardFields: image by schema type (case-insensitive) or by URL', () => {
  const rec = { pic: 'https://example.com/profile/1', thumb: 'https://example.com/t.png', note: 'https://example.com/x' };
  const f = cardFields(rec, { pic: 'Avatar', thumb: 'string', note: 'url' });
  assert.deepEqual(f.map((x) => x.kind), ['image', 'image', 'value']);
  const bad = cardFields({ pic: 'javascript:alert(1)' }, { pic: 'image' });
  assert.equal(bad[0].kind, 'value');
  const nonStr = cardFields({ pic: 5 }, { pic: 'image' });
  assert.equal(nonStr[0].kind, 'value');
});

test('cardFields: null or undefined schema lists record keys', () => {
  for (const schema of [null, undefined]) {
    const f = cardFields({ a: 1, b: { c: 2 } }, schema);
    assert.deepEqual(f.map((x) => [x.key, x.type, x.kind]), [['a', null, 'value'], ['b', null, 'value']]);
  }
});

test('isHexColor: accepts valid hex colours', async () => {
  const { isHexColor } = await import('./records.js');
  for (const v of ['#fff', '#FFF8', '#a1b2c3', '#a1b2c3d4']) assert.equal(isHexColor(v), true, v);
});

test('isHexColor: rejects everything else', async () => {
  const { isHexColor } = await import('./records.js');
  for (const v of ['red', '#ggg', ' #fff', '#fffff', '#', 12, null, undefined, {}]) {
    assert.equal(isHexColor(v), false, String(v));
  }
});
