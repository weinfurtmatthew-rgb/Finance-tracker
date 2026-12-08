/**
 * The app's own number keypad (components/NumberPad.tsx): what a key does to a field's text. Digits and the
 * decimal point go in at the cursor (replacing what's selected), and ⌫ takes out the selection or the
 * character before the cursor. A field for whole numbers has no decimal point, there's never a second one,
 * and nothing goes past the field's maxLength.
 */
export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'back';

export interface PadEdit {
  value: string;
  /** Where the cursor goes after the edit. */
  caret: number;
}

export function applyKey(value: string, start: number, end: number, key: PadKey, opts: { decimal: boolean; maxLength?: number }): PadEdit | null {
  const from = Math.max(0, Math.min(start, end, value.length));
  const to = Math.max(from, Math.min(Math.max(start, end), value.length));
  if (key === 'back') {
    if (from !== to) return { value: value.slice(0, from) + value.slice(to), caret: from };
    if (from === 0) return null;
    return { value: value.slice(0, from - 1) + value.slice(from), caret: from - 1 };
  }
  const before = value.slice(0, from);
  const after = value.slice(to);
  let text: string = key;
  if (key === '.') {
    if (!opts.decimal || before.includes('.') || after.includes('.')) return null;
    // A point first reads as "0." rather than ".".
    if (!/\d$/.test(before)) text = '0.';
  } else if (before === '0' && !after) {
    // "0" then a digit is that digit, not "05".
    return { value: key, caret: 1 };
  }
  const next = before + text + after;
  if (opts.maxLength != null && next.length > opts.maxLength) return null;
  return { value: next, caret: from + text.length };
}

/** "1650.00" as "1,650.00": an amount as it's shown when you're not typing in it. */
export function groupDigits(value: string): string {
  const m = /^(\d+)(\.\d*)?$/.exec(value);
  return m ? m[1].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (m[2] ?? '') : value;
}
