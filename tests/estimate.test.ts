import { describe, expect, it } from 'vitest';
import snapshot from '../dev/snapshot.json';
import { applyEstimates, estimateHome, fitRatings, solve } from '../src/shared/estimate';
import { TEAMS } from '../src/shared/teams';
import type { Game, Snapshot } from '../src/shared/types';

const snap = snapshot as unknown as Snapshot;
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

describe('solve', () => {
  it('solves a small linear system', () => {
    const x = solve([[2, 1], [1, 3]], [3, 5]);
    expect(x[0]).toBeCloseTo(0.8, 9);
    expect(x[1]).toBeCloseTo(1.4, 9);
  });
});

describe('DK estimate', () => {
  it('recovers known ratings from synthetic lines', () => {
    const truth = Object.fromEntries(TEAMS.map((t, i) => [t.abbr, (i - 15.5) / 12]));
    const h = 0.15;
    const games: Game[] = [];
    // Two "weeks" of lines: every team plays twice.
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < 16; i++) {
        const home = TEAMS[(i * 2 + k * 5) % 32].abbr;
        const away = TEAMS[(i * 2 + 1 + k * 11) % 32].abbr;
        if (home === away) continue;
        games.push({ id: `${k}-${i}`, week: 15 + k, kickoff: '', home, away, status: 'scheduled',
          prob: { home: sigmoid(truth[home] - truth[away] + h), source: 'draftkings', updatedAt: '' } });
      }
    }
    const R = fitRatings(games)!;
    expect(R.n).toBe(games.length);
    // Fitted lines stay close to the real ones.
    const errs = games.map((g) => Math.abs(estimateHome(R, g.home, g.away) - g.prob!.home));
    // No scores here, so the point-margin prior is flat and pulls every rating toward 0:
    // the worst case for shrinkage. (Real lines with real scores: see the leave-one-out test.)
    expect(errs.reduce((a, b) => a + b, 0) / errs.length).toBeLessThan(0.07);
    expect(Math.max(...errs)).toBeLessThan(0.15);
    // The strongest synthetic team still rates above the weakest.
    expect(R.r[TEAMS[31].abbr]).toBeGreaterThan(R.r[TEAMS[0].abbr]);
  });

  it('predicts held-out real DraftKings lines (leave-one-out)', () => {
    const dk = snap.games.filter((g) => g.status !== 'final' && g.prob?.source === 'draftkings');
    expect(dk.length).toBeGreaterThan(20);
    let err = 0;
    let coin = 0;
    for (const held of dk) {
      const games = snap.games.map((g) => (g.id === held.id ? { ...g, prob: undefined } : g));
      const R = fitRatings(games)!;
      err += Math.abs(estimateHome(R, held.home, held.away) - held.prob!.home);
      coin += Math.abs(0.5 - held.prob!.home);
    }
    const mae = err / dk.length;
    console.log(`leave-one-out MAE ${(mae * 100).toFixed(1)} pts vs 50/50 ${((coin / dk.length) * 100).toFixed(1)} pts (n=${dk.length})`);
    expect(mae).toBeLessThan(0.08);
    expect(mae).toBeLessThan(coin / dk.length);
  });

  it('fills only games without a DraftKings line or FPI number', () => {
    const games = snap.games.map((g) =>
      g.status !== 'final' && g.prob?.source === 'espn_fpi' && g.week === 18 ? { ...g, prob: { ...g.prob, source: 'none' as const } } : g,
    );
    const { games: out, ratings } = applyEstimates(games);
    expect(ratings).not.toBeNull();
    out.forEach((g, i) => {
      const before = games[i];
      if (before.status === 'final') expect(g).toBe(before);
      else if (before.prob?.source === 'draftkings' || before.prob?.source === 'espn_fpi') expect(g.prob).toEqual(before.prob);
      else expect(g.prob?.source).toBe('dk_estimate');
    });
    expect(out.filter((g) => g.prob?.source === 'dk_estimate').length).toBeGreaterThan(10);
  });

  it('uses saved closing lines from finished games', () => {
    const base = snap.games.filter((g) => g.prob?.source === 'draftkings');
    const asFinal = base.map((g) => ({ ...g, status: 'final' as const, homeScore: 20, awayScore: 17, closing: g.prob, prob: undefined }));
    expect(fitRatings(asFinal)!.n).toBe(base.length);
  });
});
