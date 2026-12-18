/**
 * Playoff field and draft order from a set of results.
 *
 * Picks 1–18: the non-playoff teams, worst record first.
 * Picks 19–32: no playoff games are simulated. Each conference's 7 playoff
 * teams are ranked by regular-season record and assumed to go out in that
 * order, so every "round" has the same number of AFC and NFC teams:
 *   19–24 wild-card losers (3 + 3), 25–28 divisional losers (2 + 2),
 *   29–30 conference-championship losers (1 + 1), 31 Super Bowl loser, 32 champion.
 */
import { pct, type Rec, type Season } from './standings';
import { TEAM, TEAMS } from './teams';
import { pickBest, rankTeams, coinToss, type TbPick } from './tiebreakers';
import type { Conf } from './types';

export interface Seed {
  team: string;
  seed: number;
  divisionWinner: boolean;
  step: string;
}

export type Bucket = 'non-playoff' | 'wild-card' | 'divisional' | 'conference' | 'super-bowl-loser' | 'champion';

export interface DraftSlot {
  pick: number;
  team: string;
  record: Rec;
  sos: number;
  bucket: Bucket;
  seed?: number;
  /** How a tie with same-record teams was settled, if there was one. */
  tiebreak?: string;
}

export interface DraftResult {
  seeds: Record<Conf, Seed[]>;
  picks: DraftSlot[];
}

export function playoffSeeds(s: Season, conf: Conf): Seed[] {
  const teams = TEAMS.filter((t) => t.conf === conf);
  const divs = [...new Set(teams.map((t) => t.div))];
  const winners = divs.map((d) => rankTeams(s, teams.filter((t) => t.div === d).map((t) => t.abbr), 'division')[0].team);
  const seededWinners = rankTeams(s, winners, 'conference');
  const others = teams.map((t) => t.abbr).filter((t) => !winners.includes(t));
  const wildCards = rankTeams(s, others, 'conference').slice(0, 3);
  return [
    ...seededWinners.map((p, i) => ({ team: p.team, seed: i + 1, divisionWinner: true, step: p.step })),
    ...wildCards.map((p, i) => ({ team: p.team, seed: i + 5, divisionWinner: false, step: p.step })),
  ];
}

const sameRecord = (s: Season, a: string, b: string) => Math.abs(s.pct(a) - s.pct(b)) < 1e-9;

/**
 * Of teams with the same record, the one that picks first.
 * 1. Lowest strength of schedule.
 * 2. Same division: loser of the division tiebreaker. Same conference: loser of the wild-card tiebreaker.
 * 3. Different conferences (after narrowing each conference to its earliest pick):
 *    head-to-head, common games (min. 4), strength of victory — lower picks first — then coin toss.
 */
export function pickEarliest(s: Season, group: string[]): TbPick {
  if (group.length === 1) return { team: group[0], step: '' };

  const sosVals = group.map((t) => s.sos(t));
  const low = Math.min(...sosVals);
  const lowest = group.filter((_, i) => sosVals[i] < low + 1e-9);
  if (lowest.length === 1) return { team: lowest[0], step: 'strength of schedule' };
  if (lowest.length < group.length) return pickEarliest(s, lowest);

  const confs = new Set(group.map((t) => TEAM[t].conf));
  if (confs.size === 1) {
    const kind = new Set(group.map((t) => TEAM[t].div)).size === 1 ? 'division' : 'conference';
    const ranked: TbPick[] = [];
    let left = group;
    while (left.length) {
      const p = pickBest(s, left, kind);
      ranked.push(p);
      left = left.filter((t) => t !== p.team);
    }
    const last = ranked[ranked.length - 1];
    const decided = ranked[ranked.length - 2];
    return { team: last.team, step: `${kind} tiebreaker: ${decided.step || 'tie'}` };
  }

  const perConf = [...confs].map((c) => group.filter((t) => TEAM[t].conf === c));
  if (perConf.some((g) => g.length > 1)) {
    return pickEarliest(s, perConf.map((g) => pickEarliest(s, g).team));
  }

  // Two clubs, one from each conference.
  const lower = (name: string, vals: number[] | null): TbPick | null => {
    if (!vals) return null;
    const lo = Math.min(...vals);
    const w = group.filter((_, i) => vals[i] < lo + 1e-9);
    return w.length === 1 ? { team: w[0], step: name } : null;
  };
  const h2h = group.map((t) => s.vs(t, group.filter((x) => x !== t)));
  const opps = s.commonOpponents(group);
  const commonRecs = group.map((t) => s.vs(t, opps));
  return (
    lower('head-to-head', h2h.every((r) => r.w + r.l + r.t > 0) ? h2h.map(pct) : null) ??
    lower('common games', commonRecs.every((r) => r.w + r.l + r.t >= 4) ? commonRecs.map(pct) : null) ??
    lower('strength of victory', group.map((t) => s.sov(t))) ?? { team: coinToss(group), step: 'coin toss' }
  );
}

/** Order a set of teams for the draft: worst record first, ties by pickEarliest. */
function orderForDraft(s: Season, teams: string[]): TbPick[] {
  const sorted = [...teams].sort((a, b) => s.pct(a) - s.pct(b));
  const out: TbPick[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j < sorted.length && sameRecord(s, sorted[i], sorted[j])) j++;
    let tied = sorted.slice(i, j);
    while (tied.length) {
      const p = pickEarliest(s, tied);
      out.push(p);
      tied = tied.filter((t) => t !== p.team);
    }
    i = j;
  }
  return out;
}

export function computeDraft(s: Season): DraftResult {
  const seeds = { AFC: playoffSeeds(s, 'AFC'), NFC: playoffSeeds(s, 'NFC') };
  const seedOf = new Map([...seeds.AFC, ...seeds.NFC].map((x) => [x.team, x.seed]));
  const playoff = new Set(seedOf.keys());

  // Each conference's playoff teams, best record first.
  const confOrder = (c: Conf) => rankTeams(s, seeds[c].map((x) => x.team), 'conference').map((p) => p.team);
  const afc = confOrder('AFC');
  const nfc = confOrder('NFC');
  const take = (from: number, to: number) => [...afc.slice(from, to), ...nfc.slice(from, to)];

  const groups: [Bucket, string[]][] = [
    ['non-playoff', TEAMS.map((t) => t.abbr).filter((t) => !playoff.has(t))],
    ['wild-card', take(4, 7)],
    ['divisional', take(2, 4)],
    ['conference', take(1, 2)],
  ];

  const picks: DraftSlot[] = [];
  const push = (bucket: Bucket, p: TbPick) =>
    picks.push({
      pick: picks.length + 1,
      team: p.team,
      record: s.record(p.team),
      sos: s.sos(p.team),
      bucket,
      seed: seedOf.get(p.team),
      tiebreak: p.step || undefined,
    });

  for (const [bucket, teams] of groups) for (const p of orderForDraft(s, teams)) push(bucket, p);

  // Super Bowl: the conference's best teams meet; the better record wins.
  const [loser, champ] = orderForDraft(s, [afc[0], nfc[0]]);
  push('super-bowl-loser', loser);
  push('champion', champ);

  return { seeds, picks };
}
