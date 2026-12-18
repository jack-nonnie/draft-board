import type { Game, Snapshot } from '../shared/types';
import { fetchPredictor, fetchWeek } from './sources/espn';

export const WEEKS = 18;
/** Workers free plan allows 50 subrequests per invocation: 18 scoreboards + this many predictor calls. */
export const MAX_PREDICTOR_CALLS = 30;

/** Games that need an ESPN FPI number, most urgent first: never fetched, then stalest, then soonest. */
export function predictorQueue(games: Game[]): Game[] {
  return games
    .filter((g) => g.status !== 'final' && g.prob?.source !== 'draftkings')
    .sort((x, y) => {
      const ux = x.prob?.source === 'espn_fpi' ? Date.parse(x.prob.updatedAt) : 0;
      const uy = y.prob?.source === 'espn_fpi' ? Date.parse(y.prob.updatedAt) : 0;
      return ux - uy || Date.parse(x.kickoff) - Date.parse(y.kickoff);
    });
}

export async function buildSnapshot(season: number, prev: Snapshot | null, now = new Date()): Promise<Snapshot> {
  const nowIso = now.toISOString();
  const weeks = await Promise.all(Array.from({ length: WEEKS }, (_, i) => fetchWeek(season, i + 1, nowIso)));
  const games = weeks.flat();
  if (games.length < 250) throw new Error(`Only ${games.length} games returned; keeping the previous snapshot`);

  // Carry over FPI numbers from the last run for games DraftKings hasn't priced.
  const old = new Map((prev?.season === season ? prev.games : []).map((g) => [g.id, g]));
  for (const g of games) {
    const o = old.get(g.id);
    if (!g.prob && g.status !== 'final' && o?.prob?.source === 'espn_fpi') g.prob = o.prob;
  }

  const queue = predictorQueue(games).slice(0, MAX_PREDICTOR_CALLS);
  const results = await Promise.allSettled(queue.map((g) => fetchPredictor(g.id)));
  results.forEach((r, i) => {
    if (r.status === 'fulfilled' && r.value != null) {
      queue[i].prob = { home: r.value, source: 'espn_fpi', updatedAt: nowIso };
    }
  });
  for (const g of games) if (!g.prob && g.status !== 'final') g.prob = { home: 0.5, source: 'none', updatedAt: nowIso };

  games.sort((a, b) => a.week - b.week || Date.parse(a.kickoff) - Date.parse(b.kickoff));
  return { season, draftYear: season + 1, generatedAt: nowIso, games };
}
