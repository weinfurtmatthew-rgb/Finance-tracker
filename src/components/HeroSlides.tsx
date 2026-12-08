import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { reducedMotion } from './motion';

/** How long each figure shows before the next slides in, and how long a touch, a swipe or a tap holds it. */
const EVERY_MS = 5000;
const HOLD_MS = 12000;

export interface HeroSlide {
  key: string;
  /** What it is, for VoiceOver and its dot ("Net worth"). */
  name: string;
  children: ComponentChildren;
}

/**
 * A few figures in one place, one at a time (Today's colored top): they slide on by themselves every few
 * seconds, and you can swipe between them or tap a dot. They hold still while you're touching them, for a while
 * after you swipe or tap, while one has keyboard focus, while the app is in the background, and always with
 * Reduce Motion.
 */
export function HeroSlides(props: { label: string; slides: HeroSlide[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const heldUntil = useRef(0);
  const n = props.slides.length;

  const hold = () => {
    heldUntil.current = Date.now() + HOLD_MS;
  };
  const go = (i: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  // Which one shows, from where the track is scrolled (a swipe snaps it to one).
  const onScroll = () => {
    const el = track.current;
    if (el) setAt(Math.min(n - 1, Math.round(el.scrollLeft / Math.max(1, el.clientWidth))));
  };

  useEffect(() => {
    if (n < 2 || reducedMotion()) return;
    const tick = setInterval(() => {
      const el = track.current;
      if (!el || document.hidden || Date.now() < heldUntil.current || el.contains(document.activeElement)) return;
      go((Math.round(el.scrollLeft / Math.max(1, el.clientWidth)) + 1) % n);
    }, EVERY_MS);
    return () => clearInterval(tick);
  }, [n]);

  return (
    <div class="hero-slides" role="region" aria-roledescription="carousel" aria-label={props.label}>
      <div class="hs-track scroll-x" ref={track} onScroll={onScroll} onPointerDown={hold} onPointerEnter={hold} onWheel={hold}>
        {props.slides.map((s, i) => (
          <div class="hs-slide" key={s.key} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${n}: ${s.name}`}>
            {s.children}
          </div>
        ))}
      </div>
      {n > 1 && (
        <div class="hs-dots">
          {props.slides.map((s, i) => (
            <button
              type="button"
              key={s.key}
              class={i === at ? 'on' : ''}
              aria-label={`Show ${s.name}`}
              aria-current={i === at ? 'true' : undefined}
              onClick={() => {
                hold();
                go(i);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
