'use client';

import { useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Mail } from 'lucide-react';
import TrackedContactLink from '@/components/public/TrackedContactLink';
import {
  INQUIRY_ADMIN_EMAIL,
  parseStoredInquirySalesContact,
  readStoredInquirySalesContact,
} from '@/lib/inquiry-sales-contact';

// The form stores the contact before it navigates here, and sessionStorage has
// no same-tab change event, so there is nothing to subscribe to.
const subscribe = () => () => {};
// The prerendered page doesn't know the salesperson: it names the company.
const serverSnapshot = () => null;

// Email addresses stay on one line and read left to right, Hebrew included.
const linkClassName =
  'whitespace-nowrap text-ink underline decoration-bronze/40 underline-offset-4 hover:text-bronze transition-colors';

/**
 * Thank-you page: who has the inquiry, and where to write if they don't reply.
 * When nobody can be named (the page was opened directly, or the pick failed),
 * the same box names the company, so the page looks complete either way.
 */
export default function InquirySalesContact({ companyName }: { companyName: string }) {
  const t = useTranslations('contact');
  const stored = useSyncExternalStore(subscribe, readStoredInquirySalesContact, serverSnapshot);
  const contact = useMemo(() => parseStoredInquirySalesContact(stored), [stored]);

  const adminLink = (chunks: ReactNode) => (
    <TrackedContactLink
      href={`mailto:${INQUIRY_ADMIN_EMAIL}`}
      method="email"
      location="thank_you_admin"
      dir="ltr"
      className={linkClassName}
    >
      {chunks}
    </TrackedContactLink>
  );

  const emails = [contact?.email, contact?.otherEmail].filter((email): email is string => Boolean(email));

  return (
    <div className="bg-sand border border-warm-border p-7 sm:p-9" style={{ transitionDelay: '250ms' }} data-reveal>
      <p className="text-[12px] font-body font-medium text-espresso-light/85 uppercase tracking-[0.1em]">
        {t('salesContactLabel')}
      </p>
      <p className="mt-3 font-display text-[34px] sm:text-[38px] font-normal text-ink leading-[1.05] tracking-[-0.015em] text-balance">
        <bdi>{contact ? contact.name : companyName}</bdi>
      </p>
      {contact?.title && (
        <p className="mt-1.5 text-[15px] font-body text-espresso-light leading-snug text-balance">
          <bdi>{contact.title}</bdi>
        </p>
      )}
      {emails.length > 0 && (
        <div className="mt-5">
          {emails.map((email) => (
            <p key={email} className="flex items-center gap-3 text-[15px] sm:text-[16px] font-body">
              <Mail size={16} strokeWidth={1.5} className="shrink-0 text-bronze" aria-hidden />
              <TrackedContactLink
                href={`mailto:${email}`}
                // Count the click, but never send a salesperson's address to analytics.
                trackingHref="mailto:salesperson"
                method="email"
                location="thank_you_sales"
                dir="ltr"
                className={`py-1.5 ${linkClassName}`}
              >
                {email}
              </TrackedContactLink>
            </p>
          ))}
        </div>
      )}
      <p className="mt-6 pt-6 border-t border-bronze/25 text-[14px] font-body text-espresso-light leading-[1.65] text-pretty">
        {contact
          ? t.rich('salesFallback', { name: contact.name, email: INQUIRY_ADMIN_EMAIL, link: adminLink })
          : t.rich('salesFallbackGeneral', { email: INQUIRY_ADMIN_EMAIL, link: adminLink })}
      </p>
    </div>
  );
}
