import { TEAM, TEAMS } from './teams';
import type { Game, Outcome } from './types';

/** A game whose result is known or assumed. */
export interface ResolvedGame {
  id: string;
  week: number;
  home: string;
  away: string;
  outcome: Outcome;
  /** True when the result actually happened (scores are real). */
  final: boolean;
  homeScore?: number;
  awayScore?: number;
}

export interface Rec {
  w: number;
  l: number;
  t: number;
}

export const emptyRec = (): Rec => ({ w: 0, l: 0, t: 0 });
export const gamesIn = (r: Rec) => r.w + r.l + r.t;
export const pct = (r: Rec) => (gamesIn(r) ? (r.w + r.t / 2) / gamesIn(r) : 0);
export const fmtRec = (r: Rec) => (r.t ? `${r.w}-${r.l}-${r.t}` : `${r.w}-${r.l}`);

export type Overrides = Record<string, Outcome>;

/** The pick the app makes for an unplayed game: the favorite (home on a coin flip). */
export function favoriteOutcome(g: Game): Outcome {
  return (g.prob?.home ?? 0.5) >= 0.5 ? 'home' : 'away';
}

/**
 * Turn the schedule into results.
 * - 'projected': finals as played; every other game from the user's override, else the favorite.
 * - 'current': finals only (today's standings).
 */
export function resolveGames(games: Game[], overrides: Overrides, mode: 'projected' | 'current'): ResolvedGame[] {
  const out: ResolvedGame[] = [];
  for (const g of games) {
    if (g.status === 'final' && g.homeScore != null && g.awayScore != null) {
      const outcome: Outcome = g.homeScore > g.awayScore ? 'home' : g.homeScore < g.awayScore ? 'away' : 'tie';
      out.push({ id: g.id, week: g.week, home: g.home, away: g.away, outcome, final: true, homeScore: g.homeScore, awayScore: g.awayScore });
    } else if (mode === 'projected') {
      out.push({ id: g.id, week: g.week, home: g.home, away: g.away, outcome: overrides[g.id] ?? favoriteOutcome(g), final: false });
    }
  }
  return out;
}

interface TeamGame {
  opp: string;
  res: 'W' | 'L' | 'T';
  final: boolean;
  pf?: number;
  pa?: number;
}

const addRes = (r: Rec, res: 'W' | 'L' | 'T') => {
  if (res === 'W') r.w++;
  else if (res === 'L') r.l++;
  else r.t++;
};

/** Standings math for one set of results. Everything the tiebreakers need. */
export class Season {
  readonly byTeam = new Map<string, TeamGame[]>();
  /** Every scheduled opponent (counted once per game), whether or not the game is resolved. Used for SOS. */
  readonly schedule = new Map<string, string[]>();
  private recCache = new Map<string, Rec>();

  constructor(schedule: Pick<Game, 'home' | 'away'>[], results: ResolvedGame[]) {
    for (const t of TEAMS) {
      this.byTeam.set(t.abbr, []);
      this.schedule.set(t.abbr, []);
    }
    for (const g of schedule) {
      this.schedule.get(g.home)!.push(g.away);
      this.schedule.get(g.away)!.push(g.home);
    }
    for (const g of results) {
      const hRes = g.outcome === 'home' ? 'W' : g.outcome === 'away' ? 'L' : 'T';
      const aRes = g.outcome === 'away' ? 'W' : g.outcome === 'home' ? 'L' : 'T';
      this.byTeam.get(g.home)!.push({ opp: g.away, res: hRes, final: g.final, pf: g.homeScore, pa: g.awayScore });
      this.byTeam.get(g.away)!.push({ opp: g.home, res: aRes, final: g.final, pf: g.awayScore, pa: g.homeScore });
    }
  }

  record(team: string): Rec {
    let r = this.recCache.get(team);
    if (!r) {
      r = emptyRec();
      for (const g of this.byTeam.get(team)!) addRes(r, g.res);
      this.recCache.set(team, r);
    }
    return r;
  }

  pct(team: string) {
    return pct(this.record(team));
  }

  recordWhere(team: string, pred: (opp: string) => boolean): Rec {
    const r = emptyRec();
    for (const g of this.byTeam.get(team)!) if (pred(g.opp)) addRes(r, g.res);
    return r;
  }

  vs(team: string, opps: string[]): Rec {
    const set = new Set(opps);
    return this.recordWhere(team, (o) => set.has(o));
  }

  divRecord(team: string) {
    return this.recordWhere(team, (o) => TEAM[o].div === TEAM[team].div);
  }

  confRecord(team: string) {
    return this.recordWhere(team, (o) => TEAM[o].conf === TEAM[team].conf);
  }

  /** Opponents every team in the group has played (resolved games), excluding the group itself. */
  commonOpponents(group: string[]): string[] {
    const sets = group.map((t) => new Set(this.byTeam.get(t)!.map((g) => g.opp)));
    const inGroup = new Set(group);
    return [...sets[0]].filter((o) => !inGroup.has(o) && sets.every((s) => s.has(o)));
  }

  /** Combined record of a list of teams (with repeats). */
  combined(teams: string[]): Rec {
    const r = emptyRec();
    for (const t of teams) {
      const x = this.record(t);
      r.w += x.w;
      r.l += x.l;
      r.t += x.t;
    }
    return r;
  }

  /** Strength of schedule: combined winning % of every scheduled opponent. */
  sos(team: string): number {
    return pct(this.combined(this.schedule.get(team)!));
  }

  /** Strength of victory: combined winning % of the teams it beat. */
  sov(team: string): number {
    return pct(this.combined(this.byTeam.get(team)!.filter((g) => g.res === 'W').map((g) => g.opp)));
  }

  /** Points for/against in real (final) games only. */
  points(team: string, pred: (opp: string) => boolean = () => true): { pf: number; pa: number } {
    let pf = 0;
    let pa = 0;
    for (const g of this.byTeam.get(team)!) {
      if (g.final && pred(g.opp)) {
        pf += g.pf ?? 0;
        pa += g.pa ?? 0;
      }
    }
    return { pf, pa };
  }

  /** 1-based rank of `team` among `pool` for points scored (high best) plus points allowed (low best). */
  combinedPointsRank(team: string, pool: string[]): number {
    const pts = new Map(pool.map((t) => [t, this.points(t)]));
    const rank = (key: 'pf' | 'pa', better: (a: number, b: number) => boolean) => {
      const mine = pts.get(team)![key];
      return 1 + pool.filter((t) => better(pts.get(t)![key], mine)).length;
    };
    return rank('pf', (a, b) => a > b) + rank('pa', (a, b) => a < b);
  }
}
