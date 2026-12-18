import { describe, expect, it } from 'vitest';
import season from './fixtures/season-2025.json';
import { favoriteOutcome, resolveGames, Season, fmtRec } from '../src/shared/standings';
import { computeDraft } from '../src/shared/draftOrder';
import type { Game } from '../src/shared/types';

// Pretend week 18 hasn't been played yet.
const games: Game[] = season.games.map((g) =>
  g.week < 18
    ? { ...g, kickoff: '', status: 'final' as const }
    : { id: g.id, week: g.week, home: g.home, away: g.away, kickoff: '', status: 'scheduled' as const,
        prob: { home: 0.6, source: 'espn_fpi' as const, updatedAt: '' } },
);

describe('projections', () => {
  it('picks the favorite by default', () => {
    expect(favoriteOutcome(games.find((g) => g.week === 18)!)).toBe('home');
    expect(favoriteOutcome({ ...games[0], prob: { home: 0.31, source: 'draftkings', updatedAt: '' } })).toBe('away');
  });

  it('current mode counts only finals; projected counts every game', () => {
    expect(resolveGames(games, {}, 'current')).toHaveLength(256);
    expect(resolveGames(games, {}, 'projected')).toHaveLength(272);
  });

  it('a user override changes the records and the draft order', () => {
    const lvGame = games.find((g) => g.week === 18 && (g.home === 'LV' || g.away === 'LV'))!;
    const lvSide = lvGame.home === 'LV' ? 'home' : 'away';
    const loseSide = lvSide === 'home' ? 'away' : 'home';
    const run = (o: Record<string, 'home' | 'away'>) => {
      const s = new Season(games, resolveGames(games, o, 'projected'));
      return { s, draft: computeDraft(s) };
    };
    const lose = run({ [lvGame.id]: loseSide });
    const win = run({ [lvGame.id]: lvSide });
    expect(lose.s.record('LV').w + 1).toBe(win.s.record('LV').w);
    const lvPick = (d: ReturnType<typeof computeDraft>) => d.picks.find((p) => p.team === 'LV')!.pick;
    expect(lvPick(win.draft)).toBeGreaterThanOrEqual(lvPick(lose.draft));
    // Make LV's other projected results irrelevant: give every week-18 game to the road team, then
    // flip only LV's game. With the win LV must drop behind at least one team it was tied with.
    const allAway = Object.fromEntries(games.filter((g) => g.week === 18).map((g) => [g.id, 'away' as const]));
    const a = run({ ...allAway, [lvGame.id]: loseSide });
    const b = run({ ...allAway, [lvGame.id]: lvSide });
    expect(b.draft.picks.map((p) => p.team)).not.toEqual(a.draft.picks.map((p) => p.team));
    expect(fmtRec(lose.s.record('LV'))).toMatch(/^\d+-\d+$/);
  });
});
