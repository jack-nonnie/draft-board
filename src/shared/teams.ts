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

/** Primary and alternate colors, as ESPN publishes them. */
export const COLORS: Record<string, [string, string]> = {
  ARI: ['a40227', 'ffffff'], ATL: ['a71930', '000000'], BAL: ['29126f', '000000'], BUF: ['00338d', 'd50a0a'],
  CAR: ['0085ca', '000000'], CHI: ['0b1c3a', 'e64100'], CIN: ['fb4f14', '000000'], CLE: ['472a08', 'ff3c00'],
  DAL: ['002a5c', 'b0b7bc'], DEN: ['0a2343', 'fc4c02'], DET: ['0076b6', 'bbbbbb'], GB: ['204e32', 'ffb612'],
  HOU: ['021018', 'eb0028'], IND: ['003b75', 'ffffff'], JAX: ['007487', 'd7a22a'], KC: ['e31837', 'ffb612'],
  LV: ['000000', 'a5acaf'], LAC: ['0080c6', 'ffc20e'], LAR: ['003594', 'ffd100'], MIA: ['008e97', 'fc4c02'],
  MIN: ['4f2683', 'ffc62f'], NE: ['002a5c', 'c60c30'], NO: ['d3bc8d', '000000'], NYG: ['003c7f', 'c9243f'],
  NYJ: ['115740', 'ffffff'], PHI: ['06424d', '000000'], PIT: ['000000', 'ffb612'], SF: ['aa0000', 'b3995d'],
  SEA: ['002a5c', '69be28'], TB: ['bd1c36', '3e3a35'], TEN: ['4495d2', '001532'], WSH: ['5a1414', 'ffb612'],
};

const luminance = (hex: string) => {
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const lighten = (hex: string, amt: number) =>
  [0, 2, 4]
    .map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) + (255 - parseInt(hex.slice(i, i + 2), 16)) * amt))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');

/**
 * A team color that reads on a dark background: the primary if it's bright enough,
 * else the alternate (unless it's white/black/grey), else a lightened primary.
 */
export function vividColor(abbr: string): string {
  const [primary, alt] = COLORS[abbr] ?? ['888888', '888888'];
  const ok = (h: string) => luminance(h) > 0.045 && luminance(h) < 0.75;
  const neutral = (h: string) => {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return Math.max(r, g, b) - Math.min(r, g, b) < 24;
  };
  if (ok(primary)) return `#${primary}`;
  if (ok(alt) && !neutral(alt)) return `#${alt}`;
  if (ok(alt)) return `#${alt}`;
  return `#${lighten(primary, 0.35)}`;
}

/** "Miami Dolphins" → "Dolphins". */
export const nickname = (abbr: string) => TEAM[abbr]?.name.split(' ').slice(-1)[0] ?? abbr;

export const logoUrl = (abbr: string): string =>
  `https://a.espncdn.com/i/teamlogos/nfl/500/${abbr.toLowerCase()}.png`;
