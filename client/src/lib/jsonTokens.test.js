import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenizeJson } from './jsonTokens.js';

const joined = (v) => tokenizeJson(v).map((t) => t.text).join('');

test('joined tokens equal JSON.stringify(value, null, 2)', () => {
  const values = [
    null,
    true,
    false,
    0,
    -1.5,
    1e21,
    'plain',
    'quote " backslash \\ newline \n tab \t unicode \u2028 é 👻',
    [],
    {},
    [1, 'a', null, [], {}, [[2]]],
    { a: 1, b: { c: [true, { d: null }], e: {} }, 'k "q"': 'v', '': [] },
    [{ id: 1, name: 'Ann', tags: ['x', 'y'] }, { id: 2, name: "O'Neil" }],
  ];
  for (const v of values) assert.equal(joined(v), JSON.stringify(v, null, 2));
});

test('assigns token kinds', () => {
  const tokens = tokenizeJson({ a: 'x', n: 1, b: true, z: null });
  const kinds = (k) => tokens.filter((t) => t.kind === k).map((t) => t.text);
  assert.deepEqual(kinds('key'), ['"a"', '"n"', '"b"', '"z"']);
  assert.deepEqual(kinds('string'), ['"x"']);
  assert.deepEqual(kinds('number'), ['1']);
  assert.deepEqual(kinds('boolean'), ['true']);
  assert.deepEqual(kinds('null'), ['null']);
});

test('a leaf value yields a single token', () => {
  assert.deepEqual(tokenizeJson('hi'), [{ kind: 'string', text: '"hi"' }]);
  assert.deepEqual(tokenizeJson(42), [{ kind: 'number', text: '42' }]);
});

test('values JSON cannot represent yield no tokens or match stringify', () => {
  assert.deepEqual(tokenizeJson(undefined), []);
  assert.equal(joined({ a: undefined, b: 1 }), JSON.stringify({ a: undefined, b: 1 }, null, 2));
});
