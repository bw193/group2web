import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight } from 'lucide-react';
import TrackedContactLink from '@/components/public/TrackedContactLink';
import InquirySalesContact from '@/components/public/InquirySalesContact';
import { localizedPath } from '@/lib/public-paths';
import { robotsForPublicPage } from '@/lib/indexing';
import { localizedSiteName } from '@/lib/seo';

// Post-submission confirmation. Its whole job is to be a stable URL the user
// reaches after the contact form succeeds — the Google Ads "Submit lead form"
// conversion destination. noindex (utility page), no DB query, no images.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'contact' });
  const localeRobots = robotsForPublicPage(locale);
  return {
    title: t('successHeading'),
    description: t('success'),
    robots: localeRobots ?? { index: false, follow: true },
  };
}

export default async function ContactThankYouPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('contact');
  const tNav = await getTranslations('nav');

  // Laid out like the contact page the customer just came from: the text on the
  // left, a sand box on the right (below the text on phones).
  return (
    <section className="bg-cream">
      <div className="container-narrow pt-14 pb-20 md:pt-24 md:pb-32">
        <div className="grid gap-y-10 lg:grid-cols-[minmax(0,1fr)_25rem] lg:items-center lg:gap-x-16">
          <div data-reveal-stagger>
            <div data-reveal>
              <svg viewBox="0 0 56 56" className="tick-draw w-14 h-14 text-bronze" aria-hidden>
                <circle cx="28" cy="28" r="27" pathLength={1} />
                <path d="M19 28.6l6.3 6.3L37.6 22.6" pathLength={1} />
              </svg>
            </div>
            <p
              className="mt-7 text-[13px] font-body font-medium text-bronze uppercase tracking-[0.18em]"
              data-reveal
            >
              {t('successLabel')}
            </p>
            <h1
              className="mt-4 font-display text-[44px] sm:text-[56px] lg:text-[68px] font-normal text-ink tracking-[-0.025em] leading-[1.02]"
              data-reveal
            >
              {t('successHeading')}
            </h1>
            <p
              className="mt-5 max-w-lg text-[17px] md:text-[18px] font-body text-ink leading-[1.6] text-pretty"
              data-reveal
            >
              {t('success')}
            </p>
          </div>

          <InquirySalesContact companyName={localizedSiteName(locale)} />
        </div>

        <div
          className="mt-12 lg:mt-16 pt-9 border-t border-warm-border flex flex-col gap-y-8 lg:flex-row lg:items-center lg:justify-between"
          data-reveal
        >
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
            <Link href={localizedPath(locale, '/products')} className="btn-primary group">
              {tNav('products')}
              <ArrowRight
                size={14}
                strokeWidth={1.75}
                className="ms-3 transition-transform duration-500 group-hover:translate-x-1 rtl:-scale-x-100"
              />
            </Link>
            <Link href={localizedPath(locale, '')} className="btn-ghost">
              {tNav('home')}
            </Link>
          </div>

          <p className="text-[15px] font-body text-espresso-light leading-[1.8]">
            {t('directLine')}{' '}
            <TrackedContactLink
              href="mailto:inquiry@chengtaimirror.com"
              method="email"
              location="thank_you"
              dir="ltr"
              className="whitespace-nowrap text-ink underline decoration-bronze/40 underline-offset-4 hover:text-bronze transition-colors"
            >
              inquiry@chengtaimirror.com
            </TrackedContactLink>
            <span className="mx-2 text-ink-light" aria-hidden>·</span>
            <TrackedContactLink
              href="https://wa.me/8617860567239"
              method="whatsapp"
              location="thank_you"
              target="_blank"
              rel="noopener noreferrer"
              className="text-ink underline decoration-bronze/40 underline-offset-4 hover:text-bronze transition-colors"
            >
              WhatsApp
            </TrackedContactLink>
          </p>
        </div>
      </div>
    </section>
  );
}
