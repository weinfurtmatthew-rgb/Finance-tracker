import { setMeta } from '../db';
import { useBook, useMeta } from '../hooks';
import { ACCENTS, DEFAULT_ACCENT, type Accent } from '../lib/appearance';
import { addMonths, dayInMonth, formatShortDate, monthKey, todayISO } from '../lib/dates';
import { balanceOn, changeSince } from '../lib/networth';
import { formatMoney } from '../lib/money';
import { Sheet } from '../components/ui';
import { Glyph } from '../components/icons';

/**
 * Settings → Accent Color: the six accents as tiles, with a preview in the one you pick (your own net worth on
 * it). Picking one recolors the whole app at once; nothing else changes with it.
 */
export function AccentPicker(props: { onClose: () => void }) {
  const accent = useMeta<Accent>('accent') ?? DEFAULT_ACCENT;
  const book = useBook();
  const today = todayISO();
  const net = book.accounts.filter((a) => !a.archived).reduce((s, a) => s + balanceOn(book, a), 0);
  const lastMonthEnd = dayInMonth(`${addMonths(monthKey(today), -1)}-01`, 0, 31);
  const change = changeSince(book, lastMonthEnd).total;
  return (
    <Sheet title="Accent Color" onClose={props.onClose} closeLabel="Done">
      <div class="accent-preview" aria-hidden="true">
        <span class="accent-preview-label">Net worth</span>
        <span class="accent-preview-value num">{formatMoney(net, { whole: true })}</span>
        {change !== 0 && (
          <span class="accent-preview-chip">
            {change > 0 ? '▲' : '▼'} {formatMoney(Math.abs(change), { whole: true })} since {formatShortDate(lastMonthEnd)}
          </span>
        )}
      </div>
      <div class="accent-options" role="radiogroup" aria-label="Accent color">
        {ACCENTS.map((a) => (
          <button
            type="button"
            role="radio"
            class="accent-option"
            aria-checked={a.id === accent}
            aria-label={a.label}
            onClick={() => void setMeta('accent', a.id)}
          >
            <span class="accent-swatch" data-swatch={a.id} aria-hidden="true" />
            <span>{a.label}</span>
            {a.id === DEFAULT_ACCENT && <small>Default</small>}
            {a.id === accent && (
              <span class="accent-check" aria-hidden="true">
                <Glyph name="check" />
              </span>
            )}
          </button>
        ))}
      </div>
      <p class="section-footer">
        It colors the hero cards, charts, links and highlights, and the light behind the page. Money in stays green and anything that needs you red, whatever
        you pick.
      </p>
    </Sheet>
  );
}
