'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations, useLocale } from 'next-intl';
import { Facebook, Instagram } from 'lucide-react';
import TrackedContactLink from '@/components/public/TrackedContactLink';
import { localizedPath } from '@/lib/public-paths';
import { SOCIAL_PROFILES, pageCopy } from '@/lib/seo';

const SOCIAL_ICONS = { instagram: Instagram, facebook: Facebook } as const;

export default function Footer() {
  const t = useTranslations('footer');
  const nav = useTranslations('nav');
  const locale = useLocale();

  const year = new Date().getFullYear();
  const brandName = locale === 'he' ? 'מראות Chengtai' : 'Chengtai Mirror';
  const companyDisplayName = locale === 'he' ? 'Jiaxing Chengtai מראות בע״מ' : 'Jiaxing Chengtai Mirror Co., Ltd';

  // The headline states what the company is, in each locale's words. On the
  // homepage it is the page's H1: the hero is image-led, and a visible
  // heading down here replaces the old sr-only one (hidden keyword text).
  // Every other page has its own H1, so there it stays an H2.
  // Set in upright Bodoni Moda at 24/30px: in the big Cormorant display size
  // the slogan read like an ad. Bodoni has no Hebrew glyphs, so Hebrew keeps
  // the locale's display face.
  const headlineFont = locale === 'he' ? 'font-display' : 'font-accent';
  const pathname = usePathname();
  const isHome = pathname === `/${locale}` || pathname === localizedPath(locale, '');
  const Headline = isHome ? 'h1' : 'h2';
  const homeCopy = pageCopy(locale, 'home');
  const headline = homeCopy.h1 ?? homeCopy.title;

  const socials = SOCIAL_PROFILES.filter((p) => p.url).map((p) => ({
    ...p,
    Icon: SOCIAL_ICONS[p.id],
  }));

  return (
    <footer className="bg-ink text-cream/85">
      {/* Only the homepage H1 is eligible for snippets; keep other footer text excluded. */}
      <div className="container-wide pt-24 pb-10" data-nosnippet={isHome ? undefined : ''}>
        {/* Wordmark row */}
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-10 pb-14 border-b border-cream/15">
          <div>
            <p className="font-body text-[13px] font-semibold tracking-[0.16em] uppercase text-bronze-light mb-4">
              <span data-nosnippet="">{companyDisplayName}</span>
            </p>
            <Headline className={`${headlineFont} text-[24px] md:text-[30px] font-normal leading-[1.15] tracking-normal text-cream`}>
              {headline}
            </Headline>
          </div>
          <Link
            href={localizedPath(locale, '/contact')}
            className="group inline-flex items-center gap-3 self-start md:self-end bg-cream text-ink px-8 h-12 text-[12px] font-body font-semibold tracking-[0.16em] uppercase hover:bg-bronze-light transition-colors"
          >
            <span data-nosnippet="">{t('startInquiry')}</span>
            <span data-nosnippet="" className="transition-transform duration-500 group-hover:translate-x-1 rtl:-scale-x-100">→</span>
          </Link>
        </div>

        {/* Info grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-12 md:gap-8 pt-14" data-nosnippet="">
          {/* Since — first column */}
          <div className="md:text-start">
            <p className="text-[13px] font-body font-semibold tracking-[0.16em] uppercase text-bronze-light mb-5">
              {t('sinceLabel')}
            </p>
            <p className="font-display text-5xl md:text-6xl font-normal text-cream leading-none">2005</p>
            <p className="mt-4 text-[14px] font-body font-normal text-cream/80 leading-[1.55] max-w-xs">
              {t('sinceBody')}
            </p>
          </div>

          {/* Quick Links — middle column, centered */}
          <div className="md:text-center md:flex md:flex-col md:items-center">
            <p className="text-[13px] font-body font-semibold tracking-[0.16em] uppercase text-bronze-light mb-5">
              {t('quickLinks')}
            </p>
            <nav className="flex flex-col gap-3 text-[15px] font-body font-normal md:items-center">
              <Link href={localizedPath(locale, '')} className="text-cream hover:text-bronze-light transition-colors">
                {nav('home')}
              </Link>
              <Link href={localizedPath(locale, '/products')} className="text-cream hover:text-bronze-light transition-colors">
                {nav('products')}
              </Link>
              <Link href={localizedPath(locale, '/videos')} className="text-cream hover:text-bronze-light transition-colors">
                {nav('videos')}
              </Link>
              <Link href={localizedPath(locale, '/about')} className="text-cream hover:text-bronze-light transition-colors">
                {nav('about')}
              </Link>
              <Link href={localizedPath(locale, '/contact')} className="text-cream hover:text-bronze-light transition-colors">
                {nav('contact')}
              </Link>
            </nav>

            {/* Social profiles. Labelled for screen readers rather than by
                visible text — the icons sit under the nav as a compact row. */}
            {socials.length > 0 && (
              <div className="mt-7">
                <p className="sr-only">{t('followUs')}</p>
                <ul className="flex items-center gap-4 md:justify-center">
                  {socials.map(({ id, label, url, Icon }) => (
                    <li key={id}>
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer me"
                        aria-label={`${brandName} — ${label}`}
                        title={label}
                        className="flex h-10 w-10 items-center justify-center border border-cream/25 text-cream transition-colors duration-300 hover:border-bronze-light hover:text-bronze-light focus:outline-none focus-visible:ring-1 focus-visible:ring-bronze-light"
                      >
                        <Icon size={18} strokeWidth={1.5} aria-hidden />
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Contact — third column */}
          <div className="md:text-start">
            <p className="text-[13px] font-body font-semibold tracking-[0.16em] uppercase text-bronze-light mb-5">
              {t('contactUs')}
            </p>
            <div className="space-y-4 text-[15px] font-body font-normal leading-[1.55]">
              <TrackedContactLink
                href="mailto:inquiry@chengtaimirror.com"
                method="email"
                location="footer"
                className="block text-cream hover:text-bronze-light transition-colors"
              >
                inquiry@chengtaimirror.com
              </TrackedContactLink>
              <TrackedContactLink
                href="https://wa.me/8617860567239"
                method="whatsapp"
                location="footer"
                target="_blank"
                rel="noopener noreferrer"
                className="block text-cream hover:text-bronze-light transition-colors"
              >
                +86 178 6056 7239
              </TrackedContactLink>
              <p className="text-cream/80 max-w-sm">
                No. 768 Xinda Road, Xinfeng Town,<br />
                Nanhu District, Jiaxing, Zhejiang, China
              </p>
            </div>
          </div>
        </div>

        {/* Bottom rule */}
        <div className="border-t border-cream/15 mt-16 pt-8 flex flex-col md:flex-row justify-between items-center gap-4" data-nosnippet="">
          <div className="flex flex-col md:flex-row items-center gap-x-8 gap-y-3 text-[13px] font-body font-normal text-cream/70">
            <p>{t('copyright', { year })}</p>
            <div className="flex items-center gap-6">
              <Link href={localizedPath(locale, '/privacy')} className="transition-colors hover:text-bronze-light">
                {t('privacy')}
              </Link>
              <Link href={localizedPath(locale, '/legal-notice')} className="transition-colors hover:text-bronze-light">
                {t('legalNotice')}
              </Link>
            </div>
          </div>
          <Link
            href="/cms/login"
            aria-label={t('staffPortalAria')}
            className="group inline-flex items-center gap-2 text-[12px] font-body font-semibold tracking-[0.14em] uppercase text-cream/60 transition-colors duration-300 hover:text-bronze-light focus-visible:text-bronze-light focus-visible:outline-none"
          >
            {t('staffPortal')}
            <span aria-hidden className="inline-block transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-px rtl:-scale-x-100">
              ↗
            </span>
          </Link>
        </div>
      </div>
    </footer>
  );
}
