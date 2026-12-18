/**
 * NFL tiebreaking procedures (division and wild card), used for playoff
 * qualification, seeding and — inverted — the draft order.
 * https://operations.nfl.com/the-rules/nfl-tiebreaking-procedures/
 *
 * Steps that need scores (points rankings, net points) use real final scores
 * only; projected games have none. Net touchdowns are not available, so a
 * deterministic "coin toss" ends the procedure.
 */
import { gamesIn, pct, type Season } from './standings';
import { TEAM, TEAMS } from './teams';

export interface TbPick {
  team: string;
  /** The step that separated this team from the rest, '' when there was no tie. */
  step: string;
}

/** Scores for each team in the group (higher wins), or null when the step doesn't apply. */
type StepFn = (s: Season, group: string[]) => number[] | null;
interface Step {
  name: string;
  fn: StepFn;
}

const EPS = 1e-9;

const h2hAll: Step = {
  name: 'head-to-head',
  fn: (s, g) => g.map((t) => pct(s.vs(t, g.filter((x) => x !== t)))),
};

/** Two clubs from different divisions: only if they played. */
const h2hIfPlayed: Step = {
  name: 'head-to-head',
  fn: (s, g) => {
    const recs = g.map((t) => s.vs(t, g.filter((x) => x !== t)));
    return recs.every((r) => gamesIn(r) > 0) ? recs.map(pct) : null;
  },
};

/** Three or more clubs from different divisions: only a sweep counts (beat each other club, or lost to each). */
const h2hSweep: Step = {
  name: 'head-to-head sweep',
  fn: (s, g) =>
    g.map((t) => {
      const others = g.filter((x) => x !== t);
      const each = others.map((o) => s.vs(t, [o]));
      if (each.some((r) => gamesIn(r) === 0)) return 0;
      if (each.every((r) => r.w > 0 && r.l === 0 && r.t === 0)) return 1;
      if (each.every((r) => r.l > 0 && r.w === 0 && r.t === 0)) return -1;
      return 0;
    }),
};

const divRec: Step = { name: 'division record', fn: (s, g) => g.map((t) => pct(s.divRecord(t))) };
const confRec: Step = { name: 'conference record', fn: (s, g) => g.map((t) => pct(s.confRecord(t))) };

const common = (min: number): Step => ({
  name: 'common games',
  fn: (s, g) => {
    const opps = s.commonOpponents(g);
    const recs = g.map((t) => s.vs(t, opps));
    if (recs.some((r) => gamesIn(r) < min || gamesIn(r) === 0)) return null;
    return recs.map(pct);
  },
});

const sov: Step = { name: 'strength of victory', fn: (s, g) => g.map((t) => s.sov(t)) };
const sos: Step = { name: 'strength of schedule', fn: (s, g) => g.map((t) => s.sos(t)) };

const confPointsRank: Step = {
  name: 'conference points ranking',
  fn: (s, g) => g.map((t) => -s.combinedPointsRank(t, TEAMS.filter((x) => x.conf === TEAM[t].conf).map((x) => x.abbr))),
};
const leaguePointsRank: Step = {
  name: 'league points ranking',
  fn: (s, g) => g.map((t) => -s.combinedPointsRank(t, TEAMS.map((x) => x.abbr))),
};
const netCommon: Step = {
  name: 'net points in common games',
  fn: (s, g) => {
    const opps = new Set(s.commonOpponents(g));
    return g.map((t) => {
      const p = s.points(t, (o) => opps.has(o));
      return p.pf - p.pa;
    });
  },
};
const netAll: Step = {
  name: 'net points',
  fn: (s, g) =>
    g.map((t) => {
      const p = s.points(t);
      return p.pf - p.pa;
    }),
};

const DIVISION_STEPS = [h2hAll, divRec, common(0), confRec, sov, sos, confPointsRank, leaguePointsRank, netCommon, netAll];
const WILDCARD_2 = [h2hIfPlayed, confRec, common(4), sov, sos, confPointsRank, leaguePointsRank, netCommon, netAll];
const WILDCARD_N = [h2hSweep, confRec, common(4), sov, sos, confPointsRank, leaguePointsRank, netCommon, netAll];

/** Deterministic stand-in for a coin toss. */
export function coinToss(group: string[]): string {
  const h = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return [...group].sort((a, b) => h(a) - h(b))[0];
}

const groupBy = <T, K>(xs: T[], key: (x: T) => K) => {
  const m = new Map<K, T[]>();
  for (const x of xs) {
    const k = key(x);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(x);
  }
  return m;
};

export type TbKind = 'division' | 'conference';

/**
 * Among teams tied on winning percentage, return the one that wins the
 * tiebreaker. Whenever a step separates some (but not all) clubs, the
 * remaining clubs start over at step 1, as the NFL rules require.
 */
export function pickBest(s: Season, group: string[], kind: TbKind): TbPick {
  if (group.length === 1) return { team: group[0], step: '' };
  if (kind === 'conference') {
    const divs = groupBy(group, (t) => TEAM[t].div);
    if (divs.size === 1) return pickBest(s, group, 'division');
    if ([...divs.values()].some((d) => d.length > 1)) {
      // Wild card, 3+ clubs: first keep only the top club from each division.
      const reduced = [...divs.values()].map((d) => pickBest(s, d, 'division').team);
      return pickBest(s, reduced, 'conference');
    }
  }
  const steps = kind === 'division' ? DIVISION_STEPS : group.length === 2 ? WILDCARD_2 : WILDCARD_N;
  for (const step of steps) {
    const scores = step.fn(s, group);
    if (!scores) continue;
    const best = Math.max(...scores);
    const survivors = group.filter((_, i) => scores[i] > best - EPS);
    if (survivors.length === 1) return { team: survivors[0], step: step.name };
    if (survivors.length < group.length) return pickBest(s, survivors, kind);
  }
  return { team: coinToss(group), step: 'coin toss' };
}

/** Order teams best-first by winning percentage, breaking ties with the given procedure. */
export function rankTeams(s: Season, teams: string[], kind: TbKind): TbPick[] {
  const byPct = groupBy(teams, (t) => Math.round(s.pct(t) * 1e6));
  const out: TbPick[] = [];
  for (const key of [...byPct.keys()].sort((a, b) => b - a)) {
    let tied = byPct.get(key)!;
    while (tied.length) {
      const p = pickBest(s, tied, kind);
      out.push(p);
      tied = tied.filter((t) => t !== p.team);
    }
  }
  return out;
}
