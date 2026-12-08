import { describe, expect, it } from 'vitest';
import { axisLabels, compactMoney } from '../src/components/charts';

describe('axis labels', () => {
  it('are compact when they read apart', () => {
    expect(axisLabels([0, 50_000, 100_000])).toEqual(['$0', '$500', '$1K']);
    expect(axisLabels([0, 125_000, 250_000])).toEqual(['$0', '$1.3K', '$2.5K']);
  });

  it('never show two the same: a close-up of $1,070 to $1,080 is in whole dollars', () => {
    const ticks = [107_000, 107_500, 108_000];
    expect(ticks.map(compactMoney)).toEqual(['$1.1K', '$1.1K', '$1.1K']);
    expect(axisLabels(ticks)).toEqual(['$1,070', '$1,075', '$1,080']);
  });

  it('go to cents when whole dollars still repeat', () => {
    expect(axisLabels([100, 150, 200])).toEqual(['$1.00', '$1.50', '$2.00']);
  });

  it('use a chart’s own format when it has one', () => {
    expect(axisLabels([650, 700, 750], (v) => String(v))).toEqual(['650', '700', '750']);
  });
});
