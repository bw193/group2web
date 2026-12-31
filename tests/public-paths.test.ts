import assert from 'node:assert/strict';
import test from 'node:test';
import {
  currentHebrewPath,
  inquiryProductFromUrl,
  localizedPath,
  localizedPathFromPathname,
  productInquiryPath,
} from '../src/lib/public-paths';

test('productInquiryPath keeps the product in the fragment, so every Send Inquiry link is the one contact URL', () => {
  assert.equal(
    productInquiryPath('en', 'Round Backlit LED Mirror', 'CTL202'),
    '/en/contact#product=Round+Backlit+LED+Mirror&model=CTL202',
  );
  assert.equal(productInquiryPath('de', 'Spiegel & Schrank', null), '/de/contact#product=Spiegel+%26+Schrank');
  assert.equal(productInquiryPath('fr', 'Miroir', ''), '/fr/contact#product=Miroir');
  assert.equal(productInquiryPath('he', 'מראה', 'X1'), '/he/contact#product=%D7%9E%D7%A8%D7%90%D7%94&model=X1');
  for (const locale of ['en', 'de', 'es', 'fr', 'it', 'pt', 'he']) {
    const href = productInquiryPath(locale, 'Any Mirror?', 'M-1');
    assert.equal(href.split('#')[0], localizedPath(locale, '/contact'));
    assert.ok(!href.includes('?'), href);
  }
});

test('inquiryProductFromUrl reads the fragment, and still reads the query of older links', () => {
  assert.deepEqual(
    inquiryProductFromUrl('', '#product=Round+Backlit+LED+Mirror&model=CTL202'),
    { product: 'Round Backlit LED Mirror', model: 'CTL202' },
  );
  assert.deepEqual(
    inquiryProductFromUrl('?product=Miroir%20D%C3%A9coratif%20Ovale&model=209', ''),
    { product: 'Miroir Décoratif Ovale', model: '209' },
  );
  assert.deepEqual(
    inquiryProductFromUrl('?product=Old&model=1', '#product=New&model=2'),
    { product: 'New', model: '2' },
  );
  assert.deepEqual(inquiryProductFromUrl('?utm_source=chatgpt.com', ''), { product: '', model: '' });
  assert.deepEqual(inquiryProductFromUrl('', '#write-review'), { product: '', model: '' });
  assert.deepEqual(inquiryProductFromUrl('', ''), { product: '', model: '' });

  const names: Array<[string, string | null]> = [
    ['Miroir Décoratif Ovale', '209'],
    ['Mirror + Cabinet 100% "custom" <hotel> #2 & more', 'G2011-CTL406'],
    ['מראת איפור יוקרתית', null],
  ];
  for (const [name, model] of names) {
    const href = productInquiryPath('en', name, model);
    assert.deepEqual(inquiryProductFromUrl('', href.slice(href.indexOf('#'))), { product: name, model: model ?? '' });
  }
});

test('localizedPath gives Hebrew the same paths as every other language', () => {
  for (const locale of ['en', 'de', 'es', 'fr', 'it', 'pt', 'he']) {
    assert.equal(localizedPath(locale, ''), `/${locale}`);
    assert.equal(localizedPath(locale, '/'), `/${locale}`);
    assert.equal(localizedPath(locale, '/about'), `/${locale}/about`);
    assert.equal(localizedPath(locale, 'about'), `/${locale}/about`);
    assert.equal(localizedPath(locale, '/contact/thank-you'), `/${locale}/contact/thank-you`);
    assert.equal(localizedPath(locale, '/privacy'), `/${locale}/privacy`);
    assert.equal(localizedPath(locale, '/legal-notice'), `/${locale}/legal-notice`);
    assert.equal(
      localizedPath(locale, '/products/led-mirrors/round-backlit-led-mirror'),
      `/${locale}/products/led-mirrors/round-backlit-led-mirror`,
    );
    assert.equal(localizedPath(locale, '/insight/sourcing/story'), `/${locale}/insight/sourcing/story`);
    assert.equal(localizedPath(locale, '/contact?product=Round%20Mirror'), `/${locale}/contact?product=Round%20Mirror`);
  }
});

test('currentHebrewPath sends every old israel- address to its page in one hop', () => {
  const moved: Array<[string, string]> = [
    ['/he/israel-home', '/he'],
    ['/he/israel-home/', '/he'],
    ['/he/israel-about', '/he/about'],
    ['/he/israel-contact', '/he/contact'],
    ['/he/israel-contact/israel-thank-you', '/he/contact/thank-you'],
    ['/he/israel-privacy', '/he/privacy'],
    ['/he/israel-legal-notice', '/he/legal-notice'],
    ['/he/israel-products', '/he/products'],
    ['/he/israel-products/', '/he/products'],
    ['/he/israel-products/israel-led-mirrors', '/he/products/led-mirrors'],
    [
      '/he/israel-products/israel-led-mirrors/israel-round-backlit-led-mirror',
      '/he/products/led-mirrors/round-backlit-led-mirror',
    ],
    // Products #198–205 never had the prefix on their slug.
    [
      '/he/israel-products/israel-full-length-mirrors/irregular-wavy-velvet-full-length-mirror',
      '/he/products/full-length-mirrors/irregular-wavy-velvet-full-length-mirror',
    ],
    // The flat form from before categories; the product page adds the category.
    ['/he/israel-products/israel-round-backlit-led-mirror', '/he/products/round-backlit-led-mirror'],
    ['/he/israel-insight', '/he/insight'],
    ['/he/israel-insight/israel-sourcing', '/he/insight/sourcing'],
    ['/he/israel-insight/israel-sourcing/israel-ip-ratings', '/he/insight/sourcing/ip-ratings'],
    ['/he/israel-insight/sourcing/israel-ip-ratings', '/he/insight/sourcing/ip-ratings'],
  ];
  for (const [from, to] of moved) assert.equal(currentHebrewPath(from), to, from);
});

test('currentHebrewPath leaves every current address alone', () => {
  const current = [
    '/he',
    '/he/about',
    '/he/products',
    '/he/products/led-mirrors/round-backlit-led-mirror',
    // A slug that still starts with israel- is the page's to resolve, not a
    // redirect: the page sends it on, so the two can never loop.
    '/he/products/led-mirrors/israel-round-backlit-led-mirror',
    '/he/insight/sourcing/ip-ratings',
    '/he/videos/israel-showroom-tour',
    '/he/israel-unknown-page',
    '/en/israel-about',
    '/en/products/led-mirrors/israel-mirror',
    '/israel-about',
    '/hebrew/israel-about',
  ];
  for (const path of current) assert.equal(currentHebrewPath(path), null, path);
  // Every address it returns is a current one.
  assert.equal(currentHebrewPath(currentHebrewPath('/he/israel-products/israel-led-mirrors')!), null);
});

test('localizedPathFromPathname keeps the path and swaps the locale, Hebrew included', () => {
  assert.equal(localizedPathFromPathname('/he/about', 'en'), '/en/about');
  assert.equal(localizedPathFromPathname('/en/about', 'he'), '/he/about');
  assert.equal(localizedPathFromPathname('/he', 'de'), '/de');
  assert.equal(localizedPathFromPathname('/fr/insight/sourcing', 'he'), '/he/insight/sourcing');
});
