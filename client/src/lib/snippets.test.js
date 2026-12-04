import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFetchSnippet, jsString, buildCurl } from './snippets.js';

test('buildFetchSnippet: contains the required pieces', () => {
  const s = buildFetchSnippet('https://h.test/api/mock/users');
  for (const part of [
    'async function',
    'try',
    'catch',
    'if (!res.ok) throw new Error(',
    'res.json()',
    'console.log',
    'fetch("https://h.test/api/mock/users")',
  ]) {
    assert.ok(s.includes(part), part);
  }
});

test('jsString: hostile URLs round-trip through JSON.parse', () => {
  for (const url of ['a"b', "a'b", 'a\\b', 'a\nb', 'a\u2028b', 'a\u2029b', '");alert(1);//']) {
    const lit = jsString(url);
    assert.equal(JSON.parse(lit), url);
    assert.ok(!lit.includes('\u2028') && !lit.includes('\u2029') && !lit.includes('\n'));
    assert.ok(buildFetchSnippet(url).includes(`fetch(${lit})`));
  }
});

test('snippets re-exports buildCurl', () => {
  assert.equal(buildCurl("http://x/a'b"), "curl 'http://x/a'\\''b'");
});
