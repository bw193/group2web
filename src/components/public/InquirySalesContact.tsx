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
// The prerendered page doesn't know the salesperson: it shows the general line.
const serverSnapshot = () => null;

// Email addresses stay on one line and read left to right, Hebrew included.
const linkClassName =
  'whitespace-nowrap text-ink underline decoration-bronze/40 underline-offset-4 hover:text-bronze transition-colors';

/** Thank-you page: who has the inquiry, and where to write if they don't reply. */
export default function InquirySalesContact() {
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

  if (!contact) {
    return (
      <p className="mt-6 text-[15px] font-body text-ink-mid leading-[1.6] max-w-lg" data-reveal>
        {t.rich('salesFallbackGeneral', { email: INQUIRY_ADMIN_EMAIL, link: adminLink })}
      </p>
    );
  }

  return (
    <div className="mt-8 bg-sand p-6 md:p-7 max-w-lg" data-reveal>
      <p className="text-[12px] font-body font-medium text-ink-mid uppercase tracking-[0.1em]">
        {t('salesContactLabel')}
      </p>
      <p className="mt-2 font-display text-[24px] font-normal text-ink leading-tight">
        <bdi>{contact.name}</bdi>
      </p>
      <p className="mt-2 flex items-center gap-2 text-[15px] font-body">
        <Mail size={15} strokeWidth={1.75} className="shrink-0 text-bronze" aria-hidden />
        <TrackedContactLink
          href={`mailto:${contact.email}`}
          // Count the click, but never send a salesperson's address to analytics.
          trackingHref="mailto:salesperson"
          method="email"
          location="thank_you_sales"
          dir="ltr"
          className={linkClassName}
        >
          {contact.email}
        </TrackedContactLink>
      </p>
      <p className="mt-5 pt-5 border-t border-warm-border text-[14px] font-body text-ink-mid leading-[1.6]">
        {t.rich('salesFallback', { name: contact.name, email: INQUIRY_ADMIN_EMAIL, link: adminLink })}
      </p>
    </div>
  );
}
