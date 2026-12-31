'use client';

import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { useLocale } from 'next-intl';
import { sendGAEvent } from '@next/third-parties/google';
import { track } from '@vercel/analytics';

export type DirectContactMethod = 'email' | 'whatsapp';

const eventByMethod: Record<DirectContactMethod, string> = {
  email: 'contact_email_click',
  whatsapp: 'contact_whatsapp_click',
};

type TrackedContactLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'> & {
  href: string;
  /** Recorded instead of href, to keep a person's own address out of analytics. */
  trackingHref?: string;
  method: DirectContactMethod;
  location: string;
  children: ReactNode;
};

export default function TrackedContactLink({
  href,
  trackingHref,
  method,
  location,
  children,
  ...anchorProps
}: TrackedContactLinkProps) {
  const locale = useLocale();

  function handleClick() {
    const eventName = eventByMethod[method];
    const payload = { method, location, locale, href: trackingHref ?? href };

    sendGAEvent('event', eventName, payload);
    track(eventName, payload);
  }

  return (
    <a {...anchorProps} href={href} onClick={handleClick}>
      {children}
    </a>
  );
}
