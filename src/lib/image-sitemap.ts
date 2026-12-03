import { locales } from '@/i18n/config';
import { extractDescriptionImages } from '@/lib/description-images';
import { isIndexableLocalePath } from '@/lib/indexing';
import { isOptimizedKey, optimizedLargestSrc } from '@/lib/optimized-images';
import { productCategorySlug } from '@/lib/product-categories';
import type { ProductSitemapRow } from '@/lib/public-data';
import { productPathAfterLocale } from '@/lib/public-paths';
import { SITE_URL, localizedUrl, w3cDateTime } from '@/lib/seo';
import { getUploadUrl } from '@/lib/utils';
import { xmlText } from '@/lib/video-sitemap';

/** Google reads at most this many `<image:image>` tags per page. */
export const MAX_IMAGES_PER_PAGE = 1000;

/** The `sizes` of the product gallery's main slot (ImageGallery). */
export const PRODUCT_GALLERY_SIZES = '(max-width: 1024px) 100vw, 58vw';

export interface ImageSitemapEntry {
  url: string;
  lastModified: string | null;
  images: string[];
}

export interface ProductPage {
  productId: number;
  locale: string;
  url: string;
  lastModified: string;
}

const ABSOLUTE_URL_RE = /^https?:\/\//;

/**
 * Every product page /sitemap.xml lists, built the same way: active products,
 * one page per language that has a slug and is indexable.
 */
export function indexableProductPages(rows: ProductSitemapRow[]): ProductPage[] {
  const byProduct = new Map<
    number,
    { updatedAt: string; isActive: boolean; categoryId: number | null; slugs: Record<string, string> }
  >();
  for (const r of rows) {
    const existing = byProduct.get(r.productId) ?? {
      updatedAt: r.updatedAt,
      isActive: r.isActive,
      categoryId: r.categoryId,
      slugs: {} as Record<string, string>,
    };
    existing.slugs[r.locale] = r.slug;
    byProduct.set(r.productId, existing);
  }

  const pages: ProductPage[] = [];
  for (const [productId, { updatedAt, isActive, categoryId, slugs }] of byProduct) {
    if (!isActive) continue;
    const categorySlug = productCategorySlug(categoryId);
    for (const locale of locales) {
      if (!slugs[locale]) continue;
      const path = productPathAfterLocale(categorySlug, slugs[locale]);
      if (!isIndexableLocalePath(locale, path)) continue;
      pages.push({ productId, locale, url: localizedUrl(locale, path), lastModified: updatedAt });
    }
  }
  return pages;
}

/**
 * The photo addresses a product page shows, as Google meets them there:
 *  - photos stored in several widths (`-opt@<w>.webp`) come straight from
 *    storage, so the largest width of their srcset is listed;
 *  - older uploads go through next/image, so `legacySrc` gets the photo's
 *    storage URL and must return the absolute `/_next/image` address the
 *    page's `src` carries;
 *  - description photos are listed by the address their `src` (or, for
 *    stored widths, srcset) carries.
 * Gallery photos come first, in gallery order; repeats are dropped.
 */
export function productPagePhotoUrls(
  galleryImageUrls: string[],
  descriptionHtml: string | null | undefined,
  legacySrc: (uploadUrl: string) => string,
): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const add = (url: string) => {
    if (!ABSOLUTE_URL_RE.test(url) || seen.has(url) || urls.length >= MAX_IMAGES_PER_PAGE) return;
    seen.add(url);
    urls.push(url);
  };

  for (const imageUrl of galleryImageUrls) {
    const upload = getUploadUrl(imageUrl);
    add(isOptimizedKey(upload) ? optimizedLargestSrc(upload) : legacySrc(upload));
  }

  for (const { src } of extractDescriptionImages(descriptionHtml)) {
    const absolute = ABSOLUTE_URL_RE.test(src) ? src : src.startsWith('/') ? `${SITE_URL}${src}` : '';
    add(isOptimizedKey(absolute) ? optimizedLargestSrc(absolute) : absolute);
  }

  return urls;
}

/**
 * The photo sitemap: each product page with the photos it shows. Written by
 * hand like the video sitemap, so every address is escaped (`/_next/image`
 * addresses carry `&`).
 */
export function imageSitemapXml(entries: ImageSitemapEntry[]): string {
  const element = (name: string, value: string | undefined) =>
    value === undefined ? '' : `<${name}>${xmlText(value)}</${name}>\n`;

  const urls = entries.map(({ url, lastModified, images }) =>
    [
      '<url>\n',
      element('loc', url),
      element('lastmod', w3cDateTime(lastModified)),
      ...images.map((image) => `<image:image>\n${element('image:loc', image)}</image:image>\n`),
      '</url>\n',
    ].join(''),
  );

  return [
    '<?xml version="1.0" encoding="UTF-8"?>\n',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n',
    ...urls,
    '</urlset>\n',
  ].join('');
}
