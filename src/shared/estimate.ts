/**
 * "DK estimate": price a game DraftKings hasn't posted yet from the lines it has.
 *
 * Every team gets a rating r (log-odds scale) and there is one home-field term h, so
 *   P(home wins) = σ(r_home − r_away + h).
 * The ratings are fit by weighted least squares to the de-vigged DraftKings lines
 * (logit of the home probability), pulled toward a prior built from each team's
 * season point margin. Only ~30 lines exist at a time (about two per team), so
 * the prior keeps a team with one odd line from swinging too far.
 */
import { TEAMS } from './teams';
import type { Game } from './types';

export interface Ratings {
  r: Record<string, number>;
  h: number;
  /** Number of DraftKings lines the fit used. */
  n: number;
}

const logit = (p: number) => Math.log(p / (1 - p));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const clamp = (p: number) => Math.min(0.98, Math.max(0.02, p));

/** Weight of a line from `age` weeks before the newest one. */
const DECAY = 0.85;
/** Pull toward the point-margin prior. */
const LAMBDA = 1;
const MIN_LINES = 8;

interface Obs {
  home: string;
  away: string;
  y: number;
  w: number;
}

function observations(games: Game[]): Obs[] {
  const live = games.filter((g) => g.status !== 'final' && g.prob?.source === 'draftkings');
  const past = games.filter((g) => g.prob?.source !== 'draftkings' && g.closing?.source === 'draftkings');
  const newest = Math.max(0, ...live.map((g) => g.week), ...past.map((g) => g.week));
  return [
    ...live.map((g) => ({ home: g.home, away: g.away, y: logit(clamp(g.prob!.home)), w: 1 })),
    ...past.map((g) => ({ home: g.home, away: g.away, y: logit(clamp(g.closing!.home)), w: DECAY ** (newest - g.week) })),
  ];
}

/** Average point margin per final game, by team. */
function margins(games: Game[]): Record<string, number> {
  const sum: Record<string, number> = {};
  const n: Record<string, number> = {};
  for (const t of TEAMS) (sum[t.abbr] = 0), (n[t.abbr] = 0);
  for (const g of games) {
    if (g.status !== 'final' || g.homeScore == null || g.awayScore == null) continue;
    const d = g.homeScore - g.awayScore;
    sum[g.home] += d;
    sum[g.away] -= d;
    n[g.home]++;
    n[g.away]++;
  }
  const m: Record<string, number> = {};
  for (const t of TEAMS) m[t.abbr] = n[t.abbr] ? sum[t.abbr] / n[t.abbr] : 0;
  const mean = TEAMS.reduce((a, t) => a + m[t.abbr], 0) / TEAMS.length;
  for (const t of TEAMS) m[t.abbr] -= mean;
  return m;
}

/** Solve A x = b (Gaussian elimination with partial pivoting). */
export function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-12) throw new Error('singular system');
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}

export function fitRatings(games: Game[]): Ratings | null {
  const obs = observations(games);
  if (obs.length < MIN_LINES) return null;
  const m = margins(games);

  // Prior scale c and home field from a 2-parameter fit: y ≈ c·(m_home − m_away) + h.
  let sww = 0, swx = 0, swxx = 0, swy = 0, swxy = 0;
  for (const o of obs) {
    const x = m[o.home] - m[o.away];
    sww += o.w;
    swx += o.w * x;
    swxx += o.w * x * x;
    swy += o.w * o.y;
    swxy += o.w * x * o.y;
  }
  const det = sww * swxx - swx * swx;
  const c = Math.abs(det) > 1e-9 ? Math.max(0, (sww * swxy - swx * swy) / det) : 0;
  const prior: Record<string, number> = {};
  for (const t of TEAMS) prior[t.abbr] = c * m[t.abbr];

  // Ridge fit for 32 ratings + home field (index 32, unregularized).
  const idx = new Map(TEAMS.map((t, i) => [t.abbr, i]));
  const N = TEAMS.length + 1;
  const A = Array.from({ length: N }, () => new Array<number>(N).fill(0));
  const b = new Array<number>(N).fill(0);
  for (const o of obs) {
    const xs: [number, number][] = [[idx.get(o.home)!, 1], [idx.get(o.away)!, -1], [N - 1, 1]];
    for (const [i, xi] of xs) {
      b[i] += o.w * o.y * xi;
      for (const [j, xj] of xs) A[i][j] += o.w * xi * xj;
    }
  }
  for (const t of TEAMS) {
    const i = idx.get(t.abbr)!;
    A[i][i] += LAMBDA;
    b[i] += LAMBDA * prior[t.abbr];
  }
  const x = solve(A, b);
  return { r: Object.fromEntries(TEAMS.map((t, i) => [t.abbr, x[i]])), h: x[N - 1], n: obs.length };
}

export const estimateHome = (R: Ratings, home: string, away: string) => sigmoid(R.r[home] - R.r[away] + R.h);

/**
 * Fill unplayed games that have neither a DraftKings line nor an ESPN FPI number.
 * Returns new game objects; DraftKings and FPI probabilities are never replaced.
 */
export function applyEstimates(games: Game[]): { games: Game[]; ratings: Ratings | null } {
  const ratings = fitRatings(games);
  if (!ratings) return { games, ratings };
  return {
    ratings,
    games: games.map((g) =>
      g.status !== 'final' && (!g.prob || g.prob.source === 'none')
        ? { ...g, prob: { home: estimateHome(ratings, g.home, g.away), source: 'dk_estimate', basedOn: ratings.n, updatedAt: g.prob?.updatedAt ?? '' } }
        : g,
    ),
  };
}
