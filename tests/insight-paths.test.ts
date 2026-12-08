import assert from 'node:assert/strict';
import test from 'node:test';
import { locales } from '../src/i18n/config';
import { insightCategoryCopy } from '../src/lib/insight-category-copy';
import {
  insightArticlePathAfterLocale,
  insightCategoryPathAfterLocale,
  localizedPath,
  localizedPathFromPathname,
} from '../src/lib/public-paths';
import { snippet } from '../src/lib/seo';

test('an article sits under its category, and the category has a page of its own', () => {
  assert.equal(insightCategoryPathAfterLocale('sourcing'), '/insight/sourcing');
  assert.equal(insightArticlePathAfterLocale('sourcing', 'ip-ratings'), '/insight/sourcing/ip-ratings');
  assert.equal(localizedPath('en', insightCategoryPathAfterLocale('design')), '/en/insight/design');
  assert.equal(
    localizedPath('de', insightArticlePathAfterLocale('design', 'the-return-of-the-arched-mirror')),
    '/de/insight/design/the-return-of-the-arched-mirror',
  );
});

test('Hebrew articles sit at the same paths as every other language', () => {
  assert.equal(localizedPath('he', insightCategoryPathAfterLocale('sourcing')), '/he/insight/sourcing');
  assert.equal(
    localizedPath('he', insightArticlePathAfterLocale('sourcing', 'ip-ratings')),
    '/he/insight/sourcing/ip-ratings',
  );
  assert.equal(localizedPath('he', '/insight'), '/he/insight');
});

test('the language switcher carries the category across locales', () => {
  assert.equal(localizedPathFromPathname('/en/insight/sourcing', 'he'), '/he/insight/sourcing');
  assert.equal(localizedPathFromPathname('/he/insight/sourcing', 'fr'), '/fr/insight/sourcing');
  assert.equal(localizedPathFromPathname('/es/insight/design/arched', 'it'), '/it/insight/design/arched');
});

test('every category landing page has fitting copy in every locale', () => {
  const keys = ['sourcing', 'design', 'craft', 'manufacturing', 'technology', 'news', 'projects'];
  for (const locale of locales) {
    for (const key of keys) {
      const copy = insightCategoryCopy(locale, key);
      assert.ok(copy, `${locale}/${key}: no copy`);
      assert.ok(copy.heading.trim(), `${locale}/${key}: empty heading`);
      // The intro is also the meta description, so snippet() must leave it whole.
      assert.equal(snippet(copy.intro), copy.intro, `${locale}/${key}: intro would be cut`);
      assert.ok(copy.title.length <= 65, `${locale}/${key}: title is ${copy.title.length} characters`);
    }
  }
});

test('a category without copy falls back rather than failing', () => {
  assert.equal(insightCategoryCopy('en', 'not-a-category'), null);
  assert.deepEqual(insightCategoryCopy('xx', 'sourcing'), insightCategoryCopy('en', 'sourcing'));
});
