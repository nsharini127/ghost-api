import test from 'node:test';
import assert from 'node:assert/strict';
import { safeGet, safeSet } from './storage.js';

function fakeStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

const throwing = {
  getItem() {
    throw new Error('denied');
  },
  setItem() {
    throw new Error('quota');
  },
};

test('working storage round-trips values', () => {
  const s = fakeStorage();
  assert.equal(safeGet('k', s), null);
  assert.equal(safeSet('k', '1', s), true);
  assert.equal(safeGet('k', s), '1');
});

test('throwing storage returns null / false', () => {
  assert.equal(safeGet('k', throwing), null);
  assert.equal(safeSet('k', '1', throwing), false);
});

test('null storage returns null / false', () => {
  assert.equal(safeGet('k', null), null);
  assert.equal(safeSet('k', '1', null), false);
});

test('default storage is absent under node and does not throw', () => {
  assert.equal(safeGet('k'), null);
  assert.equal(safeSet('k', '1'), false);
});

test('throwing localStorage getter does not throw', () => {
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('blocked');
    },
  });
  try {
    assert.equal(safeGet('k'), null);
    assert.equal(safeSet('k', '1'), false);
  } finally {
    if (desc) Object.defineProperty(globalThis, 'localStorage', desc);
    else delete globalThis.localStorage;
  }
});
