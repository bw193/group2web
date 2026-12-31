import assert from 'node:assert/strict';
import test from 'node:test';
import { locales } from '../src/i18n/config';
import { isIndexableLocalePath, robotsForPublicPage } from '../src/lib/indexing';
import { buildLanguageAlternates } from '../src/lib/seo';

const PATHS = [
  '',
  '/about',
  '/contact',
  '/products',
  '/products/led-mirrors',
  '/products/led-mirrors/round-mirror',
  '/insight',
  '/insight/sourcing/lighting-guide',
  '/videos',
  '/videos/some-video',
  '/privacy',
];

test('no locale carries a robots override, Hebrew included', () => {
  for (const locale of locales) {
    assert.equal(robotsForPublicPage(locale), undefined, `unexpected robots for ${locale}`);
  }
});

test('every public path is indexable in every locale', () => {
  for (const locale of locales) {
    for (const path of PATHS) {
      assert.equal(isIndexableLocalePath(locale, path), true, `${locale} ${path || '/'} not indexable`);
    }
  }
});

test('the two indexing helpers never disagree', () => {
  // The invariant the sitemap and hreflang builders rely on: a path is
  // advertisable exactly when robotsForPublicPage would not mark it noindex.
  for (const locale of locales) {
    const robots = robotsForPublicPage(locale);
    // undefined => no override => indexable.
    const indexableByRobots = robots ? robots.index : true;
    for (const path of PATHS) {
      assert.equal(
        isIndexableLocalePath(locale, path),
        indexableByRobots,
        `disagreement for ${locale} ${path || '/'}`,
      );
    }
  }
});

test('every hreflang cluster lists Hebrew at the same path as the other languages', () => {
  const expectedHebrew: Record<string, string> = {
    '': '/he',
    '/about': '/he/about',
    '/products': '/he/products',
    '/products/led-mirrors': '/he/products/led-mirrors',
    '/products/led-mirrors/round-mirror': '/he/products/led-mirrors/round-mirror',
    '/insight/sourcing/lighting-guide': '/he/insight/sourcing/lighting-guide',
    '/videos/some-video': '/he/videos/some-video',
  };

  for (const [path, hebrewPath] of Object.entries(expectedHebrew)) {
    const languages = buildLanguageAlternates(path);
    assert.equal(languages.he, `https://chengtaimirror.com${hebrewPath}`, `Hebrew hreflang for ${path || '/'}`);
    assert.deepEqual(
      Object.keys(languages).sort(),
      [...locales, 'x-default'].sort(),
      `missing alternates for ${path || '/'}`,
    );
    assert.equal(languages['x-default'], languages.en);
  }
});
