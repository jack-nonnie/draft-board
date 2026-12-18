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
export type ProbSource = 'draftkings' | 'espn_fpi' | 'dk_estimate' | 'none';

export interface GameProb {
  /** Probability (0–1) that the home team wins, ignoring ties. */
  home: number;
  source: ProbSource;
  /** American odds, present when source is draftkings. */
  homeML?: number;
  awayML?: number;
  /** For dk_estimate: how many DraftKings lines the team ratings were fit from. */
  basedOn?: number;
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
  /** Last DraftKings line seen before the game started (ESPN drops odds once a game is under way). */
  closing?: GameProb;
}

export type Outcome = 'home' | 'away' | 'tie';

export interface Snapshot {
  season: number;
  draftYear: number;
  generatedAt: string;
  games: Game[];
  meta?: SnapshotMeta;
}

/** What the last refresh managed to fetch, so problems show up in /api/snapshot. */
export interface SnapshotMeta {
  predictorTried: number;
  predictorOk: number;
  predictorEndpoint: 'core' | 'summary';
  errors: string[];
}

export interface PickOwner {
  originalTeam: string;
  owner: string;
  note?: string;
}
