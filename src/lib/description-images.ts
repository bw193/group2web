// Photos inside a product's full description.
//
// Staff add them with Insert image in the CMS editor, which stores each one as
//   <figure data-description-image=""><img src alt width height><figcaption>…</figcaption></figure>
// with the staff-written description as both the alt text and the visible
// caption. The caption is page text, and it is what the Similarity Check
// reads, so it is what lets a photo shared by many products (the copper-free
// mirror layer diagram, say) add something unique to each page instead of more
// duplicate content. Hence the rules: every photo needs a description long
// enough to say something, and no two photos, on this product or any other,
// may share one. The editor enforces them as staff type; the product save API
// enforces them again.
//
// Dependency-free so the CMS editor, the API routes and the tests share it.

import { isOptimizedKey, optimizedSrcSet } from './optimized-images';
import { normalizeText } from './similarity';

export const MIN_DESCRIPTION_WORDS = 6;
export const MAX_DESCRIPTION_CHARS = 300;

/** A description already used on a photo in another product's description. */
export type UsedDescription = { productId: number; productName: string; description: string };

export type DescriptionIssue =
  | { kind: 'missing' | 'tooShort' | 'tooLong' | 'repeatedHere' }
  | { kind: 'usedElsewhere'; productName: string };

/** A problem with one photo; `photo` counts from 1 in page order. */
export type DescriptionImageProblem = DescriptionIssue & { photo: number };

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

/** Case, punctuation and spacing don't make a description a new one. */
function descriptionKey(text: string): string {
  return normalizeText(text);
}

/**
 * Checks one photo's description against the rules. `others` are the other
 * photos' descriptions in the same product description, `usedElsewhere` the
 * ones on other products' photos.
 */
export function checkDescription(
  text: string,
  context: { others?: readonly string[]; usedElsewhere?: readonly UsedDescription[] } = {},
): DescriptionIssue | null {
  const trimmed = text.trim();
  if (!trimmed) return { kind: 'missing' };
  if (trimmed.length > MAX_DESCRIPTION_CHARS) return { kind: 'tooLong' };
  if (countWords(trimmed) < MIN_DESCRIPTION_WORDS) return { kind: 'tooShort' };
  const key = descriptionKey(trimmed);
  if (context.others?.some((other) => descriptionKey(other) === key)) return { kind: 'repeatedHere' };
  const used = context.usedElsewhere?.find((u) => descriptionKey(u.description) === key);
  if (used) return { kind: 'usedElsewhere', productName: used.productName };
  return null;
}

// Quoted attribute values may contain ">" (older browsers don't escape it).
const IMG_TAG = /<img\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
const ATTRIBUTE = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const NAMED_ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };

function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
    const lower = name.toLowerCase();
    if (lower.startsWith('#')) {
      const code = lower[1] === 'x' ? parseInt(lower.slice(2), 16) : parseInt(lower.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    }
    return NAMED_ENTITIES[lower] ?? entity;
  });
}

function readAttributes(attributeText: string): Map<string, string> {
  const attributes = new Map<string, string>();
  for (const match of attributeText.matchAll(ATTRIBUTE)) {
    const name = match[1].toLowerCase();
    if (!attributes.has(name)) attributes.set(name, decodeEntities(match[2] ?? match[3] ?? match[4] ?? ''));
  }
  return attributes;
}

/** Every photo in a description, in page order, described by its alt text. */
export function extractDescriptionImages(
  html: string | null | undefined,
): Array<{ src: string; description: string }> {
  if (!html) return [];
  return [...html.matchAll(IMG_TAG)].map((match) => {
    const attributes = readAttributes(match[1]);
    return { src: attributes.get('src') ?? '', description: (attributes.get('alt') ?? '').trim() };
  });
}

/** Everything that stops a description with photos from being saved; empty when it can be. */
export function findDescriptionImageProblems(
  html: string | null | undefined,
  usedElsewhere: readonly UsedDescription[] = [],
): DescriptionImageProblem[] {
  const images = extractDescriptionImages(html);
  const problems: DescriptionImageProblem[] = [];
  images.forEach((image, index) => {
    const issue = checkDescription(image.description, {
      others: images.slice(0, index).map((earlier) => earlier.description),
      usedElsewhere,
    });
    if (issue) problems.push({ ...issue, photo: index + 1 });
  });
  return problems;
}

const ANY_TAG = /<\/?([a-z][a-z0-9]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
const LINE_TAGS = new Set([
  'p', 'div', 'br', 'hr', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'table', 'tr', 'figure', 'figcaption', 'blockquote',
]);

/**
 * A description as plain text, one line per paragraph, list item, table row or
 * photo, so two versions can be compared word by word. A photo reads as
 * [file name: description], so swapping the file shows up too.
 */
export function descriptionToText(html: string): string {
  const plain = (text: string) => decodeEntities(text).replace(/\s+/g, ' ');
  let out = '';
  let copiedTo = 0;
  for (const match of html.matchAll(ANY_TAG)) {
    const index = match.index ?? 0;
    out += plain(html.slice(copiedTo, index));
    copiedTo = index + match[0].length;
    const tag = match[1].toLowerCase();
    if (tag === 'img') {
      const attributes = readAttributes(match[2]);
      const file = (attributes.get('src') ?? '').split('/').pop();
      out += `\n[${file}: ${plain(attributes.get('alt') ?? '')}]\n`;
    } else if (LINE_TAGS.has(tag)) {
      out += '\n';
    } else if (tag === 'td' || tag === 'th') {
      out += ' ';
    }
  }
  out += plain(html.slice(copiedTo));
  return out
    .split('\n')
    .map((line) => line.replace(/ +/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

// The description column on the product page is at most 760px wide, inside
// the 24px (phone) to 56px (desktop) page gutters.
const DESCRIPTION_IMAGE_SIZES = '(max-width: 824px) calc(100vw - 48px), 760px';

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

/**
 * Prepares description photos for the product page: they load lazily (the
 * description sits below the fold), and uploads stored in several widths
 * (`-opt@<w>.webp`) get a srcset so phones fetch a smaller file.
 */
export function withResponsiveDescriptionImages(html: string): string {
  return html.replace(IMG_TAG, (tag, attributeText: string) => {
    const attributes = readAttributes(attributeText);
    const src = attributes.get('src');
    let extra = '';
    if (!attributes.has('loading')) extra += ' loading="lazy"';
    if (!attributes.has('decoding')) extra += ' decoding="async"';
    if (src && isOptimizedKey(src) && !attributes.has('srcset')) {
      extra += ` srcset="${escapeAttribute(optimizedSrcSet(src))}" sizes="${DESCRIPTION_IMAGE_SIZES}"`;
    }
    return extra ? tag.replace(/\s*\/?>$/, `${extra}>`) : tag;
  });
}

// A wide table (several columns of words) can't shrink below its longest
// words, so on a phone it pushed the whole page sideways: article #23 was 526px
// wide and #8 609px on a 390px screen. Each table now sits in a box that
// scrolls sideways on its own (`.article-table-wrap`, see globals.css).
const TABLE_TAG = /<(\/?)table\b[^>]*>/gi;
const TABLE_WRAP_BEFORE = /<div\b[^>]*\bclass\s*=\s*"[^"]*\barticle-table-wrap\b[^"]*"[^>]*>\s*$/i;

/**
 * Wraps every top-level `<table>` in saved rich text in
 * `<div class="article-table-wrap">`. A table that already has the wrapper is
 * left as it is, so running this twice changes nothing; tables inside tables
 * stay with their outer table, and an unclosed table is left untouched.
 */
export function withScrollableTables(html: string): string {
  if (!/<table\b/i.test(html)) return html;
  let out = '';
  let copiedTo = 0;
  let depth = 0;
  let start = 0;
  for (const match of html.matchAll(TABLE_TAG)) {
    const index = match.index ?? 0;
    if (match[1] !== '/') {
      if (depth === 0) start = index;
      depth += 1;
      continue;
    }
    if (depth === 0) continue;
    depth -= 1;
    if (depth > 0) continue;
    const end = index + match[0].length;
    if (TABLE_WRAP_BEFORE.test(html.slice(Math.max(copiedTo, start - 300), start))) continue;
    out += `${html.slice(copiedTo, start)}<div class="article-table-wrap">${html.slice(start, end)}</div>`;
    copiedTo = end;
  }
  return out + html.slice(copiedTo);
}
