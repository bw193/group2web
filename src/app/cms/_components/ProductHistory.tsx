'use client';

import { Fragment, useEffect, useMemo, useState } from 'react';
import { descriptionToText } from '@/lib/description-images';
import {
  condenseDiff,
  diffPhotos,
  diffSpecs,
  diffWords,
  sortChanges,
  summarizeChanges,
  type HistoryPhoto,
  type ProductChangeAction,
  type ProductChangeSource,
  type ProductFieldChange,
  type ProductHistoryField,
  type SpecPair,
} from '@/lib/product-history';
import { getUploadUrl } from '@/lib/utils';
import { useT } from '../_lib/i18n';
import type { CmsKey } from '../_lib/translations';

interface HistoryEntry {
  id: number;
  action: ProductChangeAction;
  source: ProductChangeSource;
  editorName: string | null;
  changedAt: string;
  changes: ProductFieldChange[];
}

export interface LastEdit {
  productId: number;
  source: ProductChangeSource;
  editorName: string | null;
  changedAt: string;
}

interface HistoryPage {
  entries: HistoryEntry[];
  hasMore: boolean;
  created: { by: string; at: string } | null;
}

const FIELD_LABELS: Record<ProductHistoryField, CmsKey> = {
  name: 'common.name',
  slug: 'pe.slug',
  model_number: 'pe.model',
  category: 'pe.category',
  short_description: 'pe.shortDesc',
  full_description: 'pe.fullDesc',
  is_featured: 'pe.featured',
  is_active: 'pe.active',
  tags: 'hist.tags',
  specs: 'pe.specs',
  photos: 'pe.images',
};

/** How the history shows people, times and languages, in the CMS language. */
function useHistoryFormat() {
  const { t, lang } = useT();
  const locale = lang === 'zh' ? 'zh-CN' : 'en-US';
  return {
    /** The account's name, or "Script" with the name it gave, if any. */
    editor({ source, editorName }: { source: ProductChangeSource; editorName: string | null }): string {
      if (source === 'cms') return editorName ?? t('hist.deletedAccount');
      return editorName ? t('hist.scriptBy', { name: editorName }) : t('hist.script');
    },
    time: (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }),
    language: (code: string) => new Intl.DisplayNames([locale], { type: 'language' }).of(code) ?? code,
  };
}

/** Who last changed a product, and when, for the product list. */
export function LastEditedBy({ edit }: { edit: LastEdit | undefined }) {
  const format = useHistoryFormat();
  if (!edit) return <span className="text-text-secondary">-</span>;
  return (
    <>
      <span className="block">{format.editor(edit)}</span>
      <span className="block whitespace-nowrap text-xs text-text-secondary">{format.time(edit.changedAt)}</span>
    </>
  );
}

/** Everyone who changed a product, newest first, and what they changed. The API serves it to admins only. */
export default function ProductHistory({ productId }: { productId: string }) {
  const { t } = useT();
  const format = useHistoryFormat();
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [created, setCreated] = useState<HistoryPage['created']>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  async function load(before?: number) {
    try {
      const res = await fetch(`/api/products/${productId}/history${before ? `?before=${before}` : ''}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const page = await res.json() as HistoryPage;
      setEntries((shown) => (before ? [...(shown ?? []), ...page.entries] : page.entries));
      setCreated(page.created);
      setHasMore(page.hasMore);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  // Products older than the history have no recorded start, only a creator.
  const creator = !hasMore && !entries?.some((entry) => entry.action === 'created') ? created : null;

  return (
    <section className="cms-card mt-6">
      <h2 className="text-lg font-semibold mb-1">{t('hist.title')}</h2>
      <p className="text-xs text-text-secondary mb-2">{t('hist.hint')}</p>
      {!entries && !loadFailed && <p className="py-2 text-sm text-text-secondary">{t('common.loading')}</p>}
      {entries && (
        <ul className="divide-y divide-gray-200">
          {entries.map((entry) => <HistoryItem key={entry.id} entry={entry} />)}
          {creator && (
            <li className="py-3">
              <WhoAndWhen who={creator.by} at={format.time(creator.at)} />
              <p className="text-sm text-text-secondary">{t('hist.created')}</p>
            </li>
          )}
          {entries.length === 0 && !creator && (
            <li className="py-3 text-sm text-text-secondary">{t('hist.empty')}</li>
          )}
        </ul>
      )}
      {loadFailed && <p role="alert" className="py-2 text-sm text-red-600">{t('hist.loadFailed')}</p>}
      {hasMore && entries && (
        <button
          type="button"
          onClick={() => load(entries[entries.length - 1].id)}
          className="mt-3 text-sm text-accent-navy hover:underline"
        >
          {t('hist.older')}
        </button>
      )}
    </section>
  );
}

function WhoAndWhen({ who, at }: { who: string; at: string }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-3">
      <span className="text-sm font-medium">{who}</span>
      <span className="text-xs text-text-secondary">{at}</span>
    </p>
  );
}

function HistoryItem({ entry }: { entry: HistoryEntry }) {
  const { t } = useT();
  const format = useHistoryFormat();
  const [open, setOpen] = useState(false);

  const summary = entry.action === 'updated'
    ? summarizeChanges(entry.changes)
      .map(({ field, locales }) => {
        const label = t(FIELD_LABELS[field]);
        if (locales.length === 0) return label;
        const languages = locales.length > 3
          ? t('hist.languages', { n: locales.length })
          : locales.map(format.language).join(', ');
        return `${label} (${languages})`;
      })
      .join(' · ')
    : t(entry.action === 'created' ? 'hist.created' : 'hist.deleted');

  return (
    <li className="py-3">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <WhoAndWhen who={format.editor(entry)} at={format.time(entry.changedAt)} />
          <p className="text-sm text-text-secondary">{summary}</p>
        </div>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="shrink-0 text-sm text-accent-navy hover:underline"
        >
          {t(open ? 'hist.hide' : 'hist.show')}
        </button>
      </div>
      {open && (
        <dl className="mt-3 space-y-4 border-l-2 border-gray-200 pl-4">
          {sortChanges(entry.changes).map((change) => (
            <div key={`${change.field} ${change.locale}`}>
              <dt className="mb-1 text-xs font-semibold text-gray-600">
                {t(FIELD_LABELS[change.field])}
                {change.locale && ` (${format.language(change.locale)})`}
              </dt>
              <dd className="text-sm"><ChangeDetail change={change} /></dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

function ChangeDetail({ change }: { change: ProductFieldChange }) {
  const { t } = useT();
  switch (change.field) {
    case 'is_featured':
    case 'is_active': {
      const word = (value: boolean | null) => (value === null ? '' : t(value ? 'hist.yes' : 'hist.no'));
      return <TextChange before={word(change.before)} after={word(change.after)} />;
    }
    case 'tags':
      return <TextChange before={tagList(change.before)} after={tagList(change.after)} />;
    case 'full_description':
      return (
        <TextChange before={descriptionToText(change.before ?? '')} after={descriptionToText(change.after ?? '')} />
      );
    case 'specs':
      return <SpecsChange before={change.before ?? []} after={change.after ?? []} />;
    case 'photos':
      return <PhotosChange before={change.before ?? []} after={change.after ?? []} />;
    default:
      return <TextChange before={change.before ?? ''} after={change.after ?? ''} />;
  }
}

/** Tags as the form shows them. A script can have stored something that isn't a list. */
function tagList(json: string | null): string {
  try {
    return (JSON.parse(json || '[]') as string[]).join(', ');
  } catch {
    return json ?? '';
  }
}

function Removed({ children }: { children: string }) {
  return <del className="bg-red-50 text-red-800">{children}</del>;
}

function Added({ children }: { children: string }) {
  return <ins className="bg-green-50 text-green-800 no-underline">{children}</ins>;
}

/** The words that changed, with a few words around them, and the full old text on request. */
function TextChange({ before, after }: { before: string; after: string }) {
  const { t } = useT();
  const parts = useMemo(() => diffWords(before, after), [before, after]);
  if (!parts.some((part) => part.kind !== 'same')) {
    return <p className="text-text-secondary">{t('hist.formattingOnly')}</p>;
  }

  const shown = condenseDiff(parts);
  const isShortened = shown.some((part, index) => part !== parts[index]);
  return (
    <>
      <p dir="auto" className="whitespace-pre-line break-words">
        {shown.map((part, index) => {
          if (part.kind === 'same') return part.text;
          const text = part.text.trimEnd();
          const Mark = part.kind === 'removed' ? Removed : Added;
          return <Fragment key={index}><Mark>{text}</Mark>{part.text.slice(text.length) || ' '}</Fragment>;
        })}
      </p>
      {isShortened && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-accent-navy hover:underline">{t('hist.textBefore')}</summary>
          <p dir="auto" className="mt-1 whitespace-pre-line break-words rounded bg-gray-50 p-3">{before}</p>
        </details>
      )}
    </>
  );
}

function SpecsChange({ before, after }: { before: SpecPair[]; after: SpecPair[] }) {
  const { t } = useT();
  const rows = diffSpecs(before, after);
  if (rows.length === 0) return <p className="text-text-secondary">{t('hist.orderChanged')}</p>;
  return (
    <ul className="space-y-1">
      {rows.map((row, index) => (
        <li key={index} dir="auto" className="break-words">
          {row.key}: {row.before !== null && <Removed>{row.before}</Removed>}{' '}
          {row.after !== null && <Added>{row.after}</Added>}
        </li>
      ))}
    </ul>
  );
}

function PhotosChange({ before, after }: { before: HistoryPhoto[]; after: HistoryPhoto[] }) {
  const { t } = useT();
  const { removed, added, mainChanged, reordered } = diffPhotos(before, after);
  const thumbnails = [
    ...removed.map((url) => ({ url, label: t('hist.photoRemoved'), style: 'border-red-300 text-red-800' })),
    ...added.map((url) => ({ url, label: t('hist.photoAdded'), style: 'border-green-400 text-green-800' })),
  ];
  return (
    <>
      {thumbnails.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {thumbnails.map(({ url, label, style }, index) => (
            <figure key={index} className={`w-24 overflow-hidden rounded border-2 text-center text-xs ${style}`}>
              <img src={getUploadUrl(url)} alt="" loading="lazy" className="h-24 w-full object-cover" />
              <figcaption className="py-0.5">{label}</figcaption>
            </figure>
          ))}
        </div>
      )}
      {mainChanged && <p className="mt-1 text-text-secondary">{t('hist.mainPhotoChanged')}</p>}
      {reordered && <p className="mt-1 text-text-secondary">{t('hist.orderChanged')}</p>}
    </>
  );
}
