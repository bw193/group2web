import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import HeroBanner from '@/components/public/HeroBanner';
import GalleryImage from '@/components/public/GalleryImage';
import ManufacturerHighlights from '@/components/public/ManufacturerHighlights';
import FeaturedProductsSection from '@/components/public/FeaturedProductsSection';
import CustomizationWorkflowSection from '@/components/public/CustomizationWorkflowSection';
import FacilitySection from '@/components/public/FacilitySection';
import CertificationsSection from '@/components/public/CertificationsSection';
import WorldwideExhibitionSection from '@/components/public/WorldwideExhibitionSection';
import FaqSection from '@/components/public/FaqSection';
import { JsonLd } from '@/components/seo/JsonLd';
import { getHomePagePublicData } from '@/lib/public-data';
import {
  ADDRESS,
  CONTACT_EMAIL,
  CONTACT_PHONE,
  SITE_LEGAL_NAME,
  SITE_LOGO_URL,
  SITE_OG_IMAGE,
  SITE_URL,
  ORG_KNOWS_ABOUT,
  ORG_CERTIFICATIONS,
  SOCIAL_SAME_AS,
  buildAlternates,
  localeToOg,
  localizedSiteName,
  localizedUrl,
  pageCopy,
} from '@/lib/seo';
import { localizedPath } from '@/lib/public-paths';
import { rotateDaily } from '@/lib/daily-rotation';
import { ArrowRight } from 'lucide-react';

export const revalidate = 300; // ISR: rebuild at most every 5 minutes

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const copy = pageCopy(locale, 'home');
  const url = localizedUrl(locale, '');
  const siteName = localizedSiteName(locale);

  return {
    title: copy.title,
    description: copy.description,
    alternates: buildAlternates(locale, ''),
    openGraph: {
      type: 'website',
      url,
      siteName,
      title: copy.title,
      description: copy.description,
      locale: localeToOg(locale),
      images: [{ url: SITE_OG_IMAGE, width: 1200, height: 630, alt: siteName }],
    },
    twitter: {
      card: 'summary_large_image',
      title: copy.title,
      description: copy.description,
      images: [SITE_OG_IMAGE],
    },
  };
}

// FAQ fallback used both by the client UI and JSON-LD when DB is empty.
const FALLBACK_FAQ_FOR_SEO: { q: string; a: string }[] = [
  { q: 'Do you accept sample orders?', a: 'Yes - we support our customers in ordering samples to test quality and function before placing a full production order.' },
  { q: 'What is your typical lead time?', a: 'Generally 10-15 days for standard orders. Larger volumes are scheduled with you in advance.' },
  { q: 'Do you have an MOQ restriction?', a: 'Low MOQ - even a single piece is acceptable for sample checking.' },
  { q: 'Do you operate your own factory?', a: 'Yes. We have specialized in mirror manufacturing since 2005 - LED, bathroom, dressing, and full mirror cabinets, all in-house.' },
  { q: 'Can we print our own logo on the products?', a: 'Yes. Confirm the design against our pre-production sample and let us know before production begins.' },
  { q: 'Do you offer a warranty on the products?', a: 'Every product ships with a 3-year standard warranty.' },
];

const FALLBACK_FAQ_FOR_SEO_HE: { q: string; a: string }[] = [
  { q: 'האם אתם מקבלים הזמנות לדוגמה?', a: 'כן - אנו תומכים בהזמנת דוגמאות לבדיקת איכות ותפקוד לפני הזמנת ייצור מלאה.' },
  { q: 'מהו זמן האספקה הטיפוסי שלכם?', a: 'בדרך כלל 10-15 ימים להזמנות סטנדרטיות. כמויות גדולות מתוזמנות איתכם מראש.' },
  { q: 'האם יש מגבלת MOQ?', a: 'MOQ נמוך - גם יחידה אחת מתאימה לבדיקת דוגמה.' },
  { q: 'האם אתם מפעילים מפעל משלכם?', a: 'כן. אנו מתמחים בייצור מראות LED, מוצרי אמבטיה, פריטי הלבשה וארונות מראה - הכול בתוך המפעל.' },
  { q: 'האם אפשר להדפיס את הלוגו שלנו על המוצרים?', a: 'כן. אשרו את העיצוב מול דוגמת טרום הייצור ועדכנו אותנו לפני תחילת הייצור.' },
  { q: 'האם אתם מציעים אחריות על המוצרים?', a: 'כל מוצר נשלח עם אחריות סטנדרטית ל-3 שנים.' },
];

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('home');
  const siteName = localizedSiteName(locale);
  const homeCopy = pageCopy(locale, 'home');
  const heading = homeCopy.h1 ?? homeCopy.title;
  const {
    bannerSlides,
    featuredProducts: featuredWithDetails,
    categories: categoryOptions,
    facilityPhotos: facilityPhoto,
    certificationPhotos: certPhotos,
    exhibitionPhotos,
    faqs: finalFaqs,
  } = await getHomePagePublicData(locale);

  // Featured grid rotates daily: every featured product is a candidate, and
  // the day's seed picks which eight lead. Deterministic per calendar day, so
  // ISR regenerations and every locale agree on the same order.
  const featuredForToday = rotateDaily(featuredWithDetails);

  // FAQs for JSON-LD: prefer DB content; fall back to the same list the
  // client component shows so structured data is always present.
  const seoFaqs = finalFaqs.length > 0 ? finalFaqs : locale === 'he' ? FALLBACK_FAQ_FOR_SEO_HE : FALLBACK_FAQ_FOR_SEO;

  const organization = {
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    name: SITE_LEGAL_NAME,
    alternateName: siteName,
    url: SITE_URL,
    logo: SITE_LOGO_URL,
    foundingDate: '2005',
    knowsAbout: ORG_KNOWS_ABOUT,
    hasCertification: ORG_CERTIFICATIONS,
    sameAs: SOCIAL_SAME_AS,
    address: { '@type': 'PostalAddress', ...ADDRESS },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        contactType: 'sales',
        email: CONTACT_EMAIL,
        telephone: CONTACT_PHONE,
        areaServed: 'Worldwide',
        availableLanguage: ['English', 'Spanish', 'Portuguese', 'French', 'Italian', 'German', 'Hebrew'],
      },
    ],
  };

  const website = {
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    url: SITE_URL,
    name: siteName,
    publisher: { '@id': `${SITE_URL}/#organization` },
    inLanguage: locale,
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${localizedUrl(locale, '/products')}?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: seoFaqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };

  return (
    <>
      <JsonLd
        id="ld-org-website"
        data={{ '@context': 'https://schema.org', '@graph': [organization, website] }}
      />
      <JsonLd id="ld-faq" data={faqJsonLd} />

      <HeroBanner
        slides={bannerSlides}
        fallbackTitle={t('heroTitle')}
        fallbackSubtitle={t('heroSubtitle')}
        fallbackCta={t('heroCta')}
        fallbackHref={localizedPath(locale, '/contact')}
      />

      {/* Keep the heading in the initial HTML and clear of the artwork on every slide. */}
      <div className="container-wide">
        <div
          className="home-intro relative grid items-start gap-5 pt-4 text-center md:gap-7 md:pt-6 lg:grid-cols-[1.7fr_1fr] lg:gap-12 lg:pb-10 lg:text-start xl:gap-14"
          data-reveal="cascade"
          data-reveal-repeat
        >
          <div className="min-w-0">
            <h1 className="-mx-2 hyphens-none font-display text-balance text-[clamp(1.75rem,8vw,3.125rem)] font-medium leading-[1.06] tracking-[-0.025em] text-ink [overflow-wrap:anywhere] sm:mx-auto lg:mx-0 lg:text-[clamp(2.25rem,3.8vw,3.25rem)]">
              {/* Keep the two product names intact on small screens. */}
              {heading.split(/(Bathroom Mirror|Mirror Cabinet)/).map((part, i) =>
                i % 2 ? <span key={i} className="whitespace-nowrap">{part}</span> : part
              )}
            </h1>
            <p className="mx-auto mt-4 max-w-[62ch] text-pretty text-[15px] leading-[1.6] text-espresso-light md:text-[17px] lg:mx-0">
              {t('manufacturerIntro')}
            </p>
            <Link
              href={localizedPath(locale, '/about')}
              className="home-factory-link group mt-4 inline-flex min-h-11 items-center gap-3 text-[15px] font-medium text-ink focus-visible:outline-offset-4 md:mt-5"
            >
              {facilityPhoto[0]?.imageUrl && (
                <span className="factory-window relative h-10 w-[76px] shrink-0 overflow-hidden rounded-full bg-sand">
                  <GalleryImage path={facilityPhoto[0].imageUrl} alt="" fill sizes="76px" className="object-cover" />
                </span>
              )}
              <span className="factory-label relative py-1">{t('factoryButton')}</span>
              <ArrowRight aria-hidden size={18} strokeWidth={1.5} className="text-bronze rtl:rotate-180 motion-safe:transition-transform motion-safe:ltr:group-hover:translate-x-1 motion-safe:rtl:group-hover:-translate-x-1" />
            </Link>
          </div>
          <ManufacturerHighlights />
        </div>
      </div>

      <FeaturedProductsSection
        products={featuredForToday}
        categories={categoryOptions}
        locale={locale}
        maxVisible={8}
      />

      {/* Customization Workflow - OEM/ODM process */}
      <CustomizationWorkflowSection locale={locale} />

      {/* Factory & Numbers - editorial feature */}
      <FacilitySection
        locale={locale}
        images={facilityPhoto.map((p) => p.imageUrl)}
      />

      {/* FAQ - Inquiries */}
      <FaqSection backendFaqs={finalFaqs} />

      {/* Certifications */}
      <CertificationsSection locale={locale} images={certPhotos.map((p) => p.imageUrl)} />

      {/* Worldwide Exhibitions - hidden when no photos are uploaded */}
      <WorldwideExhibitionSection locale={locale} photos={exhibitionPhotos} />
    </>
  );
}
