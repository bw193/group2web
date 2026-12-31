// Job titles employees set for themselves in the CMS (My profile). The inquiry
// thank-you page shows the salesperson's title under their name, exactly as
// typed, in every language of the site.

export const JOB_TITLE_MAX_LENGTH = 60;

/**
 * A job title cleaned for display: trimmed, with runs of spaces and line
 * breaks collapsed to one space. null for an empty title; undefined for one
 * that can't be shown (not text, too long, or with invisible control or
 * direction characters that could disguise it).
 */
export function normalizeJobTitle(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return undefined;

  const title = value.replace(/\s+/g, ' ').trim();
  if (!title) return null;
  if (title.length > JOB_TITLE_MAX_LENGTH) return undefined;
  if (/[\p{Cc}\p{Cf}]/u.test(title)) return undefined;
  return title;
}
