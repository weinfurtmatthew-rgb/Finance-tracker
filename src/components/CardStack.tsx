import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Account } from '../types';
import { cardFinish, cardNetwork } from '../lib/cards';
import { NETWORK_TEXT } from './PaymentCard';

/**
 * Your cards stacked under Activity's total, like a wallet: the front one shows its name, last 4 digits and
 * network, and the edges of up to two more peek above it. Tap the front card to show only its transactions
 * (tap again for everything); tap an edge to bring that card forward and show only its transactions.
 */
export function CardStack(props: { cards: Account[]; selected?: string; onSelect: (id: string | undefined) => void }) {
  const front = props.cards.find((c) => c.id === props.selected) ?? props.cards[0];
  const behind = props.cards.filter((c) => c !== front).slice(0, 2);
  const showing = props.selected === front.id;
  const network = cardNetwork(front);
  const stack = useRef<HTMLDivElement>(null);
  const before = useRef<Map<string, Place> | null>(null);
  const pick = (id: string | undefined) => {
    before.current = places(stack.current);
    props.onSelect(id);
  };
  // A card brought forward glides down to the front, and the one it replaces slips back into its place
  // (the cards change order in the page, so CSS can't follow them: they're animated from where they were).
  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    if (!was || !stack.current || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const css = getComputedStyle(stack.current);
    const timing = { duration: toMs(css.getPropertyValue('--dur-move'), 460), easing: css.getPropertyValue('--ease-ios').trim() || 'ease' };
    for (const [id, now] of places(stack.current)) {
      const from = was.get(id);
      if (!from) {
        now.el.animate([{ opacity: 0 }, { opacity: 1 }], timing);
        continue;
      }
      if (Math.abs(from.x - now.x) < 0.5 && Math.abs(from.y - now.y) < 0.5 && Math.abs(from.scale - now.scale) < 0.001) continue;
      now.el.animate(
        [
          { transform: `translate(${from.x - now.x}px, ${from.y - now.y}px) scale(${from.scale})`, filter: from.filter },
          { transform: `scale(${now.scale})`, filter: now.filter },
        ],
        timing,
      );
    }
  });
  return (
    <div class="card-stack" ref={stack} style={{ '--peeks': behind.length }}>
      {behind.map((c, i) => (
        <button
          type="button"
          key={c.id}
          data-id={c.id}
          class={`stack-card behind b${i + 1}`}
          data-finish={cardFinish(c)}
          aria-label={`Show only ${c.name}`}
          onClick={() => pick(c.id)}
        />
      ))}
      <button
        type="button"
        key={front.id}
        data-id={front.id}
        class="stack-card front"
        data-finish={cardFinish(front)}
        aria-pressed={showing}
        aria-label={showing ? `Showing only ${front.name}. Show every account` : `Show only ${front.name}`}
        onClick={() => pick(showing ? undefined : front.id)}
      >
        <span class="sc-row">
          <span class="sc-name">{front.name}</span>
          {network && <span class={`pc-net net-${network}`}>{NETWORK_TEXT[network]}</span>}
        </span>
        <span class="sc-row sc-sub">
          <span class="sc-num">•••• {front.last4 ?? '••••'}</span>
          <span>{showing ? 'Only this card' : front.type === 'credit' ? 'Credit' : 'Debit'}</span>
        </span>
      </button>
    </div>
  );
}

/** Where a card is drawn: its top center (cards scale from there) and its scale, with its dimming. */
interface Place {
  el: HTMLElement;
  x: number;
  y: number;
  scale: number;
  filter: string;
}

/** Within the stack, so the stack itself moving on the page (it shouldn't) never reads as a card moving. */
function places(stack: HTMLElement | null): Map<string, Place> {
  const found = new Map<string, Place>();
  if (!stack) return found;
  const box = stack.getBoundingClientRect();
  stack.querySelectorAll<HTMLElement>('.stack-card').forEach((el) => {
    const r = el.getBoundingClientRect();
    found.set(el.dataset.id ?? '', {
      el,
      x: r.left + r.width / 2 - box.left,
      y: r.top - box.top,
      scale: el.offsetWidth ? r.width / el.offsetWidth : 1,
      filter: getComputedStyle(el).filter,
    });
  });
  return found;
}

/** A CSS time ("460ms", or ".46s" once minified) in milliseconds. */
function toMs(value: string, fallback: number): number {
  const n = parseFloat(value);
  if (!Number.isFinite(n)) return fallback;
  return /ms\s*$/.test(value) ? n : /s\s*$/.test(value) ? n * 1000 : fallback;
}
