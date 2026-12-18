import type { Conf, Team } from './types';

const raw: [string, string, string, string][] = [
  // abbr, espnId, name, division
  ['BUF', '2', 'Buffalo Bills', 'AFC East'],
  ['MIA', '15', 'Miami Dolphins', 'AFC East'],
  ['NE', '17', 'New England Patriots', 'AFC East'],
  ['NYJ', '20', 'New York Jets', 'AFC East'],
  ['BAL', '33', 'Baltimore Ravens', 'AFC North'],
  ['CIN', '4', 'Cincinnati Bengals', 'AFC North'],
  ['CLE', '5', 'Cleveland Browns', 'AFC North'],
  ['PIT', '23', 'Pittsburgh Steelers', 'AFC North'],
  ['HOU', '34', 'Houston Texans', 'AFC South'],
  ['IND', '11', 'Indianapolis Colts', 'AFC South'],
  ['JAX', '30', 'Jacksonville Jaguars', 'AFC South'],
  ['TEN', '10', 'Tennessee Titans', 'AFC South'],
  ['DEN', '7', 'Denver Broncos', 'AFC West'],
  ['KC', '12', 'Kansas City Chiefs', 'AFC West'],
  ['LV', '13', 'Las Vegas Raiders', 'AFC West'],
  ['LAC', '24', 'Los Angeles Chargers', 'AFC West'],
  ['DAL', '6', 'Dallas Cowboys', 'NFC East'],
  ['NYG', '19', 'New York Giants', 'NFC East'],
  ['PHI', '21', 'Philadelphia Eagles', 'NFC East'],
  ['WSH', '28', 'Washington Commanders', 'NFC East'],
  ['CHI', '3', 'Chicago Bears', 'NFC North'],
  ['DET', '8', 'Detroit Lions', 'NFC North'],
  ['GB', '9', 'Green Bay Packers', 'NFC North'],
  ['MIN', '16', 'Minnesota Vikings', 'NFC North'],
  ['ATL', '1', 'Atlanta Falcons', 'NFC South'],
  ['CAR', '29', 'Carolina Panthers', 'NFC South'],
  ['NO', '18', 'New Orleans Saints', 'NFC South'],
  ['TB', '27', 'Tampa Bay Buccaneers', 'NFC South'],
  ['ARI', '22', 'Arizona Cardinals', 'NFC West'],
  ['LAR', '14', 'Los Angeles Rams', 'NFC West'],
  ['SF', '25', 'San Francisco 49ers', 'NFC West'],
  ['SEA', '26', 'Seattle Seahawks', 'NFC West'],
];

export const TEAMS: Team[] = raw.map(([abbr, espnId, name, div]) => ({
  abbr,
  espnId,
  name,
  div,
  conf: div.slice(0, 3) as Conf,
}));

export const TEAM: Record<string, Team> = Object.fromEntries(TEAMS.map((t) => [t.abbr, t]));
export const TEAM_BY_ESPN_ID: Record<string, Team> = Object.fromEntries(TEAMS.map((t) => [t.espnId, t]));

/** Other spellings seen in feeds, mapped to our abbreviation. */
const ALIASES: Record<string, string> = { WAS: 'WSH', JAC: 'JAX', LA: 'LAR', OAK: 'LV', SD: 'LAC' };
export const normAbbr = (a: string): string => ALIASES[a] ?? a;

export const logoUrl = (abbr: string): string =>
  `https://a.espncdn.com/i/teamlogos/nfl/500/${abbr.toLowerCase()}.png`;
