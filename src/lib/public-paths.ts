import { locales, type Locale } from '../i18n/config.ts';

/**
 * From 29 Jun to Dec 2026 every Hebrew page lived at an israel- address:
 * /he/israel-home, /he/israel-about, /he/israel-products/israel-<category>/
 * israel-<slug>, and so on. Hebrew now uses the same addresses as every other
 * language, and these are the first segments of the old ones. Each stays a
 * permanent redirect (middleware.ts), so links and index entries carry over.
 */
const LEGACY_HEBREW_SECTIONS = new Set([
  'israel-home',
  'israel-about',
  'israel-contact',
  'israel-privacy',
  'israel-legal-notice',
  'israel-products',
  'israel-insight',
]);
const LEGACY_HEBREW_PREFIX = 'israel-';

/**
 * The address an old israel- Hebrew URL now lives at, or null when `pathname`
 * is not one. Drops the prefix from every segment, so a product is still one
 * hop: /he/israel-products/israel-led-mirrors/israel-round-mirror goes to
 * /he/products/led-mirrors/round-mirror, and /he/israel-home to /he.
 *
 * Only paths whose first segment is an old Hebrew section count. A Hebrew
 * slug that still starts with israel- under /he/products/ is left to the page,
 * which resolves it like any other slug, so the two can never loop.
 */
export function currentHebrewPath(pathname: string): string | null {
  if (!pathname.startsWith('/he/')) return null;
  const segments = pathname.slice('/he/'.length).split('/').filter(Boolean);
  if (!LEGACY_HEBREW_SECTIONS.has(segments[0] ?? '')) return null;
  const current = segments.map((segment) =>
    segment.startsWith(LEGACY_HEBREW_PREFIX) ? segment.slice(LEGACY_HEBREW_PREFIX.length) : segment,
  );
  if (current[0] === 'home') current.shift();
  return current.length > 0 ? `/he/${current.join('/')}` : '/he';
}

/**
 * Insight is two levels deep: every category has a landing page at
 * /insight/<category>, and every article sits under the category it belongs
 * to at /insight/<category>/<slug>.
 *
 * Both return the path after the locale. Hand the result to localizedPath or
 * localizedUrl for the full address.
 */
export function insightCategoryPathAfterLocale(categoryKey: string): string {
  return `/insight/${categoryKey}`;
}

export function insightArticlePathAfterLocale(categoryKey: string, slug: string): string {
  return `/insight/${categoryKey}/${slug}`;
}

/**
 * Products follow the same shape: /products/<category> lists one category,
 * /products/<category>/<slug> is a product in it. The category segment comes
 * from product-categories.ts. A product with no category keeps the flat
 * /products/<slug>, so it is never left without a page. Paths after the
 * locale, like the Insight pair above.
 */
export function productCategoryPathAfterLocale(categorySlug: string): string {
  return `/products/${categorySlug}`;
}

export function productPathAfterLocale(categorySlug: string | null, slug: string): string {
  return categorySlug ? `/products/${categorySlug}/${slug}` : `/products/${slug}`;
}

function normalizePathAfterLocale(pathAfterLocale: string): string {
  if (!pathAfterLocale || pathAfterLocale === '/') return '';
  return pathAfterLocale.startsWith('/') ? pathAfterLocale : `/${pathAfterLocale}`;
}

/** The public path of a page: the locale, then the same path in every language. */
export function localizedPath(locale: string, pathAfterLocale: string): string {
  return `/${locale}${normalizePathAfterLocale(pathAfterLocale)}`;
}

/**
 * The contact page with a product preselected in its inquiry form, for the
 * Send Inquiry links on product cards and product pages. The product travels
 * in the fragment (#product=…&model=…), never the query string: crawlers drop
 * the fragment, so every one of these links is the one contact URL. With a
 * query string each product and language minted its own address, and Google
 * spent fetches on hundreds of them only to file them as duplicates of
 * /contact (Nov 2026).
 */
export function productInquiryPath(locale: string, productName: string, modelNumber?: string | null): string {
  const params = new URLSearchParams({ product: productName });
  if (modelNumber) params.set('model', modelNumber);
  return `${localizedPath(locale, '/contact')}#${params.toString()}`;
}

/**
 * The product a visitor came to ask about, as productInquiryPath writes it.
 * Falls back to the ?product=…&model=… query of the older links, so addresses
 * already bookmarked or shared still fill the form.
 */
export function inquiryProductFromUrl(search: string, hash: string): { product: string; model: string } {
  const fromHash = new URLSearchParams(hash.replace(/^#/, ''));
  const source = fromHash.has('product') || fromHash.has('model') ? fromHash : new URLSearchParams(search);
  return { product: source.get('product') ?? '', model: source.get('model') ?? '' };
}

export function localizedPathFromPathname(pathname: string, targetLocale: Locale): string {
  const segments = pathname.split('/');
  const currentLocale = (locales as readonly string[]).includes(segments[1]) ? segments[1] : null;
  const pathAfterLocale = currentLocale ? `/${segments.slice(2).join('/')}` : pathname;
  return localizedPath(targetLocale, pathAfterLocale);
}
