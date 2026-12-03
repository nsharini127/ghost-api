import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCurl } from './curl.js';

test('wraps a plain URL in single quotes', () => {
  assert.equal(buildCurl('https://h/api/mock/users'), "curl 'https://h/api/mock/users'");
});

test('escapes embedded single quotes', () => {
  assert.equal(buildCurl("https://h/a?x='1'"), "curl 'https://h/a?x='\\''1'\\'''");
});

test('output is a single line', () => {
  assert.equal(buildCurl('https://h/x?count=5&fresh=true').includes('\n'), false);
});
