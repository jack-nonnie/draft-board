import { describe, expect, it } from 'vitest';
import { americanToImplied, devig, parseAmerican } from '../src/shared/odds';

describe('odds', () => {
  it('converts American odds to implied probability', () => {
    expect(americanToImplied(200)).toBeCloseTo(1 / 3, 6);
    expect(americanToImplied(-250)).toBeCloseTo(250 / 350, 6);
    expect(americanToImplied(100)).toBeCloseTo(0.5, 6);
  });

  it('removes the vig (Jets +200 / Bills -250)', () => {
    const { a: jets, b: bills, overround } = devig(200, -250);
    expect(overround).toBeCloseTo(1.047619, 5);
    expect(jets).toBeCloseTo(0.318182, 5);
    expect(bills).toBeCloseTo(0.681818, 5);
    expect(jets + bills).toBeCloseTo(1, 10);
  });

  it('parses feed strings', () => {
    expect(parseAmerican('+250')).toBe(250);
    expect(parseAmerican('-308')).toBe(-308);
    expect(parseAmerican('EVEN')).toBe(100);
    expect(parseAmerican('OFF')).toBeUndefined();
    expect(parseAmerican(undefined)).toBeUndefined();
  });
});
