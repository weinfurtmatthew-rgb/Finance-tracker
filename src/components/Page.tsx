import type { ComponentChildren } from 'preact';
import type { Cents } from '../types';
import { formatMoney } from '../lib/money';
import { monthLabel } from '../lib/dates';
import { Glyph, type GlyphName } from './icons';

/**
 * The parts every page opened from Browse is built from: the page's key figure big and light, set left (cents
 * faded; centered only around a picture, like a ring), a pill that says how it compares, round buttons for what
 * you do there, and the numbers that support it as tiles, the name at the top and the number at the bottom.
 */

export type PillTone = 'good' | 'bad' | 'neutral';

export function PageHero(props: {
  /** What the figure is, above it ("Left to spend"). */
  label?: ComponentChildren;
  /** A money figure: shown whole when it's whole dollars, otherwise with its cents faded. */
  amount?: Cents;
  /** Any other figure (a score, a count). */
  value?: ComponentChildren;
  /** Red, for an amount that's over or negative. */
  negative?: boolean;
  pill?: { text: ComponentChildren; glyph?: GlyphName; tone?: PillTone };
  sub?: ComponentChildren;
  /** A picture in place of the figure (a ring, a gauge). */
  children?: ComponentChildren;
}) {
  return (
    <section class={`page-hero${props.children ? ' art' : ''}`}>
      {props.label && <span class="hero-label">{props.label}</span>}
      {props.children}
      {props.amount != null && <HeroAmount cents={props.amount} negative={props.negative} />}
      {props.value != null && <span class={`page-hero-figure${props.negative ? ' neg-text' : ''}`}>{props.value}</span>}
      {props.pill && (
        <span class={`page-pill ${props.pill.tone ?? 'neutral'}`}>
          {props.pill.glyph && <Glyph name={props.pill.glyph} />}
          {props.pill.text}
        </span>
      )}
      {props.sub && <span class="page-hero-sub">{props.sub}</span>}
    </section>
  );
}

/** $1,650 or $2,174.62, with the cents faded so the dollars read first. */
export function HeroAmount(props: { cents: Cents; negative?: boolean }) {
  const whole = props.cents % 100 === 0;
  const text = formatMoney(props.cents, { whole });
  const dot = text.lastIndexOf('.');
  return (
    <span class={`page-hero-figure num${props.negative ? ' neg-text' : ''}`}>
      {whole || dot < 0 ? (
        text
      ) : (
        <>
          {text.slice(0, dot)}
          <span class="page-hero-cents">{text.slice(dot)}</span>
        </>
      )}
    </span>
  );
}

/** One month at a time, with round arrows on either side (as on Activity); the latest month can't go forward. */
export function MonthNav(props: { month: string; onChange: (month: string) => void; latest: string; step: (month: string, by: number) => string }) {
  const isLatest = props.month >= props.latest;
  return (
    <div class="page-month" role="group" aria-label="Month">
      <button type="button" class="round-button" aria-label="Previous month" onClick={() => props.onChange(props.step(props.month, -1))}>
        <Glyph name="chevronLeft" />
      </button>
      <strong>{monthLabel(props.month)}</strong>
      <button type="button" class="round-button" aria-label="Next month" disabled={isLatest} onClick={() => props.onChange(props.step(props.month, 1))}>
        <Glyph name="chevronRight" />
      </button>
    </div>
  );
}

export interface QuickAction {
  label: string;
  glyph: GlyphName;
  onClick: () => void;
  /** Its VoiceOver name, when the label alone isn't enough ("Add a bill or subscription"). */
  aria?: string;
  /** The one thing you most likely came to do: a solid button. */
  primary?: boolean;
  /** How many are waiting. */
  badge?: number;
}

/** Round buttons for what you do on a page (as on Today and Activity), centered whether there are two or four. */
export function QuickActions(props: { actions: QuickAction[] }) {
  return (
    <div class="quick-actions page-actions">
      {props.actions.map((a) => (
        <button type="button" aria-label={a.aria} onClick={a.onClick}>
          <span class={`qa-icon${a.primary ? ' primary' : ''}`}>
            <Glyph name={a.glyph} />
            {!!a.badge && <span class="qa-badge num">{a.badge > 99 ? '99+' : a.badge}</span>}
          </span>
          {a.label}
        </button>
      ))}
    </div>
  );
}

export interface Stat {
  label: string;
  value: ComponentChildren;
  sub?: ComponentChildren;
  onClick?: () => void;
  /** Its VoiceOver name when it opens something. */
  aria?: string;
}

/** The numbers that support the figure, as tiles: two a row (three when there are three, so none is left alone). */
export function StatStrip(props: { stats: Stat[] }) {
  return (
    <div class={`stat-strip${props.stats.length === 3 ? ' three' : ''}`} style={{ '--cols': props.stats.length === 3 ? 3 : Math.min(2, props.stats.length) }}>
      {props.stats.map((s) => {
        const body = (
          <>
            <span class="stat-label">{s.label}</span>
            <span class="stat-value num">{s.value}</span>
            {s.sub && <span class="stat-sub">{s.sub}</span>}
          </>
        );
        return s.onClick ? (
          <button type="button" class="stat" aria-label={s.aria} onClick={s.onClick}>
            {body}
          </button>
        ) : (
          <div class="stat">{body}</div>
        );
      })}
    </div>
  );
}
