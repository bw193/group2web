'use client';

import { useEffect, useRef } from 'react';
import { useLocale } from 'next-intl';

interface Props {
  /** Pure numeric portion (e.g. 35 for "35K", 200 for "200+") */
  to: number;
  /** Optional prefix/suffix (e.g. "K", "+", "K SQM") */
  suffix?: string;
  prefix?: string;
  /** Animation duration in ms */
  durationMs?: number;
  className?: string;
}

/**
 * Shows the real number, and counts up to it when it scrolls into view.
 *
 * The moving figure is painted by an empty element beside the real number (COUNT-UP
 * in globals.css), so it never becomes text of the page. The real number always is:
 * for crawlers that run no scripts, for Google, which stores a page while it is still
 * moving (it kept "6+ years" for 21+), and for screen readers.
 */
export default function CountUp({
  to,
  suffix = '',
  prefix = '',
  durationMs = 1800,
  className = '',
}: Props) {
  const locale = useLocale();
  const ref = useRef<HTMLSpanElement | null>(null);
  const movingRef = useRef<HTMLSpanElement | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    const moving = movingRef.current;
    if (!el || !moving) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const paint = (n: number) => {
      moving.dataset.counting = `${prefix}${n.toLocaleString(locale)}${suffix}`;
    };

    // Paint 0 shortly before the number comes into view, so nobody sees the real
    // one jump back when the count starts.
    const near = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !startedRef.current) paint(0);
      },
      { rootMargin: '200px' }
    );
    near.observe(el);

    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting && !startedRef.current) {
            startedRef.current = true;
            const start = performance.now();
            const tick = (now: number) => {
              // A frame can be older than start; without the 0 it would paint a minus number
              const t = Math.min(1, Math.max(0, (now - start) / durationMs));
              // ease-out-expo
              const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
              paint(Math.round(eased * to));
              if (t < 1) requestAnimationFrame(tick);
              else delete moving.dataset.counting;
            };
            requestAnimationFrame(tick);
            obs.unobserve(e.target);
          }
        });
      },
      { threshold: 0.4 }
    );
    obs.observe(el);
    return () => {
      near.disconnect();
      obs.disconnect();
    };
  }, [to, prefix, suffix, locale, durationMs]);

  return (
    <span ref={ref} className={`count-up ${className}`}>
      <span ref={movingRef} aria-hidden="true" />
      <span>{`${prefix}${to.toLocaleString(locale)}${suffix}`}</span>
    </span>
  );
}
