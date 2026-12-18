export type Conf = 'AFC' | 'NFC';

export interface Team {
  abbr: string;
  espnId: string;
  name: string;
  conf: Conf;
  /** e.g. "AFC East" */
  div: string;
}

/** Where a game's win probability came from. */
export type ProbSource = 'draftkings' | 'espn_fpi' | 'none';

export interface GameProb {
  /** Probability (0–1) that the home team wins, ignoring ties. */
  home: number;
  source: ProbSource;
  /** American odds, present when source is draftkings. */
  homeML?: number;
  awayML?: number;
  updatedAt: string;
}

export type GameStatus = 'final' | 'in_progress' | 'scheduled';

export interface Game {
  id: string;
  week: number;
  kickoff: string;
  home: string;
  away: string;
  status: GameStatus;
  homeScore?: number;
  awayScore?: number;
  prob?: GameProb;
}

export type Outcome = 'home' | 'away' | 'tie';

export interface Snapshot {
  season: number;
  draftYear: number;
  generatedAt: string;
  games: Game[];
}

export interface PickOwner {
  originalTeam: string;
  owner: string;
  note?: string;
}
