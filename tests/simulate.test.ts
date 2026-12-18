import { describe, expect, it } from 'vitest';
import snapshot from '../dev/snapshot.json';
import { mulberry32, oddsTop, simulate } from '../src/shared/simulate';
import { favoriteOutcome } from '../src/shared/standings';
import type { Game } from '../src/shared/types';

const games = (snapshot as unknown as { games: Game[] }).games;

describe('simulate', () => {
  it('assigns every pick exactly once per simulation', () => {
    const sim = simulate(games, {}, 50, mulberry32(1));
    expect(sim.n).toBe(50);
    for (let pick = 0; pick < 32; pick++) {
      expect(Object.values(sim.counts).reduce((a, c) => a + c[pick], 0)).toBe(50);
    }
    for (const c of Object.values(sim.counts)) expect(c.reduce((a, b) => a + b, 0)).toBe(50);
  });

  it('is repeatable for the same seed', () => {
    const a = simulate(games, {}, 30, mulberry32(7));
    const b = simulate(games, {}, 30, mulberry32(7));
    expect(a.counts).toEqual(b.counts);
  });

  it('with every game decided, matches the projection every time', () => {
    const all = Object.fromEntries(games.filter((g) => g.status !== 'final').map((g) => [g.id, 'home' as const]));
    const sim = simulate(games, all, 10, mulberry32(3));
    for (const c of Object.values(sim.counts)) expect(c.filter((x) => x > 0)).toHaveLength(1);
    expect(Object.keys(sim.counts).filter((t) => oddsTop(sim, t, 1) === 1)).toHaveLength(1);
  });

  it('locking in favorites fixes those games instead of rolling them', () => {
    const open = games.filter((g) => g.status !== 'final');
    const favs = Object.fromEntries(open.map((g) => [g.id, favoriteOutcome(g)]));
    const locked = simulate(games, favs, 20, mulberry32(5));
    for (const c of Object.values(locked.counts)) expect(c.filter((x) => x > 0)).toHaveLength(1);
    // Locking one close favorite changes the odds compared with leaving it to chance.
    const close = open.find((g) => g.prob && Math.abs(g.prob.home - 0.5) > 0.05 && Math.abs(g.prob.home - 0.5) < 0.3)!;
    const a = simulate(games, {}, 300, mulberry32(9));
    const b = simulate(games, { [close.id]: favoriteOutcome(close) }, 300, mulberry32(9));
    expect(b.counts).not.toEqual(a.counts);
  });
});
