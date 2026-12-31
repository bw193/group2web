// The product edit history: its types, and the helpers the CMS uses to show
// what changed. Database triggers write the history, for CMS saves and scripts
// alike (drizzle/20261224021333_product_history.sql); the app only reads it.
//
// No server code in here, so the CMS screens can use it.

import { locales } from '@/i18n/config';

export type ProductChangeAction = 'created' | 'updated' | 'deleted';

/** A save in the CMS, or anything else that wrote to the database. */
export type ProductChangeSource = 'cms' | 'script';

export type SpecPair = [key: string, value: string];
export type HistoryPhoto = { url: string; main: boolean };

/**
 * One field a save changed. `locale` is null for fields that aren't translated.
 * `before` is null when the product or language is new, `after` when it's gone.
 */
type Change<Field extends string, Value> = {
  field: Field;
  locale: string | null;
  before: Value | null;
  after: Value | null;
};

export type ProductFieldChange =
  | Change<'name' | 'slug' | 'short_description' | 'full_description' | 'model_number' | 'category', string>
  // A JSON list, as the products table stores it.
  | Change<'tags', string>
  | Change<'is_featured' | 'is_active', boolean>
  | Change<'specs', SpecPair[]>
  | Change<'photos', HistoryPhoto[]>;

export type ProductHistoryField = ProductFieldChange['field'];

/** The order fields are listed in, the same as on the CMS form. */
const FIELD_ORDER: readonly ProductHistoryField[] = [
  'name', 'slug', 'model_number', 'category', 'short_description', 'full_description',
  'is_featured', 'is_active', 'tags', 'specs', 'photos',
];

const localeRank = (locale: string | null) => (locale ? (locales as readonly string[]).indexOf(locale) : -1);

/** A save's changes in form order, English first. */
export function sortChanges(changes: readonly ProductFieldChange[]): ProductFieldChange[] {
  return [...changes].sort(
    (a, b) => FIELD_ORDER.indexOf(a.field) - FIELD_ORDER.indexOf(b.field) || localeRank(a.locale) - localeRank(b.locale),
  );
}

/** Which fields a save changed, and in which languages. */
export function summarizeChanges(
  changes: readonly ProductFieldChange[],
): Array<{ field: ProductHistoryField; locales: string[] }> {
  const summary: Array<{ field: ProductHistoryField; locales: string[] }> = [];
  for (const { field, locale } of sortChanges(changes)) {
    let entry = summary.find((item) => item.field === field);
    if (!entry) summary.push((entry = { field, locales: [] }));
    if (locale) entry.locales.push(locale);
  }
  return summary;
}

/**
 * An account's name as the history shows it, with the login name when it
 * differs, since two accounts can share a full name. The database labels CMS
 * saves the same way (product_history.record_change).
 */
export function accountLabel(account: { fullName: string; username: string }): string {
  return account.fullName.toLowerCase() === account.username.toLowerCase()
    ? account.fullName
    : `${account.fullName} (${account.username})`;
}

export type DiffPart = { kind: 'same' | 'removed' | 'added'; text: string };

const words = (text: string) => text.match(/\S+\s*/g) ?? [];
const sameWord = (a: string, b: string) => a.trimEnd() === b.trimEnd();

// Comparing two texts takes (words before x words after) steps. Descriptions run
// to a few hundred words; past 3,000 or so, a text just shows as replaced.
const MAX_DIFF_STEPS = 9_000_000;
// With a smaller share of words in common than this, a text was rewritten, and
// marking it word by word is a jumble: show the old text, then the new one.
const MIN_SHARED = 0.4;
// For the same reason, two replacements this few words apart show as one: a lone
// "the" in the middle of a rewritten sentence only gets in the way.
const MAX_WORDS_BETWEEN = 2;

/** What changed between two texts, word by word. No changes means only spacing differs. */
export function diffWords(before: string, after: string): DiffPart[] {
  const a = words(before);
  const b = words(after);
  let start = 0;
  while (start < a.length && start < b.length && sameWord(a[start], b[start])) start += 1;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && sameWord(a[endA - 1], b[endB - 1])) {
    endA -= 1;
    endB -= 1;
  }

  const parts: DiffPart[] = [];
  const add = (kind: DiffPart['kind'], text: string) => {
    if (text) parts.push({ kind, text });
  };
  add('same', b.slice(0, start).join(''));
  for (const change of diffMiddle(a.slice(start, endA), b.slice(start, endB))) {
    add('removed', change.removed);
    add('added', change.added);
    add('same', change.sameAfter);
  }
  add('same', b.slice(endB).join(''));
  return parts;
}

interface TextChange {
  removed: string;
  added: string;
  /** The unchanged words up to the next change. */
  sameAfter: string;
}

/** The changes between two word lists that start and end differently. */
function diffMiddle(oldWords: string[], newWords: string[]): TextChange[] {
  const n = oldWords.length;
  const m = newWords.length;
  const replaced = [{ removed: oldWords.join(''), added: newWords.join(''), sameAfter: '' }];
  if (n * m > MAX_DIFF_STEPS) return replaced;

  // shared[i * width + j]: the most words, in order, that the old text from i on
  // and the new text from j on have in common.
  const width = m + 1;
  const shared = new Uint16Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      shared[i * width + j] = sameWord(oldWords[i], newWords[j])
        ? shared[(i + 1) * width + j + 1] + 1
        : Math.max(shared[(i + 1) * width + j], shared[i * width + j + 1]);
    }
  }
  if (shared[0] < Math.max(n, m) * MIN_SHARED) return replaced;

  const changes: TextChange[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    const change: TextChange = { removed: '', added: '', sameAfter: '' };
    while ((i < n || j < m) && !(i < n && j < m && sameWord(oldWords[i], newWords[j]))) {
      if (j === m || (i < n && shared[(i + 1) * width + j] >= shared[i * width + j + 1])) {
        change.removed += oldWords[i];
        i += 1;
      } else {
        change.added += newWords[j];
        j += 1;
      }
    }
    while (i < n && j < m && sameWord(oldWords[i], newWords[j])) {
      change.sameAfter += newWords[j];
      i += 1;
      j += 1;
    }
    changes.push(change);
  }
  return changes.reduce(joinReplacements, []);
}

function joinReplacements(joined: TextChange[], change: TextChange): TextChange[] {
  const last = joined[joined.length - 1];
  const bothReplace = last?.removed && last.added && change.removed && change.added;
  if (bothReplace && words(last.sameAfter).length <= MAX_WORDS_BETWEEN) {
    last.removed += last.sameAfter + change.removed;
    last.added += last.sameAfter + change.added;
    last.sameAfter = change.sameAfter;
  } else {
    joined.push(change);
  }
  return joined;
}

/** Shortens long unchanged stretches to the few words around each change. */
export function condenseDiff(parts: readonly DiffPart[], context = 10): DiffPart[] {
  return parts.map((part, index) => {
    if (part.kind !== 'same') return part;
    const all = words(part.text);
    const head = index > 0 ? all.slice(0, context) : [];
    const tail = index < parts.length - 1 ? all.slice(-context) : [];
    if (all.length <= head.length + tail.length + 5) return part;
    return { kind: 'same', text: `${head.join('')}… ${tail.join('')}` };
  });
}

/** The spec rows that differ. Rows are matched by name, so moving one isn't a change. */
export function diffSpecs(
  before: readonly SpecPair[],
  after: readonly SpecPair[],
): Array<{ key: string; before: string | null; after: string | null }> {
  // A name can appear twice, so match the first with the first, and so on.
  const index = (pairs: readonly SpecPair[]) => {
    const seen = new Map<string, number>();
    return new Map(
      pairs.map(([key, value]) => {
        const nth = seen.get(key) ?? 0;
        seen.set(key, nth + 1);
        return [`${nth} ${key}`, { key, value }];
      }),
    );
  };
  const oldRows = index(before);
  const newRows = index(after);
  return [...new Set([...oldRows.keys(), ...newRows.keys()])]
    .map((id) => {
      const oldRow = oldRows.get(id);
      const newRow = newRows.get(id);
      return { key: (newRow ?? oldRow)!.key, before: oldRow?.value ?? null, after: newRow?.value ?? null };
    })
    .filter((row) => row.before !== row.after);
}

/** `list` without the items of `other`, each taken out once. */
function without(list: readonly string[], other: readonly string[]): string[] {
  const rest = [...other];
  return list.filter((item) => {
    const at = rest.indexOf(item);
    if (at === -1) return true;
    rest.splice(at, 1);
    return false;
  });
}

/** What happened to a product's photos. */
export function diffPhotos(before: readonly HistoryPhoto[], after: readonly HistoryPhoto[]) {
  const urls = (photos: readonly HistoryPhoto[]) => photos.map((photo) => photo.url);
  const main = (photos: readonly HistoryPhoto[]) => urls(photos.filter((photo) => photo.main)).join('\n');
  const removed = without(urls(before), urls(after));
  const added = without(urls(after), urls(before));
  return {
    removed,
    added,
    mainChanged: main(before) !== main(after),
    reordered: without(urls(before), removed).join('\n') !== without(urls(after), added).join('\n'),
  };
}
