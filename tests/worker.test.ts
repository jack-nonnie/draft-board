import { describe, expect, it } from 'vitest';
import scoreboard from './fixtures/espn-scoreboard-sample.json';
import predictor from './fixtures/espn-predictor-sample.json';
import { parsePredictor, parseScoreboard } from '../src/worker/sources/espn';
import { planRefresh, DAILY_CRON, SUNDAY_CRON, seasonFor } from '../src/worker/schedule';
import { predictorQueue } from '../src/worker/refresh';
import type { Game, Snapshot } from '../src/shared/types';

describe('ESPN parsing', () => {
  it('reads schedule and de-vigs the DraftKings moneyline', () => {
    const [g] = parseScoreboard(scoreboard, 16, '2026-12-18T00:00:00Z');
    expect(g).toMatchObject({ id: '401873140', home: 'PHI', away: 'HOU', status: 'scheduled', week: 16 });
    expect(g.prob).toMatchObject({ source: 'draftkings', homeML: 250, awayML: -308 });
    // +250 → 28.57%, -308 → 75.49%; fair home = 0.2857 / 1.0406
    expect(g.prob!.home).toBeCloseTo(0.2746, 3);
  });

  it('reads the FPI predictor and drops the tie chance', () => {
    const p = parsePredictor(predictor)!;
    expect(p).toBeGreaterThan(0.85);
    expect(p).toBeLessThan(0.86);
  });
});

const snap = (games: Partial<Game>[], season = 2026): Snapshot => ({
  season, draftYear: season + 1, generatedAt: '', games: games as Game[],
});

describe('refresh schedule', () => {
  const live = snap([{ status: 'final' }, { status: 'scheduled' }]);
  it('runs the daily tick in season', () => {
    expect(planRefresh(new Date('2026-12-19T14:00:00Z'), DAILY_CRON, live).run).toBe(true);
  });

  it('keeps only the Sunday ticks at 12pm and 5pm Eastern (EST in December)', () => {
    const at = (iso: string) => planRefresh(new Date(iso), SUNDAY_CRON, live).run;
    expect(at('2026-12-20T16:00:00Z')).toBe(false); // 11am EST
    expect(at('2026-12-20T17:00:00Z')).toBe(true); // 12pm EST
    expect(at('2026-12-20T21:00:00Z')).toBe(false); // 4pm EST
    expect(at('2026-12-20T22:00:00Z')).toBe(true); // 5pm EST
  });

  it('keeps the other offsets during daylight time (EDT in October)', () => {
    const at = (iso: string) => planRefresh(new Date(iso), SUNDAY_CRON, live).run;
    expect(at('2026-10-04T16:00:00Z')).toBe(true); // 12pm EDT
    expect(at('2026-10-04T17:00:00Z')).toBe(false);
    expect(at('2026-10-04T21:00:00Z')).toBe(true); // 5pm EDT
    expect(at('2026-10-04T22:00:00Z')).toBe(false);
  });

  it('stops once the regular season is over', () => {
    const done = snap([{ status: 'final' }, { status: 'final' }]);
    expect(planRefresh(new Date('2027-01-12T14:00:00Z'), DAILY_CRON, done).run).toBe(false);
    expect(planRefresh(new Date('2027-05-01T14:00:00Z'), DAILY_CRON, done).run).toBe(false);
  });

  it('starts again within 7 days of the next Week 1', () => {
    const done = snap([{ status: 'final' }]);
    const now = new Date('2027-09-02T14:00:00Z');
    expect(seasonFor(now)).toBe(2027);
    expect(planRefresh(now, DAILY_CRON, done).run).toBe(false);
    expect(planRefresh(now, DAILY_CRON, done, new Date('2027-09-20T00:20:00Z')).run).toBe(false);
    expect(planRefresh(now, DAILY_CRON, done, new Date('2027-09-08T00:20:00Z'))).toMatchObject({ run: true, season: 2027 });
  });
});

describe('predictor queue', () => {
  it('skips finals and DraftKings games; never-fetched first, then stalest', () => {
    const g = (id: string, extra: Partial<Game>): Game =>
      ({ id, week: 1, kickoff: '2026-12-27T18:00:00Z', home: 'BUF', away: 'MIA', status: 'scheduled', ...extra }) as Game;
    const q = predictorQueue([
      g('final', { status: 'final' }),
      g('dk', { prob: { home: 0.6, source: 'draftkings', updatedAt: '2026-12-18T00:00:00Z' } }),
      g('fresh', { prob: { home: 0.6, source: 'espn_fpi', updatedAt: '2026-12-18T00:00:00Z' } }),
      g('stale', { prob: { home: 0.6, source: 'espn_fpi', updatedAt: '2026-12-10T00:00:00Z' } }),
      g('none', {}),
    ]);
    expect(q.map((x) => x.id)).toEqual(['none', 'stale', 'fresh']);
  });
});
