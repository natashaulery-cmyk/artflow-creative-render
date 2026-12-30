import test from 'node:test';
import assert from 'node:assert/strict';
import { neonEntities } from '../src/lib/neonEntityClient.js';

test('expense refresh bypasses a cached ledger after sync', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = async () => new Response(JSON.stringify({ expenses: [{ id: ++calls }] }));
    assert.deepEqual(await neonEntities.list('Expense', { fresh: true }), [{ id: 1 }]);
    assert.deepEqual(await neonEntities.list('Expense'), [{ id: 1 }]);
    assert.deepEqual(await neonEntities.list('Expense', { fresh: true }), [{ id: 2 }]);
    assert.deepEqual(await neonEntities.list('Expense'), [{ id: 2 }]);
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = original;
  }
});

test('a pre-sync response cannot overwrite a newer expense refresh', async () => {
  const original = globalThis.fetch;
  let release;
  let calls = 0;
  try {
    globalThis.fetch = async () => {
      const call = ++calls;
      if (call === 1) await new Promise(resolve => { release = resolve; });
      return new Response(JSON.stringify({ expenses: [{ id: call }] }));
    };
    const stale = neonEntities.list('Expense', { fresh: true });
    assert.deepEqual(await neonEntities.list('Expense', { fresh: true }), [{ id: 2 }]);
    release();
    assert.deepEqual(await stale, [{ id: 1 }]);
    assert.deepEqual(await neonEntities.list('Expense'), [{ id: 2 }]);
  } finally {
    globalThis.fetch = original;
  }
});
