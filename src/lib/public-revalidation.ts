import { revalidatePath } from 'next/cache';
import { locales } from '@/i18n/config';
import {
  insightArticlePathAfterLocale,
  insightCategoryPathAfterLocale,
  localizedPath,
  productCategoryPathAfterLocale,
  productPathAfterLocale,
} from '@/lib/public-paths';

/** Invalidate one page: its address is the same path after the locale in every language. */
export function revalidateLocalizedPublicPath(locale: string, pathAfterLocale: string): void {
  revalidatePath(localizedPath(locale, pathAfterLocale));
}

export function revalidateLocalizedDetailPath(
  locale: string,
  section: 'videos',
  slug: string,
): void {
  revalidateLocalizedPublicPath(locale, `/${section}/${slug}`);
}

/**
 * Insight articles and products are nested detail routes —
 * /insight/<category>/<slug>, /products/<category>/<slug> — so busting one
 * takes the category too. Kept apart from revalidateLocalizedDetailPath so a
 * caller cannot bust only the flat form, which redirects now.
 */
export function revalidateInsightArticlePath(
  locale: string,
  categoryKey: string,
  slug: string,
): void {
  revalidateLocalizedPublicPath(locale, insightArticlePathAfterLocale(categoryKey, slug));
}

/**
 * A product's page, plus its flat /products/<slug>: that URL only redirects
 * now, and a cached redirect would keep pointing at the category a product
 * has moved out of.
 */
export function revalidateProductPath(
  locale: string,
  categorySlug: string | null,
  slug: string,
): void {
  revalidateLocalizedPublicPath(locale, productPathAfterLocale(categorySlug, slug));
  if (categorySlug) revalidateLocalizedPublicPath(locale, productPathAfterLocale(null, slug));
}

/** Every locale's landing page of each category given — both sides of a move. */
export function revalidateProductCategoryPaths(...categorySlugs: Array<string | null>): void {
  for (const slug of new Set(categorySlugs.filter((s): s is string => Boolean(s)))) {
    for (const locale of locales) {
      revalidateLocalizedPublicPath(locale, productCategoryPathAfterLocale(slug));
    }
  }
}

/**
 * Category landing pages list their stories, so any article mutation busts the
 * categories involved — both sides of a move — in every locale.
 */
export function revalidateInsightCategoryPaths(...categoryKeys: string[]): void {
  for (const key of new Set(categoryKeys.filter(Boolean))) {
    for (const locale of locales) {
      revalidateLocalizedPublicPath(locale, insightCategoryPathAfterLocale(key));
    }
  }
}

/**
 * Invalidate a whole dynamic detail route across locales, for content that is
 * embedded in every page of that route rather than owned by one slug.
 */
export function revalidateLocalizedDetailRoute(
  section: 'products' | 'insight' | 'videos',
): void {
  const pattern = section === 'videos' ? '/[slug]' : '/[category]/[slug]';
  for (const locale of locales) {
    revalidatePath(`${localizedPath(locale, `/${section}`)}${pattern}`, 'page');
  }
}

export function revalidateAllLocalizedPublicPaths(pathAfterLocale: string): void {
  for (const locale of locales) {
    revalidateLocalizedPublicPath(locale, pathAfterLocale);
  }
}

export function revalidatePublicSitemap(): void {
  revalidatePath('/sitemap.xml');
  revalidatePath('/video-sitemap.xml');
  revalidatePath('/image-sitemap.xml');
}
