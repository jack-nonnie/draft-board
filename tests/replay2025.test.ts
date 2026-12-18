import { describe, expect, it } from 'vitest';
import season from './fixtures/season-2025.json';
import draft from './fixtures/draft-2026-round1.json';
import { resolveGames, Season } from '../src/shared/standings';
import { computeDraft } from '../src/shared/draftOrder';
import type { Game } from '../src/shared/types';

const games: Game[] = season.games.map((g) => ({ ...g, kickoff: '', status: 'final' as const }));
const s = new Season(games, resolveGames(games, {}, 'projected'));
const result = computeDraft(s);
const actual = draft.round1OriginalTeams;

describe('2025 season replay → 2026 draft', () => {
  it('matches the real picks 1–18', () => {
    expect(result.picks.slice(0, 18).map((p) => p.team)).toEqual(actual.slice(0, 18));
  });

  it('puts the 14 real playoff teams in picks 19–32', () => {
    expect(new Set(result.picks.slice(18).map((p) => p.team))).toEqual(new Set(actual.slice(18)));
  });

  it('splits every playoff round evenly between AFC and NFC', async () => {
    const { TEAM } = await import('../src/shared/teams');
    const afcCount = (from: number, to: number) =>
      result.picks.slice(from - 1, to).filter((p) => TEAM[p.team].conf === 'AFC').length;
    expect(afcCount(19, 24)).toBe(3);
    expect(afcCount(25, 28)).toBe(2);
    expect(afcCount(29, 30)).toBe(1);
    expect(afcCount(31, 32)).toBe(1);
  });

  it('gives each conference 4 division winners and 3 wild cards', () => {
    for (const c of ['AFC', 'NFC'] as const) {
      expect(result.seeds[c].map((x) => x.seed)).toEqual([1, 2, 3, 4, 5, 6, 7]);
      expect(result.seeds[c].filter((x) => x.divisionWinner)).toHaveLength(4);
    }
  });
});
