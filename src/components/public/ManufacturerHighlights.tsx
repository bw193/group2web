'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';

const highlights = [
  ['manufacturerWarranty', 'warrantyDetail'],
  ['manufacturerPatents', 'patentsDetail'],
  ['manufacturerLeadTime', 'leadTimeDetail'],
] as const;

export default function ManufacturerHighlights() {
  const t = useTranslations('home');
  const id = useId();
  const [open, setOpen] = useState<string | null>(null);

  return (
    <ul className="home-benefits">
      {highlights.map(([label, detail]) => {
        const expanded = open === label;
        const panelId = `${id}-${label}`;
        return (
          <li key={label}>
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={panelId}
              onClick={() => setOpen(expanded ? null : label)}
              onKeyDown={event => {
                if (event.key === 'Escape') setOpen(null);
              }}
            >
              <span className="font-display">{t(label)}</span>
              <span className="benefit-toggle" aria-hidden="true" />
            </button>
            <div id={panelId} aria-hidden={!expanded} className="benefit-detail">
              <div className="min-h-0 overflow-hidden">
                <p className="pb-5 pe-8 text-pretty text-[15px] leading-relaxed text-espresso-light">
                  {t(detail)}
                </p>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
