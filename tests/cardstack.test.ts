import { describe, expect, it } from 'vitest';
import { stackHeights } from '../src/components/CardStack';

describe('stackHeights: the card stack fanned out fits the screen', () => {
  it('fans each card out 58px apart, the front one in full, with room to spare', () => {
    expect(stackHeights(1)).toEqual({ h0: 96, h1: 242, step: 58 });
    expect(stackHeights(3)).toEqual({ h0: 140, h1: 358, step: 58 });
    expect(stackHeights(3, 358)).toEqual({ h0: 140, h1: 358, step: 58 });
  });

  it('shows less of the front card first, then overlaps the cards more, when the room is short', () => {
    // The front card gives way first…
    expect(stackHeights(3, 300)).toEqual({ h0: 140, h1: 300, step: 58 });
    // …down to 110px, and then the cards above it overlap more.
    expect(stackHeights(5, 350)).toEqual({ h0: 140, h1: 350, step: 48.5 });
  });

  it('never squeezes a card past its name, nor the front one past its details', () => {
    expect(stackHeights(8, 200)).toEqual({ h0: 140, h1: 7 * 40 + 110 + 46, step: 40 });
    expect(stackHeights(2, 0).h1).toBe(40 + 110 + 46);
  });

  it('is never shorter fanned out than stacked', () => {
    for (const count of [1, 2, 3, 6]) {
      for (const room of [-100, 0, 120, 1000]) {
        const { h0, h1 } = stackHeights(count, room);
        expect(h1).toBeGreaterThanOrEqual(h0);
      }
    }
  });
});
