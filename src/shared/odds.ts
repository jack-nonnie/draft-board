/** Market-implied probability of an American moneyline, vig included. +200 → 0.3333, -250 → 0.7143. */
export function americanToImplied(odds: number): number {
  if (!Number.isFinite(odds) || odds === 0 || (odds > -100 && odds < 100)) {
    throw new Error(`Invalid American odds: ${odds}`);
  }
  return odds < 0 ? -odds / (-odds + 100) : 100 / (odds + 100);
}

/**
 * Remove the bookmaker's edge: divide each side's implied probability by the
 * sum of both. Returns the fair probability of each side (they add to 1).
 */
export function devig(sideA: number, sideB: number): { a: number; b: number; overround: number } {
  const ia = americanToImplied(sideA);
  const ib = americanToImplied(sideB);
  const total = ia + ib;
  return { a: ia / total, b: ib / total, overround: total };
}

/** Parse "+250", "-308", "EVEN" or a number. Returns undefined when unusable. */
export function parseAmerican(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v !== 'string') return undefined;
  const s = v.trim().toUpperCase();
  if (s === 'EVEN' || s === 'EV') return 100;
  const n = Number(s.replace('+', ''));
  return Number.isFinite(n) && Math.abs(n) >= 100 ? n : undefined;
}
