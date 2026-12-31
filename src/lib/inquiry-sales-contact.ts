// The salesperson an inquiry went to, as the thank-you page shows it.
// POST /api/inquiries returns it only to the customer who just sent the form.
// The form keeps it in this tab's sessionStorage for the thank-you page, so a
// name or address never appears in the page's URL, which analytics records.

import { normalizeJobTitle } from '@/lib/job-title';

/** Customers write here when no salesperson has replied within a business day. */
export const INQUIRY_ADMIN_EMAIL = 'admin@chengtaimirror.com';

const STORAGE_KEY = 'chengtai.inquirySalesContact';

export interface InquirySalesContact {
  name: string;
  /** The job title they set in the CMS (My profile), shown under the name. */
  title?: string;
  email: string;
  /** The same person's other mailbox, shown under the first. */
  otherEmail?: string;
}

// Plain addresses only: nothing that could add headers (?cc=…) to a mailto link.
const EMAIL_PATTERN = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

const isUsableEmail = (email: string) => email.length <= 254 && EMAIL_PATTERN.test(email);

/** A trimmed contact, or null for anything that isn't a usable name and email. */
export function parseInquirySalesContact(value: unknown): InquirySalesContact | null {
  if (!value || typeof value !== 'object') return null;

  const { name, title, email, otherEmail } = value as Record<string, unknown>;
  if (typeof name !== 'string' || typeof email !== 'string') return null;

  const cleanName = name.trim();
  const cleanEmail = email.trim();
  if (!cleanName || cleanName.length > 100) return null;
  if (!isUsableEmail(cleanEmail)) return null;

  const contact: InquirySalesContact = { name: cleanName, email: cleanEmail };
  // A missing or unusable title is left out; the contact still stands.
  const cleanTitle = normalizeJobTitle(title);
  if (cleanTitle) contact.title = cleanTitle;
  // A bad or repeated second address is left out; the contact still stands.
  const cleanOther = typeof otherEmail === 'string' ? otherEmail.trim() : '';
  if (isUsableEmail(cleanOther) && cleanOther.toLowerCase() !== cleanEmail.toLowerCase()) {
    contact.otherEmail = cleanOther;
  }
  return contact;
}

/** Called after a successful submission; null clears an earlier inquiry's contact. */
export function rememberInquirySalesContact(contact: InquirySalesContact | null): void {
  try {
    if (contact) window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(contact));
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be blocked (strict privacy settings). The thank-you page
    // then shows its general line with the admin address instead.
  }
}

/** The stored JSON text, kept as a string so React can compare snapshots. */
export function readStoredInquirySalesContact(): string | null {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function parseStoredInquirySalesContact(raw: string | null): InquirySalesContact | null {
  if (!raw) return null;
  try {
    return parseInquirySalesContact(JSON.parse(raw));
  } catch {
    return null;
  }
}
