import assert from 'node:assert/strict';
import {
  MAX_IMAGES_PER_PAGE,
  imageSitemapXml,
  indexableProductPages,
  productPagePhotoUrls,
} from '../src/lib/image-sitemap';
import type { ProductSitemapRow } from '../src/lib/public-data';

function test(name: string, fn: () => void) {
  fn();
  console.log(`ok - ${name}`);
}

const STORAGE = 'https://yleuaykcrrrqdhzmrmoq.supabase.co/storage/v1/object/public/assets';

// Stands in for next/image, which the route asks for an older photo's `src`.
const legacySrc = (uploadUrl: string) =>
  `https://chengtaimirror.com/_next/image?url=${encodeURIComponent(uploadUrl)}&w=1920&q=75`;

function row(overrides: Partial<ProductSitemapRow>): ProductSitemapRow {
  return {
    productId: 7,
    locale: 'en',
    slug: 'irregular-wavy-led-smart-bathroom-mirror-cabinet',
    categoryId: 4,
    categoryIsActive: true,
    updatedAt: '2026-11-27 07:25:00+00',
    isActive: true,
    ...overrides,
  };
}

test('product pages are the ones /sitemap.xml lists: active, per language, under their category', () => {
  const pages = indexableProductPages([
    row({}),
    row({ locale: 'he', slug: 'israel-irregular-wavy-led-smart-bathroom-mirror-cabinet' }),
    row({ productId: 8, slug: 'switched-off-mirror', isActive: false }),
    row({ productId: 9, locale: 'de', slug: 'spiegel-ohne-kategorie', categoryId: null, categoryIsActive: false }),
  ]);
  assert.deepEqual(
    pages.map((p) => [p.productId, p.locale, p.url]),
    [
      [7, 'en', 'https://chengtaimirror.com/en/products/mirror-cabinets/irregular-wavy-led-smart-bathroom-mirror-cabinet'],
      [7, 'he', 'https://chengtaimirror.com/he/israel-products/israel-mirror-cabinets/israel-irregular-wavy-led-smart-bathroom-mirror-cabinet'],
      [9, 'de', 'https://chengtaimirror.com/de/products/spiegel-ohne-kategorie'],
    ],
  );
});

test('photos are listed at the address the page shows them, gallery first, without repeats', () => {
  const description = [
    '<p>Frame detail.</p>',
    // The gallery's first photo again, in a smaller stored width.
    `<img src="${STORAGE}/products/wavy-cabinet-abc123-opt@768.webp" alt="Front view">`,
    `<img src="${STORAGE}/products/wavy-cabinet-detail-ghi789-opt@1600.webp" alt="Touch switch">`,
    `<img src="${STORAGE}/products/copper-free-silver-mirror-sqj2xv.webp" alt="Silver layer">`,
    '<img src="" alt="empty">',
    '<img src="relative.webp" alt="no address">',
  ].join('');

  assert.deepEqual(
    productPagePhotoUrls(
      [
        'products/wavy-cabinet-abc123-opt@1600.webp',
        'products/0061LK-6-1778724580551.jpg',
        `${STORAGE}/products/wavy-cabinet-side-def456-opt@768.webp`,
      ],
      description,
      legacySrc,
    ),
    [
      `${STORAGE}/products/wavy-cabinet-abc123-opt@1600.webp`,
      `https://chengtaimirror.com/_next/image?url=${encodeURIComponent(`${STORAGE}/products/0061LK-6-1778724580551.jpg`)}&w=1920&q=75`,
      `${STORAGE}/products/wavy-cabinet-side-def456-opt@1600.webp`,
      `${STORAGE}/products/wavy-cabinet-detail-ghi789-opt@1600.webp`,
      `${STORAGE}/products/copper-free-silver-mirror-sqj2xv.webp`,
    ],
  );
});

test('a page lists at most the 1,000 photos Google reads', () => {
  const gallery = Array.from({ length: MAX_IMAGES_PER_PAGE + 5 }, (_, i) => `products/p${i}-abc123-opt@1600.webp`);
  assert.equal(productPagePhotoUrls(gallery, null, legacySrc).length, MAX_IMAGES_PER_PAGE);
});

test('the photo sitemap escapes addresses and declares the image namespace', () => {
  const pageUrl = 'https://chengtaimirror.com/en/products/mirror-cabinets/irregular-wavy-led-smart-bathroom-mirror-cabinet';
  const nextImage = `https://chengtaimirror.com/_next/image?url=${encodeURIComponent(`${STORAGE}/products/0061LK-6-1778724580551.jpg`)}&w=1920&q=75`;
  assert.equal(
    imageSitemapXml([
      {
        url: pageUrl,
        lastModified: '2026-11-27 07:25:00+00',
        images: [`${STORAGE}/products/wavy-cabinet-abc123-opt@1600.webp`, nextImage],
      },
    ]),
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
      '<url>',
      `<loc>${pageUrl}</loc>`,
      '<lastmod>2026-11-27T07:25:00Z</lastmod>',
      '<image:image>',
      `<image:loc>${STORAGE}/products/wavy-cabinet-abc123-opt@1600.webp</image:loc>`,
      '</image:image>',
      '<image:image>',
      `<image:loc>${nextImage.replace(/&/g, '&amp;')}</image:loc>`,
      '</image:image>',
      '</url>',
      '</urlset>',
      '',
    ].join('\n'),
  );
});
