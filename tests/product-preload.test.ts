import assert from 'node:assert/strict';
import test from 'node:test';
import { loadProduct, preloadProduct } from '../src/app/cms/_lib/product-preload';

/** Answers each request with the next reply and counts the requests per product. */
function fakeServer(t: test.TestContext, replies: Array<{ status?: number; body: unknown } | 'offline'>) {
  const asked: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    asked.push(String(url));
    const reply = replies.shift();
    if (!reply) throw new Error('unexpected request');
    if (reply === 'offline') throw new TypeError('fetch failed');
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
  });
  return asked;
}

test('a product loaded early is used once, then loaded again', async (t) => {
  const asked = fakeServer(t, [{ body: 'early' }, { body: 'later' }]);
  preloadProduct('7');
  preloadProduct('7');
  assert.equal(await loadProduct('7'), 'early');
  assert.equal(await loadProduct('7'), 'later');
  assert.deepEqual(asked, ['/api/products/7?locale=en', '/api/products/7?locale=en']);
});

test('an early load of another product is never used', async (t) => {
  fakeServer(t, [{ body: 'product 7' }, { body: 'product 8' }]);
  preloadProduct('7');
  assert.equal(await loadProduct('8'), 'product 8');
});

test('an early load is dropped once the product could have changed', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 0 });
  fakeServer(t, [{ body: 'old' }, { body: 'new' }]);
  preloadProduct('7');
  t.mock.timers.tick(10_000);
  assert.equal(await loadProduct('7'), 'new');
});

test('a failed early load is tried again', async (t) => {
  fakeServer(t, ['offline', { body: 'fine' }, { status: 500, body: { error: 'busy' } }, { body: 'fine too' }]);
  preloadProduct('7');
  assert.equal(await loadProduct('7'), 'fine');
  preloadProduct('7');
  assert.equal(await loadProduct('7'), 'fine too');
});
