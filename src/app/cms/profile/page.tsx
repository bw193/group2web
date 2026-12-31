'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Save } from 'lucide-react';
import { useT } from '../_lib/i18n';
import { useAuth } from '../_components/cms-client-layout';
import { JOB_TITLE_MAX_LENGTH, normalizeJobTitle } from '@/lib/job-title';

type Status = 'idle' | 'saved' | 'saveFailed' | 'invalid';

/** My profile: every employee sets their own job title here. */
export default function ProfilePage() {
  const { t } = useT();
  const { user } = useAuth();
  const [jobTitle, setJobTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>('idle');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/profile')
      .then(async (res) => {
        if (!res.ok) throw new Error(`Profile load failed (${res.status})`);
        const data = (await res.json()) as { jobTitle: string | null };
        if (!cancelled) setJobTitle(data.jobTitle ?? '');
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // After a failed load the box is empty, not the saved title: saving it
    // would wipe the title.
    if (loadError) return;

    const cleaned = normalizeJobTitle(jobTitle);
    if (cleaned === undefined) {
      setStatus('invalid');
      return;
    }

    setSaving(true);
    setStatus('idle');
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobTitle: cleaned }),
      });
      if (!res.ok) throw new Error(`Profile save failed (${res.status})`);
      const data = (await res.json()) as { jobTitle: string | null };
      setJobTitle(data.jobTitle ?? '');
      setStatus('saved');
    } catch {
      setStatus('saveFailed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-heading font-bold mb-6">{t('profile.title')}</h1>

      {loadError && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800"
        >
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <p>{t('profile.loadFailed')}</p>
        </div>
      )}

      <div className="cms-card">
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm mb-6 pb-6 border-b border-gray-100">
          <dt className="text-text-secondary">{t('profile.name')}</dt>
          <dd className="font-medium text-gray-900">{user?.fullName}</dd>
          <dt className="text-text-secondary">{t('profile.signInEmail')}</dt>
          <dd className="text-gray-900 break-all">{user?.email}</dd>
        </dl>

        <form onSubmit={handleSubmit}>
          <label htmlFor="job-title" className="block text-sm font-medium mb-1.5">
            {t('profile.jobTitle')}
          </label>
          <input
            id="job-title"
            type="text"
            value={jobTitle}
            maxLength={JOB_TITLE_MAX_LENGTH}
            disabled={loading || loadError}
            placeholder={t('profile.jobTitlePlaceholder')}
            onChange={(e) => {
              setJobTitle(e.target.value);
              setStatus('idle');
            }}
            className="input-field disabled:opacity-50"
          />
          <div className="mt-1.5 flex items-start justify-between gap-4 text-xs text-text-secondary">
            <p>{t('profile.jobTitleHint')}</p>
            <span className="shrink-0 tabular-nums">
              {jobTitle.length}/{JOB_TITLE_MAX_LENGTH}
            </span>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <button
              type="submit"
              disabled={loading || loadError || saving}
              className="btn-primary text-sm disabled:opacity-50"
            >
              <Save size={16} className="mr-1" />
              {saving ? t('common.saving') : t('profile.save')}
            </button>
            {status === 'saved' && (
              <p role="status" className="flex items-center gap-1.5 text-sm text-green-700">
                <CheckCircle2 size={15} /> {t('profile.saved')}
              </p>
            )}
            {(status === 'saveFailed' || status === 'invalid') && (
              <p role="alert" className="flex items-center gap-1.5 text-sm text-red-700">
                <AlertCircle size={15} />
                {status === 'invalid' ? t('profile.invalid') : t('profile.saveFailed')}
              </p>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
