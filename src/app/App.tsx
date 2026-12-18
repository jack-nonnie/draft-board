import { useEffect, useMemo, useState } from 'react';
import { computeDraft, type Bucket, type DraftResult, type DraftSlot } from '../shared/draftOrder';
import { favoriteOutcome, fmtRec, resolveGames, Season, type Overrides } from '../shared/standings';
import { logoUrl, TEAM } from '../shared/teams';
import type { Game, Outcome, ProbSource, Snapshot } from '../shared/types';
import pickOwners from '../../data/pick-owners-2027.json';
import { loadOverrides, saveOverrides } from './overrides';
import { applyEstimates } from '../shared/estimate';

/** Team logo from ESPN's CDN; hides itself if it can't load. */
function Logo({ abbr, size }: { abbr: string; size: number }) {
  return (
    <img
      src={logoUrl(abbr)}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
    />
  );
}

type View = 'board' | 'weeks';
type Mode = 'projected' | 'current';

const OWNER: Record<string, { owner: string; note?: string }> = Object.fromEntries(
  (pickOwners.round1 as { originalTeam: string; owner: string; note?: string }[]).map((p) => [p.originalTeam, p]),
);

const BUCKET_LABEL: Record<Bucket, string> = {
  'non-playoff': '',
  'wild-card': 'Out in wild card',
  divisional: 'Out in divisional',
  conference: 'Out in conf. title',
  'super-bowl-loser': 'Loses Super Bowl',
  champion: 'Wins Super Bowl',
};

const SOURCE: Record<ProbSource, { label: string; title: string }> = {
  draftkings: { label: 'DK', title: 'DraftKings moneyline, vig removed' },
  espn_fpi: { label: 'FPI', title: 'ESPN Football Power Index matchup predictor (no DraftKings line yet)' },
  dk_estimate: {
    label: 'DK est.',
    title: 'No DraftKings line or ESPN prediction yet: estimated from team ratings fit to DraftKings\' current lines',
  },
  none: { label: '—', title: 'No line or prediction yet: treated as 50/50' },
};

const pct = (p: number) => `${Math.round(p * 100)}%`;
const fmtSos = (x: number) => x.toFixed(3).replace(/^0/, '');
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function App() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Overrides>({});
  const [view, setView] = useState<View>('board');
  const [mode, setMode] = useState<Mode>('projected');
  const [open, setOpen] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/snapshot')
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error ?? r.statusText);
        return body as Snapshot;
      })
      .then((s) => {
        // Games with neither a DraftKings line nor an FPI number get the DK estimate.
        setSnap({ ...s, games: applyEstimates(s.games).games });
        setOverrides(loadOverrides(s.season));
      })
      .catch((e) => setError(String(e.message ?? e)));
  }, []);

  const calc = useMemo(() => {
    if (!snap) return null;
    const live = new Set(snap.games.filter((g) => g.status !== 'final').map((g) => g.id));
    const valid = Object.fromEntries(Object.entries(overrides).filter(([id]) => live.has(id)));
    const proj = new Season(snap.games, resolveGames(snap.games, valid, 'projected'));
    const cur = new Season(snap.games, resolveGames(snap.games, {}, 'current'));
    return { proj, cur, projDraft: computeDraft(proj), curDraft: computeDraft(cur), valid };
  }, [snap, overrides]);

  if (error) return <div className="page"><p className="error">Couldn't load games: {error}</p></div>;
  if (!snap || !calc) return <div className="page"><p className="muted">Loading…</p></div>;

  const update = (next: Overrides) => {
    setOverrides(next);
    saveOverrides(snap.season, next);
  };
  /** Picking the favorite clears the override, so the game keeps following the odds. */
  const setPick = (g: Game, o: Outcome) => {
    const next = { ...overrides };
    if (o === favoriteOutcome(g)) delete next[g.id];
    else next[g.id] = o;
    update(next);
  };
  const outcomeOf = (g: Game): Outcome => calc.valid[g.id] ?? favoriteOutcome(g);
  const changed = Object.keys(calc.valid).length;

  const draft = mode === 'projected' ? calc.projDraft : calc.curDraft;
  const curPick = new Map(calc.curDraft.picks.map((p) => [p.team, p.pick]));
  const remaining = snap.games.filter((g) => g.status !== 'final');

  const share = async () => {
    await navigator.clipboard?.writeText(location.href).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="page">
      <header className="top">
        <div>
          <h1>{snap.draftYear} NFL Draft Board</h1>
          <p className="muted">
            Projected from the rest of the {snap.season} season · {remaining.length} games left · odds updated{' '}
            {fmtDate(snap.generatedAt)}
          </p>
        </div>
        <div className="controls">
          <div className="seg" role="tablist" aria-label="Order">
            <button className={mode === 'projected' ? 'on' : ''} onClick={() => setMode('projected')}>Projected</button>
            <button className={mode === 'current' ? 'on' : ''} onClick={() => setMode('current')}>Current standings</button>
          </div>
          <button onClick={() => update({})} disabled={!changed} title="Go back to the favorite in every game">
            Reset picks{changed ? ` (${changed})` : ''}
          </button>
          <button onClick={share}>{copied ? 'Link copied' : 'Share'}</button>
        </div>
      </header>

      <nav className="tabs">
        <button className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}>Draft order</button>
        <button className={view === 'weeks' ? 'on' : ''} onClick={() => setView('weeks')}>Games by week</button>
      </nav>

      {view === 'board' ? (
        <Board
          draft={draft}
          current={calc.cur}
          mode={mode}
          curPick={curPick}
          open={open}
          setOpen={setOpen}
          games={remaining}
          outcomeOf={outcomeOf}
          setPick={setPick}
          overrides={calc.valid}
        />
      ) : (
        <Weeks games={remaining} outcomeOf={outcomeOf} setPick={setPick} overrides={calc.valid} />
      )}

      <footer className="muted">
        <p>
          Each unplayed game is given to the favorite. With a DraftKings moneyline, the win chance is the line's implied
          probability with the bookmaker's edge removed (e.g. +200 / −250 → 33.3% and 71.4% → 31.8% / 68.2%). DraftKings only
          prices the next week or two. For later games the site uses ESPN's FPI matchup predictor; if ESPN has no number, it
          uses a DK estimate (DK est.): a rating for every team fit to DraftKings' current lines and each team's season
          point margin, used to price the matchup. A game shows 50/50 only if none of these exist. Click any result to change
          it.
        </p>
        <p>
          Picks 1–18 go to non-playoff teams, worst record first; ties by strength of schedule, then NFL division / conference
          tiebreakers. Picks 19–32 don't simulate the playoffs: each conference's playoff teams are assumed to go out in reverse
          order of record (3 + 3 in the wild-card round, 2 + 2 divisional, 1 + 1 conference title, then the Super Bowl).
        </p>
      </footer>
    </div>
  );
}

interface PickProps {
  outcomeOf: (g: Game) => Outcome;
  setPick: (g: Game, o: Outcome) => void;
  overrides: Overrides;
}

function Board(
  props: PickProps & {
    draft: DraftResult;
    current: Season;
    mode: Mode;
    curPick: Map<string, number>;
    open: string | null;
    setOpen: (t: string | null) => void;
    games: Game[];
  },
) {
  const { draft, current, mode, curPick, open, setOpen, games, outcomeOf, setPick, overrides } = props;
  return (
    <div className="board">
      <div className="row head">
        <span>Pick</span>
        <span>Team</span>
        <span>Record</span>
        <span className="hide-sm">SOS</span>
        <span className="hide-sm">Status</span>
        <span />
      </div>
      {draft.picks.map((p) => (
        <DraftRow
          outcomeOf={outcomeOf}
          setPick={setPick}
          overrides={overrides}
          key={p.team}
          slot={p}
          now={mode === 'projected' ? fmtRec(current.record(p.team)) : undefined}
          moved={mode === 'projected' ? curPick.get(p.team)! - p.pick : 0}
          isOpen={open === p.team}
          toggle={() => setOpen(open === p.team ? null : p.team)}
          games={games.filter((g) => g.home === p.team || g.away === p.team)}
        />
      ))}
    </div>
  );
}

function DraftRow(
  props: PickProps & { slot: DraftSlot; now?: string; moved: number; isOpen: boolean; toggle: () => void; games: Game[] },
) {
  const { slot, now, moved, isOpen, toggle, games } = props;
  const t = TEAM[slot.team];
  const owner = OWNER[slot.team];
  const status = slot.seed
    ? `${t.conf} #${slot.seed}${BUCKET_LABEL[slot.bucket] ? ` · ${BUCKET_LABEL[slot.bucket]}` : ''}`
    : '';
  const left = games.length;
  return (
    <div className={`pick ${isOpen ? 'open' : ''} ${slot.pick === 19 ? 'playoff-start' : ''}`}>
      <button className="row" onClick={toggle} aria-expanded={isOpen}>
        <span className="num">{slot.pick}</span>
        <span className="team">
          <Logo abbr={t.abbr} size={28} />
          <span>
            <strong>{t.name}</strong>
            {owner && <small className="owner">Pick owned by {TEAM[owner.owner]?.name ?? owner.owner}</small>}
            {slot.tiebreak && <small className="muted"> Tiebreak: {slot.tiebreak}</small>}
          </span>
        </span>
        <span className="rec">
          <span>
            {fmtRec(slot.record)}
            {now && now !== fmtRec(slot.record) && <small className="muted now">now {now}</small>}
          </span>
          {moved !== 0 && (
            <small className={moved > 0 ? 'down' : 'up'} title="Change from the current-standings order">
              {moved > 0 ? `▼${moved}` : `▲${-moved}`}
            </small>
          )}
        </span>
        <span className="hide-sm">{fmtSos(slot.sos)}</span>
        <span className="hide-sm status">{status}</span>
        <span className="chev muted">{left ? `${left} left ${isOpen ? '▴' : '▾'}` : 'done'}</span>
      </button>
      {isOpen && (
        <div className="games">
          {left === 0 && <p className="muted">No games left.</p>}
          {games.map((g) => (
            <TeamGame key={g.id} team={slot.team} g={g} {...props} />
          ))}
        </div>
      )}
    </div>
  );
}

function SourceBadge({ g }: { g: Game }) {
  const src = g.prob?.source ?? 'none';
  const s = SOURCE[src];
  const extra =
    src === 'draftkings' && g.prob?.homeML != null
      ? ` (home ${fmtML(g.prob.homeML)}, away ${fmtML(g.prob.awayML!)})`
      : src === 'dk_estimate' && g.prob?.basedOn
        ? ` (${g.prob.basedOn} lines)`
        : '';
  return <span className={`badge ${src}`} title={s.title + extra}>{s.label}</span>;
}
const fmtML = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/** One remaining game, from one team's point of view: Win / Loss / Tie. */
function TeamGame({ team, g, outcomeOf, setPick, overrides }: PickProps & { team: string; g: Game }) {
  const isHome = g.home === team;
  const opp = isHome ? g.away : g.home;
  const p = g.prob ? (isHome ? g.prob.home : 1 - g.prob.home) : 0.5;
  const mine: Outcome = isHome ? 'home' : 'away';
  const theirs: Outcome = isHome ? 'away' : 'home';
  const cur = outcomeOf(g);
  const edited = g.id in overrides;
  return (
    <div className="tg">
      <span className="muted wk">Wk {g.week}</span>
      <span className="opp">
        {isHome ? 'vs' : '@'} <Logo abbr={opp} size={20} /> {opp}
        {g.status === 'in_progress' && <span className="live">LIVE</span>}
      </span>
      <span className="bar" title={`${TEAM[team].name} win chance ${pct(p)}`}>
        <span style={{ width: pct(p) }} />
        <em>{pct(p)}</em>
      </span>
      <SourceBadge g={g} />
      <span className="wlt">
        <button className={cur === mine ? 'on w' : ''} onClick={() => setPick(g, mine)}>W</button>
        <button className={cur === theirs ? 'on l' : ''} onClick={() => setPick(g, theirs)}>L</button>
        <button className={cur === 'tie' ? 'on t' : ''} onClick={() => setPick(g, 'tie')}>T</button>
      </span>
      <span className="edited">{edited ? 'your pick' : ''}</span>
    </div>
  );
}

function Weeks({ games, outcomeOf, setPick, overrides }: PickProps & { games: Game[] }) {
  const weeks = [...new Set(games.map((g) => g.week))].sort((a, b) => a - b);
  return (
    <div className="weeks">
      {weeks.map((w) => (
        <section key={w}>
          <h2>Week {w}</h2>
          <div className="cards">
            {games.filter((g) => g.week === w).map((g) => (
              <GameCard key={g.id} g={g} outcome={outcomeOf(g)} edited={g.id in overrides} setPick={setPick} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function GameCard({ g, outcome, edited, setPick }: { g: Game; outcome: Outcome; edited: boolean; setPick: PickProps['setPick'] }) {
  const ph = g.prob?.home ?? 0.5;
  const side = (abbr: string, o: Outcome, p: number) => (
    <button className={`side ${outcome === o ? 'on' : ''}`} onClick={() => setPick(g, o)} title={`${TEAM[abbr].name} wins`}>
      <Logo abbr={abbr} size={28} />
      <span className="abbr">{abbr}</span>
      <span className="p">{pct(p)}</span>
    </button>
  );
  return (
    <div className={`card ${edited ? 'changed' : ''}`}>
      <div className="meta muted">
        <span>{fmtDate(g.kickoff)}</span>
        <SourceBadge g={g} />
      </div>
      <div className="sides">
        {side(g.away, 'away', 1 - ph)}
        <span className="at muted">@</span>
        {side(g.home, 'home', ph)}
      </div>
      <div className="meta">
        <button className={`tie ${outcome === 'tie' ? 'on' : ''}`} onClick={() => setPick(g, 'tie')}>Tie</button>
        {edited && <span className="edited">your pick</span>}
      </div>
    </div>
  );
}
