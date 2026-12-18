import type { Game, Snapshot, SnapshotMeta } from '../shared/types';
import { fetchPredictor, fetchSummaryPredictor, fetchWeek } from './sources/espn';

export const WEEKS = 18;
/**
 * Workers free plan allows 50 subrequests per invocation:
 * 18 scoreboards + this many predictor calls (both endpoints together) + KV.
 */
export const MAX_PREDICTOR_CALLS = 25;

type Fetcher = (eventId: string) => Promise<number | undefined>;

/**
 * Fetch ESPN FPI for queued games within the call budget. Uses the core predictor
 * endpoint until it fails once, then switches to the game-summary endpoint.
 */
export async function fillPredictions(
  queue: Game[],
  nowIso: string,
  core: Fetcher = fetchPredictor,
  summary: Fetcher = fetchSummaryPredictor,
): Promise<SnapshotMeta> {
  const meta: SnapshotMeta = { predictorTried: 0, predictorOk: 0, predictorEndpoint: 'core', errors: [] };
  const note = (where: string, e: unknown) => {
    if (meta.errors.length < 3) meta.errors.push(`${where}: ${e instanceof Error ? e.message : String(e)}`);
  };
  let budget = MAX_PREDICTOR_CALLS;
  for (const g of queue) {
    let p: number | undefined;
    if (meta.predictorEndpoint === 'core' && budget > 0) {
      budget--;
      meta.predictorTried++;
      try {
        p = await core(g.id);
      } catch (e) {
        note('core', e);
        meta.predictorEndpoint = 'summary';
      }
    }
    if (p == null && meta.predictorEndpoint === 'summary' && budget > 0) {
      budget--;
      meta.predictorTried++;
      try {
        p = await summary(g.id);
      } catch (e) {
        note('summary', e);
      }
    }
    if (p != null) {
      g.prob = { home: p, source: 'espn_fpi', updatedAt: nowIso };
      meta.predictorOk++;
    }
    if (budget <= 0) break;
  }
  return meta;
}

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

/**
 * Copy forward what this run can't re-fetch:
 * - FPI numbers for unpriced games (refreshed a few at a time),
 * - the last DraftKings line of games that have started, since ESPN drops odds then.
 */
export function carryOver(games: Game[], prevGames: Game[]): void {
  const old = new Map(prevGames.map((g) => [g.id, g]));
  for (const g of games) {
    const o = old.get(g.id);
    if (!g.prob && g.status !== 'final' && o?.prob?.source === 'espn_fpi') g.prob = o.prob;
    const lastDk = o?.prob?.source === 'draftkings' ? o.prob : o?.closing;
    if (g.prob?.source !== 'draftkings' && lastDk) g.closing = lastDk;
  }
}

export async function buildSnapshot(season: number, prev: Snapshot | null, now = new Date()): Promise<Snapshot> {
  const nowIso = now.toISOString();
  const weeks = await Promise.all(Array.from({ length: WEEKS }, (_, i) => fetchWeek(season, i + 1, nowIso)));
  const games = weeks.flat();
  if (games.length < 250) throw new Error(`Only ${games.length} games returned; keeping the previous snapshot`);

  carryOver(games, prev?.season === season ? prev.games : []);

  const meta = await fillPredictions(predictorQueue(games), nowIso);
  for (const g of games) if (!g.prob && g.status !== 'final') g.prob = { home: 0.5, source: 'none', updatedAt: nowIso };

  games.sort((a, b) => a.week - b.week || Date.parse(a.kickoff) - Date.parse(b.kickoff));
  return { season, draftYear: season + 1, generatedAt: nowIso, games, meta };
}
