import { getImageProps } from 'next/image';
import { getDb } from '@/lib/db';
import { productImages, productTranslations } from '@/lib/db/schema';
import {
  PRODUCT_GALLERY_SIZES,
  imageSitemapXml,
  indexableProductPages,
  productPagePhotoUrls,
  type ImageSitemapEntry,
} from '@/lib/image-sitemap';
import { getProductSitemapRows } from '@/lib/public-data';
import { getPublicDataSnapshot } from '@/lib/public-data-snapshot';
import { SITE_URL } from '@/lib/seo';

// Cached like /sitemap.xml: built with the snapshot, refreshed every five
// minutes, and invalidated at once by CMS writes (revalidatePublicSitemap).
export const dynamic = 'force-static';
export const revalidate = 300;

// The address next/image puts in an older photo's `src` on the product page.
function legacySrc(uploadUrl: string): string {
  const { props } = getImageProps({ src: uploadUrl, alt: '', fill: true, sizes: PRODUCT_GALLERY_SIZES });
  return `${SITE_URL}${props.src}`;
}

async function getProductPhotoSources(): Promise<{
  images: Array<{ productId: number; imageUrl: string; displayOrder: number }>;
  descriptions: Array<{ productId: number; locale: string; fullDescription: string | null }>;
}> {
  const snapshot = getPublicDataSnapshot();
  if (snapshot) {
    return { images: snapshot.data.productImages, descriptions: snapshot.data.productTranslations };
  }
  const db = getDb();
  const [images, descriptions] = await Promise.all([
    db
      .select({
        productId: productImages.productId,
        imageUrl: productImages.imageUrl,
        displayOrder: productImages.displayOrder,
      })
      .from(productImages),
    db
      .select({
        productId: productTranslations.productId,
        locale: productTranslations.locale,
        fullDescription: productTranslations.fullDescription,
      })
      .from(productTranslations),
  ]);
  return { images, descriptions };
}

// Every product page in each indexable language, with the photos it shows,
// so Google can find each photo and the page it belongs to. robots.txt
// points here.
export async function GET() {
  const entries: ImageSitemapEntry[] = [];
  try {
    const [rows, { images, descriptions }] = await Promise.all([
      getProductSitemapRows(),
      getProductPhotoSources(),
    ]);

    // In gallery order, as the product page sorts them (a stable sort keeps
    // ties in stored order).
    const gallery = new Map<number, string[]>();
    for (const image of [...images].sort((a, b) => a.displayOrder - b.displayOrder)) {
      const list = gallery.get(image.productId) ?? [];
      list.push(image.imageUrl);
      gallery.set(image.productId, list);
    }
    const descriptionOf = new Map(
      descriptions.map((d) => [`${d.productId}:${d.locale}`, d.fullDescription] as const),
    );

    for (const page of indexableProductPages(rows)) {
      const photos = productPagePhotoUrls(
        gallery.get(page.productId) ?? [],
        descriptionOf.get(`${page.productId}:${page.locale}`),
        legacySrc,
      );
      if (photos.length) entries.push({ url: page.url, lastModified: page.lastModified, images: photos });
    }
  } catch {
    // DB unavailable; serve what we have, as /sitemap.xml does.
  }

  return new Response(imageSitemapXml(entries), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
