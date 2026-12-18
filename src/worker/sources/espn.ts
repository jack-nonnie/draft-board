/**
 * ESPN's public (unofficial, keyless) NFL endpoints.
 * See docs/data-sources.md for what was measured.
 */
import { devig, parseAmerican } from '../../shared/odds';
import { normAbbr, TEAM } from '../../shared/teams';
import type { Game, GameProb, GameStatus } from '../../shared/types';

const SITE = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl';
const CORE = 'https://sports.core.api.espn.com/v2/sports/football/leagues/nfl';

// Workers send no User-Agent by default; some ESPN hosts refuse requests without one.
const HEADERS = {
  accept: 'application/json',
  'accept-encoding': 'gzip',
  'user-agent': 'Mozilla/5.0 (compatible; draft-board/1.0)',
};

async function getJson(url: string): Promise<any> {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}${new URL(url).pathname}`);
  return res.json();
}

const statusOf = (name: string | undefined): GameStatus => {
  if (name === 'STATUS_FINAL') return 'final';
  if (!name || name === 'STATUS_SCHEDULED' || name === 'STATUS_POSTPONED' || name === 'STATUS_CANCELED') return 'scheduled';
  return 'in_progress';
};

/** DraftKings moneyline from an ESPN competition, de-vigged. "close" holds the current line until kickoff. */
export function draftKingsProb(competition: any, now: string): GameProb | undefined {
  const dk = (competition?.odds ?? []).find((o: any) => /draftkings/i.test(o?.provider?.name ?? ''));
  const ml = dk?.moneyline;
  if (!ml) return undefined;
  const pick = (side: any) => parseAmerican(side?.close?.odds) ?? parseAmerican(side?.current?.odds) ?? parseAmerican(side?.open?.odds);
  const homeML = pick(ml.home);
  const awayML = pick(ml.away);
  if (homeML == null || awayML == null) return undefined;
  return { home: devig(homeML, awayML).a, source: 'draftkings', homeML, awayML, updatedAt: now };
}

export function parseScoreboard(json: any, week: number, now: string): Game[] {
  const games: Game[] = [];
  for (const e of json?.events ?? []) {
    const c = e.competitions?.[0];
    const home = c?.competitors?.find((x: any) => x.homeAway === 'home');
    const away = c?.competitors?.find((x: any) => x.homeAway === 'away');
    if (!home || !away) continue;
    const h = normAbbr(home.team?.abbreviation);
    const a = normAbbr(away.team?.abbreviation);
    if (!TEAM[h] || !TEAM[a]) continue; // e.g. Pro Bowl
    const status = statusOf(c.status?.type?.name);
    const g: Game = { id: String(e.id), week, kickoff: e.date, home: h, away: a, status };
    if (status !== 'scheduled') {
      g.homeScore = Number(home.score ?? 0);
      g.awayScore = Number(away.score ?? 0);
    }
    if (status !== 'final') g.prob = draftKingsProb(c, now);
    games.push(g);
  }
  return games;
}

export async function fetchWeek(season: number, week: number, now: string): Promise<Game[]> {
  const json = await getJson(`${SITE}/scoreboard?seasontype=2&week=${week}&dates=${season}`);
  return parseScoreboard(json, week, now);
}

/** First regular-season kickoff of a season, if ESPN has the schedule. */
export async function fetchWeek1Kickoff(season: number): Promise<Date | undefined> {
  const games = await fetchWeek(season, 1, new Date().toISOString());
  const t = games.map((g) => Date.parse(g.kickoff)).filter(Number.isFinite);
  return t.length ? new Date(Math.min(...t)) : undefined;
}

/** ESPN FPI matchup predictor: home win probability with the tie chance removed. */
export function parsePredictor(json: any): number | undefined {
  const gp = (side: any) => side?.statistics?.find((s: any) => s.name === 'gameProjection')?.value;
  const h = Number(gp(json?.homeTeam));
  const a = Number(gp(json?.awayTeam));
  if (!Number.isFinite(h) || !Number.isFinite(a) || h + a <= 0) return undefined;
  return h / (h + a);
}

/** Core API predictor (small response). */
export async function fetchPredictor(eventId: string): Promise<number | undefined> {
  return parsePredictor(await getJson(`${CORE}/events/${eventId}/competitions/${eventId}/predictor`));
}

/** The game summary carries the same FPI numbers, as strings: predictor.homeTeam.gameProjection. */
export function parseSummaryPredictor(json: any): number | undefined {
  const h = Number(json?.predictor?.homeTeam?.gameProjection);
  const a = Number(json?.predictor?.awayTeam?.gameProjection);
  if (!Number.isFinite(h) || !Number.isFinite(a) || h + a <= 0) return undefined;
  return h / (h + a);
}

/** Fallback on the host the scoreboard already uses (~90 KB per game). */
export async function fetchSummaryPredictor(eventId: string): Promise<number | undefined> {
  return parseSummaryPredictor(await getJson(`${SITE}/summary?event=${eventId}`));
}
