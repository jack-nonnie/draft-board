/**
 * Monte Carlo of the rest of the season: play every unplayed game many times
 * using its win probability (games the user picked stay fixed) and count where
 * each team ends up in the draft.
 */
import { computeDraft } from './draftOrder';
import { resolveGames, Season, type Overrides } from './standings';
import { TEAMS } from './teams';
import type { Game } from './types';

export interface SimResult {
  n: number;
  /** counts[team][pick - 1] */
  counts: Record<string, number[]>;
}

/** Small seeded PRNG so the same scenario always gives the same odds. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const emptySim = (): SimResult => ({
  n: 0,
  counts: Object.fromEntries(TEAMS.map((t) => [t.abbr, new Array(32).fill(0)])),
});

/** Run `n` more simulations, adding to `acc`. */
export function simulate(games: Game[], overrides: Overrides, n: number, rng: () => number, acc = emptySim()): SimResult {
  const open = games.filter((g) => g.status !== 'final' && !(g.id in overrides));
  for (let i = 0; i < n; i++) {
    const o: Overrides = { ...overrides };
    for (const g of open) o[g.id] = rng() < (g.prob?.home ?? 0.5) ? 'home' : 'away';
    const draft = computeDraft(new Season(games, resolveGames(games, o, 'projected')));
    for (const p of draft.picks) acc.counts[p.team][p.pick - 1]++;
    acc.n++;
  }
  return acc;
}

/** Share of simulations in which `team` picks in 1..`upTo`. */
export const oddsTop = (sim: SimResult, team: string, upTo: number) =>
  sim.n ? sim.counts[team].slice(0, upTo).reduce((a, b) => a + b, 0) / sim.n : 0;
