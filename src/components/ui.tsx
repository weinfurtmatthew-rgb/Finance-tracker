import { createContext, render, type ComponentChildren, type JSX } from 'preact';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Category, Cents, RecurringKind } from '../types';
import { formatMoney } from '../lib/money';
import { groupDigits } from '../lib/numpad';
import type { Phrase } from '../lib/today';
import { useNav } from '../nav';
import { IntroContext } from './motion';
import { Glyph, isGlyph } from './icons';
import { categoryLook, kindLook, type Look } from './look';

/**
 * Where a sheet sits: on its own over the screen (depth 0), or pushed inside the sheet below it (a drill-down,
 * depth 1), and how to close the whole stack at once (a swipe down).
 */
export const SheetLayerContext = createContext<{ depth: number; dismissAll: () => void }>({ depth: 0, dismissAll: () => {} });

const prefersReducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** How far a sheet has to be pulled down, or how fast, before letting go closes it. */
const DISMISS_DISTANCE = 110;
const DISMISS_SPEED = 0.6;

export function Sheet(props: {
  title: string;
  onClose: () => void;
  onSave?: () => void;
  saveLabel?: string;
  saveDisabled?: boolean;
  closeLabel?: string;
  /** For sheets of plain text: the body takes keyboard focus so it can be scrolled without a touch screen. */
  readable?: boolean;
  /**
   * plain: Settings' pages, lists with no boxes or lines and a line icon on each row, like Settings' first page.
   * brief: the Daily Brief, the top of the sheet in your accent (its first child, .brief-hero, sits on it) and
   * the rest on a panel that scrolls up over it, like Activity's colored top.
   */
  look?: 'plain' | 'brief';
  children: ComponentChildren;
}) {
  const layer = useContext(SheetLayerContext);
  const pushed = layer.depth > 0;
  const [shown, setShown] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number; dy: number; id: number } | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      cancelAnimationFrame(id);
      document.body.style.overflow = prev;
    };
  }, []);

  // Pulled down by the grabber or the header, it follows your finger; let go far or fast enough and it closes.
  // A sheet with Save only gives a little (closing it would lose what you typed), and springs back.
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || (e.target as Element).closest('button, a, input, select, textarea')) return;
    drag.current = { y: e.clientY, t: e.timeStamp, dy: 0, id: e.pointerId };
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      // A pointer the browser no longer tracks: the drag just follows events on the header.
    }
    if (sheet.current) sheet.current.style.transition = 'none';
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !sheet.current) return;
    const raw = Math.max(0, e.clientY - d.y);
    d.dy = props.onSave ? Math.min(60, raw * 0.35) : raw;
    // Important, so it follows your finger with Reduce Motion too (which otherwise pins sheets in place).
    sheet.current.style.setProperty('transform', `translateY(${d.dy}px)`, 'important');
  };
  const onUp = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !sheet.current) return;
    const speed = d.dy / Math.max(1, e.timeStamp - d.t);
    const dismiss = !props.onSave && (d.dy > DISMISS_DISTANCE || (d.dy > 24 && speed > DISMISS_SPEED));
    sheet.current.style.transition = '';
    // Let go: it springs back, or slides the rest of the way down; with Reduce Motion it fades where you left it.
    if (!dismiss || !prefersReducedMotion()) sheet.current.style.removeProperty('transform');
    if (dismiss) {
      if (pushed) layer.dismissAll();
      else props.onClose();
    }
  };

  const closeLabel = props.closeLabel ?? (props.onSave ? 'Cancel' : 'Done');
  const saveLabel = props.saveLabel ?? 'Save';
  const close = (
    <button type="button" class={`sheet-button${pushed && !props.onSave ? ' back' : ''}`} aria-label={closeLabel} onClick={props.onClose}>
      <Glyph name={pushed && !props.onSave ? 'chevronLeft' : 'close'} />
    </button>
  );
  return (
    <div class={`sheet-backdrop ${shown ? 'shown' : ''}`}>
      <div class={`sheet${props.look ? ` ${props.look}` : ''}`} role="dialog" aria-modal="true" aria-label={props.title} ref={sheet}>
        <div class="sheet-top" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <span class="sheet-grabber" aria-hidden="true" />
          <header class="sheet-header">
            {props.onSave || pushed ? close : <span class="spacer" />}
            <h2>{props.title}</h2>
            {props.onSave ? (
              saveLabel === 'Save' ? (
                <button type="button" class="sheet-button confirm" aria-label="Save" disabled={props.saveDisabled} onClick={props.onSave}>
                  <Glyph name="check" />
                </button>
              ) : (
                <button type="button" class="sheet-pill" disabled={props.saveDisabled} onClick={props.onSave}>
                  {saveLabel}
                </button>
              )
            ) : pushed ? (
              <span class="spacer" />
            ) : (
              close
            )}
          </header>
        </div>
        <div class="sheet-body" tabIndex={props.readable ? 0 : undefined}>
          {/* Everything in a sheet builds in as it opens. */}
          <IntroContext.Provider value={true}>{props.children}</IntroContext.Provider>
        </div>
      </div>
    </div>
  );
}

/** A sentence of the day's story (lib/today.ts, lib/morning.ts), the numbers that matter in their tone. */
export function Sentence(props: { phrases: Phrase[] }) {
  return <>{props.phrases.map((p) => (p.tone ? <span class={p.tone === 'good' ? 'pos-text' : 'neg-text'}>{p.text}</span> : p.text))} </>;
}

export function Section(props: { title?: ComponentChildren; footer?: ComponentChildren; children: ComponentChildren }) {
  return (
    <section class="section">
      {props.title && <h3 class="section-title">{props.title}</h3>}
      <div class="group">{props.children}</div>
      {props.footer && <p class="section-footer">{props.footer}</p>}
    </section>
  );
}

export function Row(props: {
  icon?: ComponentChildren;
  title: ComponentChildren;
  subtitle?: ComponentChildren;
  detail?: ComponentChildren;
  onClick?: () => void;
  chevron?: boolean;
  danger?: boolean;
  /** The subtitle wraps onto more lines rather than being cut off. */
  wrap?: boolean;
}) {
  const content = (
    <>
      {props.icon && <span class="row-icon">{props.icon}</span>}
      <span class="row-main">
        <span class={`row-title ${props.danger ? 'danger' : ''}`}>{props.title}</span>
        {props.subtitle && <span class={`row-subtitle${props.wrap ? ' wrap' : ''}`}>{props.subtitle}</span>}
      </span>
      {props.detail != null && <span class="row-detail">{props.detail}</span>}
      {(props.chevron ?? !!props.onClick) && <span class="chevron" aria-hidden="true">›</span>}
    </>
  );
  return props.onClick ? (
    <button type="button" class="row" onClick={props.onClick}>
      {content}
    </button>
  ) : (
    <div class="row">{content}</div>
  );
}

/** A labeled control in a form row; `icon` (a Glyph or a category's chip) leads the row, as in Settings. */
export function Field(props: { label: string; children: ComponentChildren; hint?: ComponentChildren; icon?: ComponentChildren }) {
  return (
    <label class={`field${props.icon ? ' has-icon' : ''}`}>
      {props.icon && (
        <span class="field-icon" aria-hidden="true">
          {props.icon}
        </span>
      )}
      <span class="field-label">{props.label}</span>
      <span class="field-control">{props.children}</span>
      {props.hint && <span class="field-hint">{props.hint}</span>}
    </label>
  );
}

export function Money(props: { cents: Cents; colored?: boolean; whole?: boolean; class?: string }) {
  const cls = props.colored ? (props.cents > 0 ? 'pos' : props.cents < 0 ? '' : 'muted') : '';
  return (
    <span class={`money ${cls} ${props.class ?? ''}`}>{formatMoney(props.cents, { whole: props.whole, sign: props.colored })}</span>
  );
}

type IconSize = 'xs' | 'sm' | 'md' | 'lg';

function LookIcon(props: { look: Look; size?: IconSize }) {
  const { look } = props;
  return (
    <span
      class={`cat-icon ${'glyph' in look ? 'icon-chip' : 'emoji-chip'} ${props.size ?? 'md'}`}
      style={'glyph' in look ? { '--chip': look.hue } : { background: look.background }}
      aria-hidden="true"
    >
      {'glyph' in look ? <Glyph name={look.glyph} /> : look.emoji}
    </span>
  );
}

/** A category's icon: a line icon on a colored chip for built-in categories, or its emoji. */
export function CategoryIcon(props: { category?: Category; size?: IconSize }) {
  return <LookIcon look={categoryLook(props.category)} size={props.size} />;
}

/** A category's small icon and its name on one line, for lists, bars and buttons. */
export function CategoryLabel(props: { category?: Category; fallback?: string }) {
  return (
    <span class="cat-label">
      <CategoryIcon category={props.category} size="xs" />
      <span class="cat-label-name">{props.category?.name ?? props.fallback ?? 'Unknown'}</span>
    </span>
  );
}

/**
 * A category's name where only text fits (a native picker's options, a subtitle): built-in categories
 * are drawn with a line icon elsewhere, so here it's the name alone; ones you made keep their emoji.
 */
export function categoryText(c: Category): string {
  return 'glyph' in categoryLook(c) || !c.emoji ? c.name : `${c.emoji} ${c.name}`;
}

/**
 * Parts joined by middle dots that wrap only between parts: a part isn't split across lines (unless it is
 * longer than a line), and a dot stays at the end of the line it follows instead of starting the next one.
 * For text that wraps; not for a line that is cut off with an ellipsis.
 */
export function Dotted(props: { parts: (ComponentChildren | false | null | undefined)[] }) {
  const parts = props.parts.filter((p) => p != null && p !== false && p !== '');
  return (
    <>
      {parts.map((p, i) => (
        <>
          <span class="nb">
            {p}
            {i < parts.length - 1 && '\u00A0·'}
          </span>
          {i < parts.length - 1 && ' '}
        </>
      ))}
    </>
  );
}

/**
 * The large amount at the top of a form: the sign and dollar mark, then a field as wide as what's typed, so
 * the whole amount sits centered.
 */
export function BigAmount(props: { negative: boolean; value: string; onInput: (value: string) => void; autoFocus?: boolean }) {
  // A new one starts in the amount, with the keypad up (the attribute alone is skipped while the tapped button
  // still has the focus).
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!props.autoFocus || !input.current) return;
    input.current.dataset.keypadAuto = '1';
    input.current.focus({ preventScroll: true });
  }, []);
  const grouped = useGrouped(props.value);
  const shown = grouped.value;
  return (
    <label class="big-amount">
      <span aria-hidden="true">{props.negative ? '−$' : '+$'}</span>
      <span class="amount-fit" data-value={shown || '0.00'}>
        <input
          ref={input}
          inputMode="decimal"
          placeholder="0.00"
          aria-label="Amount"
          {...grouped}
          onInput={(e) => props.onInput((e.target as HTMLInputElement).value)}
        />
      </span>
    </label>
  );
}

/**
 * An amount field's value, grouped like every other amount ($1,650.00) except while you type in it, so the keys
 * edit plain digits: spread onto the input (value, onFocus, onBlur).
 */
export function useGrouped(value: string) {
  const [editing, setEditing] = useState(false);
  return {
    value: editing ? value : groupDigits(value),
    onFocus: (e: FocusEvent) => {
      // Once the browser has placed the cursor or selected everything (a tap; a keyboard's Tab), swap in the plain
      // digits keeping the cursor or selection on the same digits, then render as editing (the value already
      // matches, so the render leaves it be). Swapped any sooner, or by the render, the selection was lost and
      // typing over 4,804 gave 48045000.
      const el = e.currentTarget as HTMLInputElement;
      queueMicrotask(() => {
        if (document.activeElement === el && el.value.includes(',')) {
          const at = (p: number | null) => el.value.slice(0, p ?? el.value.length).replace(/,/g, '').length;
          const start = at(el.selectionStart);
          const end = at(el.selectionEnd);
          el.value = el.value.replace(/,/g, '');
          el.setSelectionRange(start, end);
        }
        setEditing(true);
      });
    },
    onBlur: () => setEditing(false),
  };
}

/** The icon for a kind of recurring item (subscription, bill…) that has no category. */
export function KindIcon(props: { kind: RecurringKind; size?: IconSize }) {
  return <LookIcon look={kindLook(props.kind)} size={props.size} />;
}

/** An empty state. `icon` is a line icon's name, or an emoji. */
export function Empty(props: { icon: string; title: string; children?: ComponentChildren }) {
  return (
    <div class="empty">
      <div class={`empty-icon ${isGlyph(props.icon) ? 'has-glyph' : ''}`} aria-hidden="true">
        {isGlyph(props.icon) ? <Glyph name={props.icon} /> : props.icon}
      </div>
      <h3>{props.title}</h3>
      {props.children}
    </div>
  );
}

export function Segmented<T extends string>(props: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div class="segmented" role="tablist">
      {props.options.map((o) => (
        <button
          type="button"
          role="tab"
          aria-selected={o.value === props.value}
          class={o.value === props.value ? 'active' : ''}
          onClick={() => props.onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle(props: { checked: boolean; onChange: (v: boolean) => void; label: string; icon?: ComponentChildren }) {
  return (
    <label class={`toggle-row${props.icon ? ' has-icon' : ''}`}>
      {props.icon && (
        <span class="field-icon" aria-hidden="true">
          {props.icon}
        </span>
      )}
      <span class="toggle-label">{props.label}</span>
      <input
        type="checkbox"
        role="switch"
        class="switch"
        checked={props.checked}
        onChange={(e) => props.onChange((e.target as HTMLInputElement).checked)}
      />
    </label>
  );
}

const NEW_CATEGORY = '__new_category__';

/**
 * Category picker grouped by kind. Hidden categories are left out (unless already chosen), and
 * "New Category…" creates one on the spot and selects it.
 */
export function CategorySelect(props: {
  categories: Category[];
  value: string;
  onChange: (id: string) => void;
  /** Offer "New Category…" (on by default). */
  allowNew?: boolean;
} & Omit<JSX.HTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'>) {
  const { categories, value, onChange, allowNew = true, ...rest } = props;
  const nav = useNav();
  const groups: [string, Category['group']][] = [
    ['Spending', 'expense'],
    ['Income', 'income'],
    ['Transfers', 'transfer'],
  ];
  const create = () =>
    void import('../screens/Categories').then(({ CategoryEditor }) =>
      nav.present((close) => <CategoryEditor onClose={close} onCreated={(id) => onChange(id)} />),
    );
  return (
    <select
      {...rest}
      value={value}
      onChange={(e) => {
        const el = e.target as HTMLSelectElement;
        if (el.value === NEW_CATEGORY) {
          el.value = value;
          create();
        } else onChange(el.value);
      }}
    >
      {groups.map(([label, group]) => (
        <optgroup label={label}>
          {categories
            .filter((c) => c.group === group && (!c.hidden || c.id === value))
            .map((c) => (
              <option value={c.id}>{categoryText(c)}</option>
            ))}
        </optgroup>
      ))}
      {allowNew && nav && <option value={NEW_CATEGORY}>＋ New Category…</option>}
    </select>
  );
}

/**
 * Renders its children at the end of the page instead of where it is used: a glass card's blur would
 * otherwise trap a full-screen overlay inside the card.
 */
function Portal(props: { children: ComponentChildren; /** Kept on screen this long after it closes, to animate away. */ exitMs?: number }) {
  const [host] = useState(() => document.createElement('div'));
  const exitMs = props.exitMs ?? 0;
  useLayoutEffect(() => {
    document.body.appendChild(host);
    return () => {
      const remove = () => {
        render(null, host);
        host.remove();
      };
      if (!exitMs) return remove();
      // On its way out it stays drawn (as .leaving), but out of reach of taps, the keyboard and VoiceOver.
      host.className = 'leaving';
      host.inert = true;
      host.setAttribute('aria-hidden', 'true');
      setTimeout(remove, exitMs);
    };
  }, [host]);
  useLayoutEffect(() => render(<>{props.children}</>, host));
  return null;
}

/** How long a closed action sheet takes to go (matches --dur-fade on .leaving .action-sheet). */
const ACTION_EXIT_MS = 200;

/** A bottom action sheet with a message and a list of choices. */
export function ActionSheet(props: {
  title?: string;
  message?: ComponentChildren;
  actions: { label: string; onClick: () => void; destructive?: boolean; bold?: boolean }[];
  onCancel: () => void;
}) {
  return (
    <Portal exitMs={ACTION_EXIT_MS}>
      <ActionSheetView {...props} />
    </Portal>
  );
}

function ActionSheetView(props: Parameters<typeof ActionSheet>[0]) {
  return (
    <div class="action-backdrop" onClick={props.onCancel}>
      <div class="action-sheet" role="alertdialog" onClick={(e) => e.stopPropagation()}>
        <div class="action-group">
          {(props.title || props.message) && (
            <div class="action-header">
              {props.title && <strong>{props.title}</strong>}
              {props.message && <p>{props.message}</p>}
            </div>
          )}
          {props.actions.map((a) => (
            <button type="button" class={`action ${a.destructive ? 'danger' : ''} ${a.bold ? 'strong' : ''}`} onClick={a.onClick}>
              {a.label}
            </button>
          ))}
        </div>
        <button type="button" class="action action-cancel strong" onClick={props.onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
