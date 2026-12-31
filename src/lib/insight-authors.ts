import { SALES_TEAM } from '@/lib/sales-team';

// Contact emails for Insight bylines. article_translations.author is free
// text typed in the CMS, so this keys on the name as written: the lookup
// trims, collapses spaces and ignores case ("Isla Zhang " still matches).
// Each writer's bylines and address are in the sales team list
// (src/lib/sales-team.ts). Bylines without an entry (desk names such as
// "Studio Notes") show no email.
const normalizeByline = (author: string) => author.trim().replace(/\s+/g, ' ').toLowerCase();

const AUTHOR_EMAILS = new Map(
  SALES_TEAM.flatMap((person) =>
    person.bylines.map((byline) => [normalizeByline(byline), person.contactEmail] as const),
  ),
);

export function authorEmail(author: string | null | undefined): string | null {
  if (!author) return null;
  return AUTHOR_EMAILS.get(normalizeByline(author)) ?? null;
}
