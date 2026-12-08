import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Account, Cents } from '../types';
import { cardFinish, cardNetwork } from '../lib/cards';
import { formatMoney } from '../lib/money';
import { NETWORK_TEXT } from './PaymentCard';
import { reducedMotion } from './motion';

/** Stacked, how much of each card behind shows above the next. */
const PEEK = 22;
/** Fanned out, how much of each card shows above the next: its name and balance. */
const STEP = 58;
const CARD_H = 196;
/** How far the panel under the stack rides up over it. */
const UNDER_PANEL = 34;
/** Fanned out, how much of the panel below stays on screen: its grabber and round buttons, above the tab bar. */
const PANEL_SHOWS = 230;
/** On a short screen the fan gives way: the front card shows no less than this, and each card above it… */
const MIN_FRONT = 110;
/** …no less than this. */
const MIN_STEP = 40;
/** How far a swipe has to go (or how fast) to change the card. */
const SWIPE = 56;
const FLING = 0.45;

/**
 * The stack's height stacked (--h0) and fanned out (--h1), and each fanned card's step. Fanned, it fits the room it
 * has (the screen below the stack, less the panel's share): on a short screen the front card shows less of itself
 * first, then the cards overlap more, so the panel never ends up behind the tab bar where it can't be pushed back.
 */
export function stackHeights(count: number, room = Infinity) {
  const peeks = Math.min(2, Math.max(0, count - 1));
  const h0 = peeks * PEEK + 96;
  const below = UNDER_PANEL + 12;
  const above = Math.max(1, count - 1);
  let front = CARD_H;
  let step = STEP;
  if ((count - 1) * STEP + CARD_H + below > room) {
    front = Math.max(MIN_FRONT, room - below - (count - 1) * STEP);
    if ((count - 1) * STEP + front + below > room) step = Math.max(MIN_STEP, (room - below - front) / above);
  }
  const h1 = Math.max(h0, Math.round((count - 1) * step + front + below));
  return { h0, h1, step };
}

/**
 * Your cards stacked under Activity's total, like a wallet. Stacked, the front one shows its name, last 4 digits
 * and network, and the edges of up to two more peek above it: tap the front card to show only its transactions
 * (again for everything), or an edge to bring that card forward. Pull the panel below down and they fan out
 * (Activity drives --fan from 0, stacked, to 1), each showing its name and balance, the front one in full; tap one
 * to show only its transactions and fold them away. With a card showing, swipe it left or right for the next or
 * previous card (arrow keys too); it stops at the first and last with a bounce.
 */
export function CardStack(props: {
  cards: Account[];
  balances: Map<string, Cents>;
  selected?: string;
  fanned: boolean;
  onSelect: (id: string | undefined) => void;
  /** Fold the fanned-out cards away (one was picked). */
  onFold: () => void;
}) {
  const front = props.cards.find((c) => c.id === props.selected) ?? props.cards[0];
  const others = props.cards.filter((c) => c !== front);
  const peeks = Math.min(2, others.length);
  const showing = props.selected === front.id;
  const at = props.cards.indexOf(front);
  // Fanned out, top to bottom: the cards furthest back first, the one just behind the front last but one, and the
  // front one at the bottom, in full (so each keeps its place in the stack as it fans).
  const order = [...others].reverse().concat(front);
  const stack = useRef<HTMLDivElement>(null);
  // The room the fanned-out cards have: the screen below the stack, less what stays of the panel under them (which
  // rides up over the stack). Measured at the top of the page, where they fan out.
  const [room, setRoom] = useState(Infinity);
  const measure = useRef(() => {});
  measure.current = () => {
    const el = stack.current;
    if (!el || window.scrollY > 0) return;
    const next = Math.round(window.innerHeight - pageTop(el) - PANEL_SHOWS + UNDER_PANEL);
    if (next !== room) setRoom(next);
  };
  useLayoutEffect(() => measure.current());
  useEffect(() => {
    const again = () => measure.current();
    window.addEventListener('resize', again);
    window.addEventListener('scroll', again, { passive: true });
    return () => {
      window.removeEventListener('resize', again);
      window.removeEventListener('scroll', again);
    };
  }, []);
  const { h0, h1, step: fanStep } = stackHeights(props.cards.length, room);
  const before = useRef<Map<string, Place> | null>(null);
  const swipe = useRef<{ x: number; y: number; t: number; id: number; moving: boolean; dx: number } | null>(null);
  const swiped = useRef(false);

  const pick = (id: string | undefined) => {
    before.current = places(stack.current);
    props.onSelect(id);
  };
  const tap = (c: Account) => {
    if (swiped.current) {
      swiped.current = false;
      return;
    }
    if (props.fanned) {
      pick(c.id);
      props.onFold();
    } else if (c === front) pick(showing ? undefined : c.id);
    else pick(c.id);
  };
  const step = (by: -1 | 1) => {
    const next = props.cards[at + by];
    if (next) pick(next.id);
    return !!next;
  };

  // A card brought forward glides down to the front, and the one it replaces slips back into its place
  // (the cards change order in the page, so CSS can't follow them: they're animated from where they were).
  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    for (const el of stack.current?.querySelectorAll<HTMLElement>('.stack-card') ?? []) el.style.removeProperty('translate');
    if (!was || !stack.current || reducedMotion()) return;
    const css = getComputedStyle(stack.current);
    const timing = { duration: toMs(css.getPropertyValue('--dur-move'), 460), easing: css.getPropertyValue('--ease-ios').trim() || 'ease' };
    for (const [id, now] of places(stack.current)) {
      const from = was.get(id);
      if (!from) {
        now.el.animate([{ opacity: 0 }, { opacity: 1 }], timing);
        continue;
      }
      if (Math.abs(from.x - now.x) < 0.5 && Math.abs(from.y - now.y) < 0.5 && Math.abs(from.scale - now.scale) < 0.001) continue;
      // On translate and scale, not transform, so it adds to the fold (--fan moves each card's top and transform at
      // the same time when a card picked from the fanned-out cards glides to the front as they fold away).
      now.el.animate(
        [
          { translate: `${from.x - now.x}px ${from.y - now.y}px`, scale: `${from.scale / now.scale}`, filter: from.filter },
          { translate: '0px 0px', scale: '1', filter: now.filter },
        ],
        timing,
      );
    }
  });

  // Swiping the front card (only while it's the one showing): it follows your finger sideways, and let go far or
  // fast enough it brings the next card forward (left) or the previous one back (right).
  const onDown = (e: PointerEvent) => {
    if (!showing || props.fanned || e.button !== 0) return;
    swipe.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId, moving: false, dx: 0 };
  };
  const onMove = (e: PointerEvent) => {
    const s = swipe.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!s.moving) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) {
        if (Math.abs(dy) > 10) swipe.current = null;
        return;
      }
      s.moving = true;
      try {
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
      } catch {
        // A pointer the browser no longer tracks: it follows events on the card.
      }
    }
    // Past the first or last card it gives a little and springs back.
    const end = !props.cards[at + (dx < 0 ? 1 : -1)];
    s.dx = end ? dx * 0.25 : dx;
    (e.currentTarget as HTMLElement).style.translate = `${s.dx}px 0`;
  };
  const onUp = (e: PointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s?.moving) return;
    swiped.current = true;
    const el = e.currentTarget as HTMLElement;
    const speed = s.dx / Math.max(1, e.timeStamp - s.t);
    const by = s.dx < -SWIPE || speed < -FLING ? 1 : s.dx > SWIPE || speed > FLING ? -1 : 0;
    if (!by || !step(by as -1 | 1)) {
      el.animate([{ translate: `${s.dx}px 0` }, { translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(0.3, 1.35, 0.5, 1)' });
      el.style.removeProperty('translate');
    }
    // A tap that follows a swipe isn't a tap.
    setTimeout(() => (swiped.current = false), 0);
  };
  const onKey = (e: KeyboardEvent) => {
    if (!showing || props.fanned || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    if (step(e.key === 'ArrowRight' ? 1 : -1)) e.preventDefault();
  };

  return (
    <div class={`card-stack${props.fanned ? ' fanned' : ''}`} ref={stack} style={{ '--h0': `${h0}px`, '--h1': `${h1}px` }}>
      {order.map((c, k) => {
        const isFront = c === front;
        // How far back it sits when stacked: 1 just behind the front, 2 behind that; further back it's hidden.
        const depth = isFront ? 0 : others.indexOf(c) + 1;
        const network = cardNetwork(c);
        const balance = props.balances.get(c.id) ?? 0;
        return (
          <button
            type="button"
            key={c.id}
            data-id={c.id}
            class={`stack-card ${isFront ? 'front' : 'behind'}${depth > 2 ? ' tucked' : ''}`}
            data-finish={cardFinish(c)}
            style={{
              '--y0': `${isFront ? peeks * PEEK : Math.max(0, peeks - depth) * PEEK}px`,
              '--y1': `${Math.round(k * fanStep)}px`,
              '--s0': [1, 0.94, 0.88][Math.min(depth, 2)],
              '--b0': [1, 0.82, 0.68][Math.min(depth, 2)],
              '--o0': depth > 2 ? 0 : 1,
              zIndex: k + 1,
            }}
            // Further back than two it's out of sight when stacked: out of reach too, until the cards fan out.
            tabIndex={depth > 2 && !props.fanned ? -1 : undefined}
            aria-hidden={depth > 2 && !props.fanned ? true : undefined}
            aria-pressed={isFront ? showing : undefined}
            aria-label={
              isFront && showing && !props.fanned
                ? `Showing only ${c.name}. Show every account${props.cards.length > 1 ? '. Swipe for the next card' : ''}`
                : `Show only ${c.name}`
            }
            onClick={() => tap(c)}
            onPointerDown={isFront ? onDown : undefined}
            onPointerMove={isFront ? onMove : undefined}
            onPointerUp={isFront ? onUp : undefined}
            onPointerCancel={isFront ? onUp : undefined}
            onKeyDown={isFront ? onKey : undefined}
          >
            <span class="sc-row">
              <span class="sc-name">{c.name}</span>
              <span class="sc-end">
                {isFront && network && <span class={`pc-net net-${network} sc-net`}>{NETWORK_TEXT[network]}</span>}
                <span class="sc-bal num">
                  {formatMoney(Math.abs(balance))}
                  {c.type === 'credit' && balance < 0 ? ' owed' : ''}
                </span>
              </span>
            </span>
            {isFront && (
              <span class="sc-row sc-sub">
                <span class="sc-num">•••• {c.last4 ?? '••••'}</span>
                <span>{showing ? 'Only this card' : c.type === 'credit' ? 'Credit' : 'Debit'}</span>
              </span>
            )}
          </button>
        );
      })}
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

/** Its top on the page, leaving out transforms (a screen's parts rise in as it opens). */
function pageTop(el: HTMLElement): number {
  let y = 0;
  for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
  return y;
}

/** A CSS time ("460ms", or ".46s" once minified) in milliseconds. */
function toMs(value: string, fallback: number): number {
  const n = parseFloat(value);
  if (!Number.isFinite(n)) return fallback;
  return /ms\s*$/.test(value) ? n : /s\s*$/.test(value) ? n * 1000 : fallback;
}
