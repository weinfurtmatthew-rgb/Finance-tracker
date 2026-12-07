import { render, type ComponentChildren, type JSX } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import type { Category, Cents, RecurringKind } from '../types';
import { formatMoney } from '../lib/money';
import { useNav } from '../nav';
import { IntroContext } from './motion';
import { Glyph, isGlyph } from './icons';
import { categoryLook, kindLook, type Look } from './look';

export function Sheet(props: {
  title: string;
  onClose: () => void;
  onSave?: () => void;
  saveLabel?: string;
  saveDisabled?: boolean;
  closeLabel?: string;
  /** For sheets of plain text: the body takes keyboard focus so it can be scrolled without a touch screen. */
  readable?: boolean;
  children: ComponentChildren;
}) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      cancelAnimationFrame(id);
      document.body.style.overflow = prev;
    };
  }, []);
  return (
    <div class={`sheet-backdrop ${shown ? 'shown' : ''}`}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={props.title}>
        <header class="sheet-header">
          <button type="button" class="link" onClick={props.onClose}>
            {props.closeLabel ?? (props.onSave ? 'Cancel' : 'Done')}
          </button>
          <h2>{props.title}</h2>
          {props.onSave ? (
            <button type="button" class="link strong" disabled={props.saveDisabled} onClick={props.onSave}>
              {props.saveLabel ?? 'Save'}
            </button>
          ) : (
            <span class="spacer" />
          )}
        </header>
        <div class="sheet-body" tabIndex={props.readable ? 0 : undefined}>
          {/* Everything in a sheet builds in as it opens. */}
          <IntroContext.Provider value={true}>{props.children}</IntroContext.Provider>
        </div>
      </div>
    </div>
  );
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

export function Field(props: { label: string; children: ComponentChildren; hint?: ComponentChildren }) {
  return (
    <label class="field">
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
  return (
    <label class="big-amount">
      <span aria-hidden="true">{props.negative ? '−$' : '+$'}</span>
      <span class="amount-fit" data-value={props.value || '0.00'}>
        <input
          inputMode="decimal"
          placeholder="0.00"
          aria-label="Amount"
          value={props.value}
          onInput={(e) => props.onInput((e.target as HTMLInputElement).value)}
          autoFocus={props.autoFocus}
        />
      </span>
    </label>
  );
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

export function Toggle(props: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label class="toggle-row">
      <span>{props.label}</span>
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
function Portal(props: { children: ComponentChildren }) {
  const [host] = useState(() => document.createElement('div'));
  useLayoutEffect(() => {
    document.body.appendChild(host);
    return () => {
      render(null, host);
      host.remove();
    };
  }, [host]);
  useLayoutEffect(() => render(<>{props.children}</>, host));
  return null;
}

/** A bottom action sheet with a message and a list of choices. */
export function ActionSheet(props: {
  title?: string;
  message?: ComponentChildren;
  actions: { label: string; onClick: () => void; destructive?: boolean; bold?: boolean }[];
  onCancel: () => void;
}) {
  return (
    <Portal>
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
