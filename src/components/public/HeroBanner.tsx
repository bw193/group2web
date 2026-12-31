'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react';
import { getUploadUrl } from '@/lib/utils';
import MagneticLink from './MagneticLink';

const controlClass = 'banner-control grid size-11 place-items-center rounded-full hover:bg-warm-gray focus-visible:outline-bronze motion-safe:transition-colors';
const bannerSizes = '(min-width: 1680px) 1680px, 100vw';
const frameRatio = 12 / 5;
const reducedMotion = '(prefers-reduced-motion: reduce)';

interface BannerSlide {
  id: number;
  imageUrl: string;
  title?: string | null;
  subtitle?: string | null;
  ctaText?: string | null;
  ctaLink?: string | null;
}

interface HeroBannerProps {
  slides: BannerSlide[];
  fallbackTitle?: string;
  fallbackSubtitle?: string;
  fallbackCta?: string;
  fallbackHref?: string;
}

export default function HeroBanner({ slides, fallbackTitle, fallbackSubtitle, fallbackCta, fallbackHref = '/en/contact' }: HeroBannerProps) {
  const t = useTranslations('home');
  const [current, setCurrent] = useState(0);
  const [timerKey, setTimerKey] = useState(0);
  const [paused, setPaused] = useState(true);
  const [pageHidden, setPageHidden] = useState(false);
  const [ratios, setRatios] = useState<Record<number, number>>({});
  const frame = useRef<HTMLDivElement>(null);
  const hasSlides = slides.length > 0;

  useEffect(() => {
    const motion = window.matchMedia(reducedMotion);
    const respectMotion = () => {
      setPaused(motion.matches);
      if (motion.matches) frame.current?.getAnimations({ subtree: true }).forEach(a => a.cancel());
    };
    const syncVisibility = () => setPageHidden(document.hidden);
    respectMotion();
    syncVisibility();
    motion.addEventListener('change', respectMotion);
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      motion.removeEventListener('change', respectMotion);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  function goTo(index: number, manual = true) {
    // Restart the clock even on a reselected slide. Navigation never changes
    // the visitor's play/pause choice or overrides reduced motion.
    if (manual) setTimerKey(key => key + 1);
    const next = (index + slides.length) % slides.length;
    if (next === current) return;

    // A reverse CSS transition can finish early, exposing the background
    // when another slide is still fading. Restart every visible layer on
    // one clock, preserving the exact blend at the moment of the click.
    if (frame.current && !window.matchMedia(reducedMotion).matches) {
      const layers = Array.from(frame.current.children);
      const weights = layers.map(layer => Number(getComputedStyle(layer).opacity));
      const interrupted = weights.some(weight => weight > 0 && weight < 1);
      const timing = {
        duration: interrupted ? 720 : manual ? 900 : 1250,
        easing: 'cubic-bezier(.38,0,.32,1)',
      };
      layers.forEach((layer, i) => {
        layer.getAnimations().forEach(a => a.cancel());
        const end = i === next ? 1 : 0;
        if (weights[i] !== end) {
          layer.animate([{ opacity: weights[i] }, { opacity: end }], timing);
        }
      });
    }
    setCurrent(next);
  }

  // Fallback when no slides — render an elegant animated canvas with text
  if (!hasSlides) {
    return (
      <section className="relative h-[60vh] min-h-[420px] max-h-[700px] md:h-[80vh] md:min-h-[600px] bg-ink overflow-hidden text-cream flex items-center justify-center">
        {/* Abstract animated gradient mesh fallback */}
        <span
          className="absolute inset-0 pointer-events-none opacity-40 mix-blend-screen"
          style={{
            background: 'radial-gradient(ellipse 70% 60% at 50% 40%, rgba(168,142,111,0.8), transparent 70%)',
          }}
        />
        <span className="blob blob-a" style={{ width: 700, height: 700, top: '-25%', left: '20%', opacity: 0.35 }} />
        <span className="blob blob-c" style={{ width: 500, height: 500, bottom: '-15%', right: '5%', opacity: 0.25 }} />
        <span className="atmosphere-grain" />

        <div className="container-wide relative z-10 text-center flex flex-col items-center">
          <p className="text-[12px] font-body text-bronze-light tracking-[0.4em] uppercase mb-8 animate-fade-up" style={{ animationDelay: '100ms' }}>
            {fallbackSubtitle || 'Premium B2B Manufacturer'}
          </p>
          <p className="text-5xl md:text-7xl lg:text-[90px] font-display font-light leading-[0.95] text-cream max-w-5xl mx-auto animate-fade-up" style={{ animationDelay: '300ms' }}>
            {fallbackTitle || 'Excellence in Precision Mirrors'}
          </p>
          <div className="mt-14 animate-fade-up" style={{ animationDelay: '500ms' }}>
            <MagneticLink
              href={fallbackHref}
              className="group inline-flex items-center gap-4 px-10 py-5 bg-cream text-ink hover:bg-bronze-light rounded-full text-[12px] font-body font-medium tracking-[0.2em] uppercase transition-colors duration-700"
              strength={0.45}
            >
              {fallbackCta || 'Send Inquiry'}
              <ArrowRight size={16} className="transition-transform duration-500 group-hover:translate-x-1" />
            </MagneticLink>
          </div>
        </div>
      </section>
    );
  }

  // The fixed header has a 1px border in addition to the space reserved by <main>.
  return (
    <section className="pt-px">
      {/* Reserve the same frame before and after image decoding. A transparent,
          isolated stack lets the two slide opacities add up without a white flash. */}
      <div
        ref={frame}
        className="relative isolate mx-auto max-w-[1680px] overflow-hidden"
        style={{ aspectRatio: frameRatio }}
      >
        {/* Background Images — stacked cross-fade layers.
            Only slide 0 gets `priority` so it remains the LCP candidate;
            other slides fetch normally but stay mounted so transitions are instant. */}
        {slides.map((s, i) => {
          const src = getUploadUrl(s.imageUrl);
          const needsBackdrop = Math.abs(ratios[s.id] - frameRatio) > 0.005;
          return (
            <div
              key={s.id}
              aria-hidden={i !== current}
              className={`banner-slide absolute inset-0 ${
                i === current ? 'opacity-100' : 'opacity-0'
              }`}
            >
              {needsBackdrop && (
                <Image
                  src={src}
                  alt=""
                  fill
                  sizes={bannerSizes}
                  quality={85}
                  className="object-cover scale-110 blur-2xl"
                />
              )}
              <Image
                src={src}
                alt={s.title ?? ''}
                fill
                priority={i === 0}
                sizes={bannerSizes}
                quality={85}
                className="object-contain"
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (!img.naturalWidth || !img.naturalHeight) return;
                  const ratio = img.naturalWidth / img.naturalHeight;
                  setRatios(r => r[s.id] === ratio ? r : { ...r, [s.id]: ratio });
                }}
              />
            </div>
          );
        })}
      </div>

      {/* The artwork includes captions all the way to the lower edge. */}
      {slides.length > 1 && (
        <div className="flex items-center justify-center gap-1 bg-cream pt-1 text-ink md:pt-2">
          <button type="button" className={controlClass} aria-label={t('previousSlide')} onClick={() => goTo(current - 1)}>
            <ArrowLeft size={18} strokeWidth={1.5} className="rtl:rotate-180" />
          </button>
          <div className="flex items-center gap-3 font-body text-xs tabular-nums">
            <span aria-hidden className="overflow-hidden">
              <span key={current} className="banner-number block">{String(current + 1).padStart(2, '0')}</span>
            </span>
            <div className="flex w-28 md:w-36">
              {slides.map((slide, i) => (
                <button
                  type="button"
                  key={slide.id}
                  onClick={() => goTo(i)}
                  className="group flex h-11 flex-1 items-center px-0.5 focus-visible:outline-bronze"
                  aria-label={t('goToSlide', { number: i + 1 })}
                  aria-current={i === current ? 'true' : undefined}
                >
                  <span className={`h-[3px] w-full motion-safe:transition-colors ${i === current ? 'bg-bronze-light' : 'bg-warm-border group-hover:bg-bronze-light'}`}>
                    {/* The progress animation is the clock, so pause/resume keeps the remaining time. */}
                    {i === current && (
                      <span
                        key={timerKey}
                        className="banner-progress block h-full origin-left bg-[#886640] rtl:origin-right"
                        style={{ animationPlayState: paused || pageHidden ? 'paused' : 'running' }}
                        onAnimationEnd={() => goTo(current + 1, false)}
                      />
                    )}
                  </span>
                </button>
              ))}
            </div>
            <span aria-hidden className="text-ink-mid">{String(slides.length).padStart(2, '0')}</span>
          </div>
          <button type="button" className={controlClass} aria-label={t('nextSlide')} onClick={() => goTo(current + 1)}>
            <ArrowRight size={18} strokeWidth={1.5} className="rtl:rotate-180" />
          </button>
          <button
            type="button"
            className={controlClass}
            aria-label={paused ? t('playSlideshow') : t('pauseSlideshow')}
            onClick={() => setPaused(value => !value)}
          >
            {paused ? <Play size={14} /> : <Pause size={14} />}
          </button>
        </div>
      )}
    </section>
  );
}
