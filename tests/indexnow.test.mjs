import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { changedUrls, KEY, KEY_LOCATION, parseSitemap, publicUrl, run, SITE, submitUrls } from '../scripts/indexnow.mjs';

const xml = (...rows) => `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${rows.map(([path, date]) => `<url><loc>${SITE}${path}</loc><lastmod>${date}</lastmod></url>`).join('')}</urlset>`;

test('detects added, updated and deleted URLs without resubmitting unchanged pages', () => {
  const previous = parseSitemap(xml(['/en', '2026-10-01'], ['/en/products/old', '2026-10-01']));
  const current = parseSitemap(xml(['/en', '2026-10-01'], ['/en/products/new', '2026-10-12']));
  assert.deepEqual(changedUrls(previous, current), [`${SITE}/en/products/old`, `${SITE}/en/products/new`]);
  assert.deepEqual(changedUrls(previous, { ...previous, [`${SITE}/en`]: '2026-10-12' }), [`${SITE}/en`]);
});

test('accepts canonical Hebrew sitemap entries alongside the other locales', () => {
  const paths = [
    '/en', '/he', '/he/about', '/he/products',
    '/he/products/led-mirrors/round-mirror',
    '/he/insight/sourcing/guide', '/he/videos', '/he/videos/mirror-guide',
  ];
  const inventory = parseSitemap(xml(...paths.map((path) => [path, '2026-11-23'])));
  assert.deepEqual(Object.keys(inventory), paths.map((path) => SITE + path));
});

test('rejects foreign hosts, unsupported locales, aliases and noindex utility pages', () => {
  for (const value of [
    'https://example.com/en', 'https://group2web-one.vercel.app/en', 'https://user@chengtaimirror.com/en',
    '/unknown/about', '/cms', '/api/products', '/en?search=mirror', '/en#top',
    '/he/', '/he/videos?search=mirror', '/he/contact/thank-you', '/en/contact/thank-you',
    // The old israel- Hebrew addresses only redirect now.
    '/he/israel-home', '/he/israel-about', '/he/israel-insight/israel-sourcing',
    '/he/israel-products/israel-led-mirrors/israel-round-mirror', '/he/israel-contact/israel-thank-you',
  ]) {
    assert.throws(() => publicUrl(value));
  }
});

test('rejects empty, malformed and truncated sitemaps instead of deleting inventory', () => {
  for (const value of ['<html>error</html>', '<urlset></urlset>', '<urlset><url><loc>x</loc></url>', '<urlset><url></url></urlset>']) {
    assert.throws(() => parseSitemap(value));
  }
});

test('uses 10000-URL batches and treats HTTP 202 as pending verification', async () => {
  const requests = [];
  const urls = Array.from({ length: 10001 }, (_, i) => `${SITE}/en/products/item-${i}`);
  await submitUrls(urls, async (url, options) => {
    assert.equal(url, 'https://api.indexnow.org/indexnow');
    const body = JSON.parse(options.body);
    assert.equal(body.host, 'chengtaimirror.com');
    assert.equal(body.keyLocation, KEY_LOCATION);
    requests.push(body.urlList.length);
    return new Response(null, { status: 202 });
  });
  assert.deepEqual(requests, [10000, 1]);
});

test('first run creates a baseline and failure preserves the prior state for retry', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'indexnow-test-'));
  const statePath = join(directory, 'state.json');
  let sitemap = xml(['/en', '2026-10-01']);
  let submissions = 0;
  const fetchImpl = async (url) => {
    if (url.endsWith('/sitemap.xml')) return new Response(sitemap);
    if (url === KEY_LOCATION) return new Response(KEY);
    submissions++;
    return new Response(null, { status: 429 });
  };
  try {
    assert.deepEqual(await run({ statePath, fetchImpl }), { changed: 0, submitted: 0 });
    assert.equal(submissions, 0);
    const prior = await readFile(statePath, 'utf8');
    sitemap = xml(['/en', '2026-10-12']);
    await assert.rejects(run({ statePath, fetchImpl }), /HTTP 429/);
    assert.equal(await readFile(statePath, 'utf8'), prior);
    await run({ statePath, dryRun: true, fetchImpl });
    assert.equal(await readFile(statePath, 'utf8'), prior);
    await writeFile(statePath, '{}');
    await assert.rejects(run({ statePath, fetchImpl }), /Invalid IndexNow state/);
  } finally {
    assert.equal(dirname(resolve(directory)), resolve(tmpdir()));
    assert.ok(basename(directory).startsWith('indexnow-test-'));
    await rm(directory, { recursive: true });
  }
});

test('a wrong key and a drastic inventory drop cannot advance the state', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'indexnow-test-'));
  const statePath = join(directory, 'state.json');
  const previous = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`${SITE}/en/products/item-${i}`, '2026-10-01']));
  try {
    const prior = JSON.stringify({ version: 1, host: 'chengtaimirror.com', urls: previous });
    await writeFile(statePath, prior);
    await assert.rejects(run({ statePath, fetchImpl: async () => new Response(xml(['/en', '2026-10-01'])) }), /25%/);
    assert.equal(await readFile(statePath, 'utf8'), prior);
    await assert.rejects(run({ urls: ['/en'], fetchImpl: async () => new Response('wrong-key') }), /key is not live/);
  } finally {
    assert.equal(dirname(resolve(directory)), resolve(tmpdir()));
    assert.ok(basename(directory).startsWith('indexnow-test-'));
    await rm(directory, { recursive: true });
  }
});

test('restores an older sitemap, submits newly indexable Hebrew URLs once and persists the change', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'indexnow-test-'));
  const statePath = join(directory, 'state.json');
  t.after(async () => {
    assert.equal(dirname(resolve(directory)), resolve(tmpdir()));
    assert.ok(basename(directory).startsWith('indexnow-test-'));
    await rm(directory, { recursive: true });
  });
  const previous = { [SITE + '/en']: '2026-11-22', [SITE + '/he']: '2026-11-22' };
  const added = ['/he/about', '/he/videos/new-mirror'];
  const sitemap = xml(['/en', '2026-11-22'], ['/he', '2026-11-22'],
    ...added.map((path) => [path, '2026-11-23']));
  const batches = [];
  const fetchImpl = async (url, options) => {
    if (url === SITE + '/sitemap.xml') return new Response(sitemap);
    if (url === KEY_LOCATION) return new Response(KEY);
    batches.push(JSON.parse(options.body).urlList);
    return new Response(null, { status: 200 });
  };
  const save = (urls) => writeFile(statePath, JSON.stringify({ version: 1, host: new URL(SITE).host, urls }));
  await save(previous);
  assert.deepEqual(await run({ statePath, fetchImpl }), { changed: 2, submitted: 2 });
  assert.deepEqual(await run({ statePath, fetchImpl }), { changed: 0, submitted: 0 });
  assert.deepEqual(batches, [added.map((path) => SITE + path)]);

  // Previously canonical addresses still need removal notifications after a
  // route change, such as the old israel- Hebrew ones.
  const current = parseSitemap(sitemap);
  await save({ ...current, [SITE + '/he/israel-about']: '2026-10-01' });
  assert.deepEqual(await run({ statePath, fetchImpl }), { changed: 1, submitted: 1 });
  assert.deepEqual(batches[1], [SITE + '/he/israel-about']);

  await save({ ...current, 'https://example.com/he/about': '2026-10-01' });
  await assert.rejects(run({ statePath, fetchImpl }), /canonical Chengtai URL/);
  assert.equal(batches.length, 2);
});

test('a deliberate URL move is submitted once with --allow-removals, then checks resume', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'indexnow-test-'));
  const statePath = join(directory, 'state.json');
  const oldPaths = Array.from({ length: 30 }, (_, i) => `/en/products/item-${i}`);
  const newPaths = oldPaths.map((path) => path.replace('/products/', '/products/led-mirrors/'));
  const submitted = [];
  const fetchImpl = async (url, options) => {
    if (url.endsWith('/sitemap.xml')) return new Response(xml(...newPaths.map((path) => [path, '2026-10-15'])));
    if (url === KEY_LOCATION) return new Response(KEY);
    submitted.push(...JSON.parse(options.body).urlList);
    return new Response(null, { status: 200 });
  };
  try {
    const previous = Object.fromEntries(oldPaths.map((path) => [`${SITE}${path}`, '2026-10-01']));
    await writeFile(statePath, JSON.stringify({ version: 1, host: 'chengtaimirror.com', urls: previous }));
    await assert.rejects(run({ statePath, fetchImpl }), /--allow-removals/);
    assert.equal(submitted.length, 0);
    // Every old URL, so its redirect is recrawled, and every new one.
    assert.deepEqual(await run({ statePath, allowRemovals: true, fetchImpl }), { submitted: 60, changed: 60 });
    assert.deepEqual(new Set(submitted), new Set([...oldPaths, ...newPaths].map((path) => `${SITE}${path}`)));
    const saved = JSON.parse(await readFile(statePath, 'utf8')).urls;
    assert.deepEqual(Object.keys(saved).sort(), newPaths.map((path) => `${SITE}${path}`).sort());
    // The next ordinary run compares against the new inventory and passes.
    assert.deepEqual(await run({ statePath, fetchImpl }), { submitted: 0, changed: 0 });
  } finally {
    assert.equal(dirname(resolve(directory)), resolve(tmpdir()));
    assert.ok(basename(directory).startsWith('indexnow-test-'));
    await rm(directory, { recursive: true });
  }
});
