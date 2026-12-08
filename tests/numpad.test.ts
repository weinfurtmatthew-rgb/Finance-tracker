import { describe, expect, it } from 'vitest';
import { applyKey, groupDigits } from '../src/lib/numpad';

const decimal = { decimal: true };
const whole = { decimal: false };

describe('the number keypad', () => {
  it('types digits at the cursor', () => {
    expect(applyKey('', 0, 0, '1', decimal)).toEqual({ value: '1', caret: 1 });
    expect(applyKey('12', 2, 2, '3', decimal)).toEqual({ value: '123', caret: 3 });
    expect(applyKey('13', 1, 1, '2', decimal)).toEqual({ value: '123', caret: 2 });
    // A selection is replaced.
    expect(applyKey('1234', 1, 3, '9', decimal)).toEqual({ value: '194', caret: 2 });
  });

  it('takes one point, and starts it with a zero', () => {
    expect(applyKey('12', 2, 2, '.', decimal)).toEqual({ value: '12.', caret: 3 });
    expect(applyKey('12.5', 4, 4, '.', decimal)).toBeNull();
    expect(applyKey('', 0, 0, '.', decimal)).toEqual({ value: '0.', caret: 2 });
    expect(applyKey('5', 0, 0, '.', decimal)).toEqual({ value: '0.5', caret: 2 });
    // Replacing the selection that holds the point is fine.
    expect(applyKey('1.5', 1, 2, '.', decimal)).toEqual({ value: '1.5', caret: 2 });
  });

  it('has no point for whole numbers', () => {
    expect(applyKey('12', 2, 2, '.', whole)).toBeNull();
  });

  it('turns a lone zero into the digit typed after it', () => {
    expect(applyKey('0', 1, 1, '7', decimal)).toEqual({ value: '7', caret: 1 });
    expect(applyKey('0', 1, 1, '.', decimal)).toEqual({ value: '0.', caret: 2 });
    expect(applyKey('0.', 2, 2, '0', decimal)).toEqual({ value: '0.0', caret: 3 });
  });

  it('deletes the selection or the character before the cursor', () => {
    expect(applyKey('123', 3, 3, 'back', decimal)).toEqual({ value: '12', caret: 2 });
    expect(applyKey('123', 1, 1, 'back', decimal)).toEqual({ value: '23', caret: 0 });
    expect(applyKey('123', 0, 0, 'back', decimal)).toBeNull();
    expect(applyKey('12345', 1, 4, 'back', decimal)).toEqual({ value: '15', caret: 1 });
  });

  it('stops at the field’s length (the last 4 digits, a day of the month)', () => {
    expect(applyKey('217', 3, 3, '9', { decimal: false, maxLength: 4 })).toEqual({ value: '2179', caret: 4 });
    expect(applyKey('2179', 4, 4, '1', { decimal: false, maxLength: 4 })).toBeNull();
    // Replacing a selection can stay within it.
    expect(applyKey('2179', 0, 4, '5', { decimal: false, maxLength: 4 })).toEqual({ value: '5', caret: 1 });
  });

  it('copes with a cursor past the end or a backwards selection', () => {
    expect(applyKey('12', 9, 9, '3', decimal)).toEqual({ value: '123', caret: 3 });
    expect(applyKey('1234', 3, 1, 'back', decimal)).toEqual({ value: '14', caret: 1 });
  });
});

describe('an amount shown when you are not typing in it', () => {
  it('is grouped in thousands, like every other amount', () => {
    expect(groupDigits('1650.00')).toBe('1,650.00');
    expect(groupDigits('1234567.5')).toBe('1,234,567.5');
    expect(groupDigits('999.99')).toBe('999.99');
    expect(groupDigits('1000')).toBe('1,000');
  });

  it('leaves anything else as it is', () => {
    expect(groupDigits('')).toBe('');
    expect(groupDigits('0.')).toBe('0.');
    expect(groupDigits('12a')).toBe('12a');
  });
});
