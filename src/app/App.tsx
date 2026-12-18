import { useEffect, useMemo, useState } from 'react';
import { computeDraft } from '../shared/draftOrder';
import { applyEstimates } from '../shared/estimate';
import { favoriteOutcome, resolveGames, Season, type Overrides } from '../shared/standings';
import type { Game, Outcome, ProbSource, Snapshot } from '../shared/types';
import pickOwners from '../../data/pick-owners-2027.json';
import { Board } from './components/Board';
import { fmtUpdated, SOURCE } from './components/common';
import { Hero } from './components/Hero';
import { HowItWorks } from './components/HowItWorks';
import { Weeks } from './components/Weeks';
import { useSimulation } from './hooks/useSimulation';
import { loadOverrides, saveOverrides, shareUrl } from './overrides';

type View = 'board' | 'weeks';
type Mode = 'projected' | 'current';

const OWNER: Record<string, string> = Object.fromEntries(
  (pickOwners.round1 as { originalTeam: string; owner: string }[]).map((p) => [p.originalTeam, p.owner]),
);
const ownerOf = (team: string) => OWNER[team];
/** Stable empty scenario for the odds-only simulation. */
const NO_OVERRIDES: Overrides = Object.freeze({}) as Overrides;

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
    const valid: Overrides = Object.fromEntries(Object.entries(overrides).filter(([id]) => live.has(id)));
    const proj = new Season(snap.games, resolveGames(snap.games, valid, 'projected'));
    const cur = new Season(snap.games, resolveGames(snap.games, {}, 'current'));
    return { proj, cur, projDraft: computeDraft(proj), curDraft: computeDraft(cur), valid };
  }, [snap, overrides]);

  // Projected uses your picks; "season ended today" simulates from the odds alone.
  const mine = useSimulation(snap?.games ?? null, calc?.valid ?? NO_OVERRIDES);
  const base = useSimulation(snap?.games ?? null, NO_OVERRIDES);
  const { sim, done } = mode === 'projected' ? mine : base;

  if (error) return <Shell><p className="error">Couldn't load games: {error}</p></Shell>;
  if (!snap || !calc) return <Shell><Skeleton /></Shell>;

  const update = (next: Overrides) => {
    setOverrides(next);
    saveOverrides(snap.season, next);
  };
  /** Any click locks that result (favorites too); clicking your locked result again unlocks it. */
  const setPick = (g: Game, o: Outcome) => {
    const next = { ...overrides };
    if (next[g.id] === o) delete next[g.id];
    else next[g.id] = o;
    update(next);
  };
  const outcomeOf = (g: Game): Outcome => calc.valid[g.id] ?? favoriteOutcome(g);
  const changed = Object.keys(calc.valid).length;

  const draft = mode === 'projected' ? calc.projDraft : calc.curDraft;
  const curPick = new Map(calc.curDraft.picks.map((p) => [p.team, p.pick]));
  const remaining = snap.games.filter((g) => g.status !== 'final');
  const weeks = [...new Set(remaining.map((g) => g.week))].sort((a, b) => a - b);
  const sources = remaining.reduce<Partial<Record<ProbSource, number>>>((m, g) => {
    const s = g.prob?.source ?? 'none';
    m[s] = (m[s] ?? 0) + 1;
    return m;
  }, {});

  const openTeam = (team: string) => {
    setView('board');
    setOpen(team);
    requestAnimationFrame(() => document.getElementById(`team-${team}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };

  const share = async () => {
    // Built from your picks, so the link is right whatever the address bar shows.
    await navigator.clipboard?.writeText(shareUrl(calc.valid)).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <Shell
      right={
        <>
          <div className="seg" role="group" aria-label="Order">
            <button className={mode === 'projected' ? 'on' : ''} onClick={() => setMode('projected')} aria-pressed={mode === 'projected'}>
              Projected
            </button>
            <button className={mode === 'current' ? 'on' : ''} onClick={() => setMode('current')} aria-pressed={mode === 'current'}>
              <span className="lg">If the season ended today</span>
              <span className="sm">Today</span>
            </button>
          </div>
          <button className="ghost" onClick={share}>
            {copied ? 'Copied ✓' : (
              <>
                Share<span className="lg"> scenario</span>
              </>
            )}
          </button>
        </>
      }
    >
      <div className="title">
        <p className="eyebrow">{snap.draftYear} NFL Draft · first round</p>
        <h1>{mode === 'projected' ? 'Projected draft order' : 'Draft order if the season ended today'}</h1>
        <p className="lede">
          {mode === 'projected'
            ? `Every remaining ${snap.season} game goes to the betting favorite. Lock in any result and the order re-sorts instantly.`
            : "Today's standings: only games already played count. Pick odds simulate the rest of the season from the betting odds; your picks only change the Projected order."}
        </p>
      </div>

      <Hero picks={draft.picks} current={calc.cur} showNow={mode === 'projected'} sim={sim} owner={ownerOf} onOpen={openTeam} />

      <div className="stats">
        <div>
          <span className="k">{remaining.length}</span>
          <span className="l">games left · {weeks.length ? `weeks ${weeks[0]}–${weeks[weeks.length - 1]}` : 'season over'}</span>
        </div>
        <div>
          <span className="k src-mix">
            {(['draftkings', 'espn_fpi', 'dk_estimate', 'none'] as ProbSource[])
              .filter((s) => sources[s])
              .map((s) => (
                <span key={s} className={`src src-${s}`} title={SOURCE[s].title}>
                  <i />
                  {sources[s]} {SOURCE[s].label}
                </span>
              ))}
          </span>
          <span className="l">where the win chances come from</span>
        </div>
        <div>
          <span className="k">{fmtUpdated(snap.generatedAt)}</span>
          <span className="l">odds last updated</span>
        </div>
        <div className={changed ? 'mine' : ''}>
          <span className="k">
            {changed}
            {changed > 0 && (
              <button className="link" onClick={() => update({})}>
                reset
              </button>
            )}
          </span>
          <span className="l">{changed === 1 ? 'result you set' : 'results you set'}</span>
        </div>
        <div>
          <span className="k">{sim ? sim.n.toLocaleString() : '…'}</span>
          <span className="l">{done ? 'seasons simulated' : 'simulating seasons…'}</span>
        </div>
      </div>

      <nav className="tabs" aria-label="View">
        <button className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}>
          Draft order
        </button>
        <button className={view === 'weeks' ? 'on' : ''} onClick={() => setView('weeks')}>
          Games by week
        </button>
        <a
          className="tabs-help"
          href="#how"
          onClick={(e) => {
            // Scroll without replacing the #picks=… part of the address.
            e.preventDefault();
            document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' });
          }}
        >
          How it works
        </a>
      </nav>

      {view === 'board' ? (
        <Board
          draft={draft}
          current={calc.cur}
          showMoves={mode === 'projected'}
          showNow={mode === 'projected'}
          curPick={curPick}
          open={open}
          setOpen={setOpen}
          games={remaining}
          sim={sim}
          owner={ownerOf}
          outcomeOf={outcomeOf}
          setPick={setPick}
          overrides={calc.valid}
        />
      ) : (
        <Weeks games={remaining} outcomeOf={outcomeOf} setPick={setPick} overrides={calc.valid} />
      )}

      <HowItWorks />
      <footer className="foot">
        Odds from DraftKings via ESPN; predictions from ESPN FPI. Not affiliated with the NFL, ESPN or DraftKings. Team logos
        are trademarks of their teams.
      </footer>
    </Shell>
  );
}

function Shell({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <>
      <header className="bar">
        <div className="bar-in">
          <a className="brand" href="/">
            <Mark />
            <span>
              Draft<b>Board</b>
            </span>
          </a>
          <div className="bar-right">{right}</div>
        </div>
      </header>
      <main className="page">{children}</main>
    </>
  );
}

/** Brand mark: a football inside a draft card. */
function Mark() {
  return (
    <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden>
      <rect x="2" y="2" width="28" height="28" rx="7" fill="var(--gold)" />
      <ellipse cx="16" cy="16" rx="10" ry="6.2" transform="rotate(-35 16 16)" fill="#0b0f17" />
      <path d="M11.5 20.5l9-9M14 15.5l2 2M15.8 13.7l2 2M12.2 17.3l2 2" stroke="var(--gold)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function Skeleton() {
  return (
    <div className="skeleton" aria-label="Loading">
      <div className="sk sk-title" />
      <div className="sk sk-hero" />
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="sk sk-row" />
      ))}
    </div>
  );
}
