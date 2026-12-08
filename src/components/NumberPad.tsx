import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { applyKey, type PadKey } from '../lib/numpad';
import { Glyph } from './icons';

/** Fields that take a number: everywhere the app asks for one, it marks the field this way. */
const NUMBER_FIELD = 'input[inputmode="decimal"], input[inputmode="numeric"]';
const DIGITS: PadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
/** How long it takes to slide away once its field lets go (matches --dur-exit on .number-pad.leaving). */
const PAD_EXIT_MS = 340;

/** What a field is called, for the keypad's bar: its form label, or its own aria-label. */
function fieldName(field: HTMLInputElement): string {
  const label = field.closest('label');
  return (
    label?.querySelector('.field-label')?.textContent?.trim() ||
    field.getAttribute('aria-label') ||
    field.labels?.[0]?.textContent?.trim() ||
    field.placeholder ||
    ''
  );
}

/** Turns a number field over to the keypad: the phone's own keyboard stays down (a hardware keyboard still types). */
function adopt(field: HTMLInputElement) {
  field.dataset.keypad = field.inputMode;
  field.inputMode = 'none';
}

/**
 * The app's own number keypad, docked at the bottom, instead of the phone's keyboard: wherever a number is
 * typed (amounts, rates, days, the last 4 digits…), on a touch screen. Every number field gets it, now and
 * later, from the `inputmode` it's marked with; the keys edit the field like typing does (lib/numpad.ts),
 * firing the same input events, and Done puts it away. On a computer, the keyboard stays the way in. Named
 * just "Keypad" for VoiceOver (its bar shows the field's name), so it's never mistaken for the field.
 */
export function NumberPad() {
  const [field, setField] = useState<HTMLInputElement | null>(null);
  // The field it last typed into: it stays drawn a moment after the field lets go, sliding away out of reach.
  const [last, setLast] = useState<HTMLInputElement | null>(null);
  const pad = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!window.matchMedia?.('(pointer: coarse)').matches) return;
    const adoptAll = (root: ParentNode) => root.querySelectorAll<HTMLInputElement>(NUMBER_FIELD).forEach(adopt);
    adoptAll(document);
    const observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === 'attributes') {
          const el = r.target as HTMLInputElement;
          if (el.matches(NUMBER_FIELD)) adopt(el);
          continue;
        }
        r.addedNodes.forEach((n) => {
          if (!(n instanceof HTMLElement)) return;
          if (n.matches(NUMBER_FIELD)) adopt(n as HTMLInputElement);
          adoptAll(n);
        });
      }
      // A field that went away with its sheet takes the keypad with it.
      setField((f) => (f && !f.isConnected ? null : f));
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['inputmode'] });
    // It comes up when you tap into a number field (or the field asks for it, like a new transaction's amount);
    // focus from a hardware keyboard or a script leaves it down, as the phone does with a keyboard attached.
    let tapped: Element | null = null;
    let hide = 0;
    const tappedInto = (f: HTMLInputElement) => !!tapped && (tapped === f || !!tapped.closest('label')?.contains(f));
    const numberField = (t: EventTarget | null) => (t instanceof HTMLInputElement && t.dataset.keypad ? t : null);
    const onPointerDown = (e: PointerEvent) => {
      tapped = e.target as Element;
      // Tapping the field that already has the focus (typed into from a keyboard) brings it up too.
      const active = numberField(document.activeElement);
      if (active && tappedInto(active)) {
        clearTimeout(hide);
        setField(active);
      }
    };
    const onFocusIn = (e: FocusEvent) => {
      const f = numberField(e.target);
      if (!f) return; // anything else: the field's focusout puts it away, a beat later
      clearTimeout(hide);
      if (tappedInto(f) || f.dataset.keypadAuto) {
        delete f.dataset.keypadAuto;
        setField(f);
      } else setField(null); // a number field focused without a tap: down at once, so it never types into the last one
      tapped = null;
    };
    // Going away a beat later, so what you tapped on isn't moved under your finger before the tap lands.
    const onFocusOut = (e: FocusEvent) => {
      if (numberField(e.relatedTarget)) return;
      clearTimeout(hide);
      hide = window.setTimeout(() => setField(null), 120);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      observer.disconnect();
      clearTimeout(hide);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  // While it's up, the page and sheets make room under their content, and the field stays in sight above it.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!field || !pad.current) {
      root.classList.remove('has-keypad');
      return;
    }
    root.style.setProperty('--keypad-h', `${pad.current.offsetHeight}px`);
    root.classList.add('has-keypad');
    const top = window.innerHeight - pad.current.offsetHeight;
    const r = field.getBoundingClientRect();
    if (r.bottom > top - 16 || r.top < 0) field.scrollIntoView({ block: 'center' });
  }, [field]);
  useEffect(() => () => document.documentElement.classList.remove('has-keypad'), []);
  useEffect(() => {
    if (field) {
      setLast(field);
      return;
    }
    const t = setTimeout(() => setLast(null), PAD_EXIT_MS);
    return () => clearTimeout(t);
  }, [field]);

  const shown = field ?? last;
  if (!shown) return null;
  const leaving = !field;
  const decimal = shown.dataset.keypad === 'decimal';
  const press = (key: PadKey) => {
    if (!field) return;
    const start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? start;
    const edit = applyKey(field.value, start, end, key, { decimal, maxLength: field.maxLength > 0 ? field.maxLength : undefined });
    if (!edit) return;
    field.value = edit.value;
    field.setSelectionRange(edit.caret, edit.caret);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const name = fieldName(shown);
  return (
    // Keys never take the focus, so the field keeps its cursor while you type.
    <div
      class={`number-pad${leaving ? ' leaving' : ''}`}
      ref={pad}
      role="group"
      aria-label="Keypad"
      aria-hidden={leaving || undefined}
      inert={leaving}
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
    >
      <div class="np-bar">
        <span class="np-name">{name}</span>
        <button type="button" class="np-done" onClick={() => field?.blur()}>
          Done
        </button>
      </div>
      <div class="np-keys">
        {DIGITS.map((k) => (
          <button type="button" class="np-key num" onClick={() => press(k)}>
            {k}
          </button>
        ))}
        {decimal ? (
          <button type="button" class="np-key num" aria-label="Decimal point" onClick={() => press('.')}>
            .
          </button>
        ) : (
          <span aria-hidden="true" />
        )}
        <button type="button" class="np-key num" onClick={() => press('0')}>
          0
        </button>
        <button type="button" class="np-key np-back" aria-label="Delete" onClick={() => press('back')}>
          <Glyph name="backspace" />
        </button>
      </div>
    </div>
  );
}
