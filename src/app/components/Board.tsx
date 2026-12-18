import type { ReactElement } from 'react';
import type { DraftResult, DraftSlot } from '../../shared/draftOrder';
import { oddsTop, type SimResult } from '../../shared/simulate';
import { fmtRec, type Season } from '../../shared/standings';
import { nickname, TEAM } from '../../shared/teams';
import type { Game, Outcome } from '../../shared/types';
import { useFlip } from '../hooks/useFlip';
import { BUCKET, fmtDay, fmtKick, fmtSos, Logo, oddsPct, pct, SourceBadge, teamVars, type PickProps } from './common';

interface BoardProps extends PickProps {
  draft: DraftResult;
  current: Season;
  showMoves: boolean;
  showNow: boolean;
  curPick: Map<string, number>;
  open: string | null;
  setOpen: (t: string | null) => void;
  games: Game[];
  sim: SimResult | null;
  owner: (team: string) => string | undefined;
}

export function Board(props: BoardProps) {
  const { draft, current, showMoves, showNow, curPick, open, setOpen, games, sim, owner } = props;
  const flip = useFlip(draft.picks.map((p) => p.team).join());
  const rows: ReactElement[] = [];
  let lastGroup = '';
  for (const p of draft.picks) {
    const group = BUCKET[p.bucket];
    if (group.title !== lastGroup) {
      lastGroup = group.title;
      rows.push(
        <div className={`group ${p.bucket === 'non-playoff' ? '' : 'playoff'}`} key={`g-${group.title}`}>
          <span>{group.title}</span>
          <small>{group.range}</small>
        </div>,
      );
    }
    rows.push(
      <DraftRow
        key={p.team}
        refFn={flip(p.team)}
        slot={p}
        now={showNow ? fmtRec(current.record(p.team)) : null}
        moved={showMoves ? curPick.get(p.team)! - p.pick : 0}
        isOpen={open === p.team}
        toggle={() => setOpen(open === p.team ? null : p.team)}
        games={games.filter((g) => g.home === p.team || g.away === p.team)}
        sim={sim}
        owner={owner(p.team)}
        outcomeOf={props.outcomeOf}
        setPick={props.setPick}
        overrides={props.overrides}
      />,
    );
  }
  return (
    <div className="board">
      <div className="board-head" aria-hidden>
        <span>Pick</span>
        <span>Team</span>
        <span>Record</span>
        <span className="hide-sm">Pick odds</span>
        <span className="hide-md">SOS</span>
        <span className="hide-md">Seed</span>
        <span />
      </div>
      {rows}
    </div>
  );
}

interface RowProps extends PickProps {
  refFn: (el: HTMLElement | null) => void;
  slot: DraftSlot;
  now: string | null;
  moved: number;
  isOpen: boolean;
  toggle: () => void;
  games: Game[];
  sim: SimResult | null;
  owner?: string;
}

function DraftRow(props: RowProps) {
  const { refFn, slot, now, moved, isOpen, toggle, games, sim, owner } = props;
  const t = TEAM[slot.team];
  const rec = fmtRec(slot.record);
  const top1 = sim ? oddsTop(sim, slot.team, 1) : 0;
  const top5 = sim ? oddsTop(sim, slot.team, 5) : 0;
  return (
    <div ref={refFn} id={`team-${slot.team}`} className={`pick ${isOpen ? 'open' : ''}`} style={teamVars(slot.team)}>
      <button className="row" onClick={toggle} aria-expanded={isOpen}>
        <span className="num">{slot.pick}</span>
        <span className="who">
          <span className="logo-wrap">
            <Logo abbr={slot.team} size={40} />
          </span>
          <span className="names">
            <strong>{nickname(slot.team)}</strong>
            <small>
              {t.name.replace(` ${nickname(slot.team)}`, '')}
              {owner && (
                <span className="chip owner" title={`This pick belongs to the ${TEAM[owner]?.name ?? owner}`}>
                  → <Logo abbr={owner} size={14} /> {owner}
                </span>
              )}
              {slot.tiebreak && (
                <span className="chip tb" title={`Tied record; separated by ${slot.tiebreak}`}>
                  TB: {slot.tiebreak}
                </span>
              )}
            </small>
          </span>
        </span>
        <span className="rec">
          <strong>{rec}</strong>
          <small>
            {now != null && (now !== rec ? `now ${now}` : 'final')}
            {moved !== 0 && (
              <em className={moved > 0 ? 'down' : 'up'} title="Change from the current-standings order">
                {moved > 0 ? `▼${moved}` : `▲${-moved}`}
              </em>
            )}
          </small>
        </span>
        <span className="odds hide-sm">
          {sim ? (
            slot.bucket === 'non-playoff' || top5 > 0 ? (
              <>
                <span className="odds-line">
                  <b>#1</b>
                  <span className="meter">
                    <span style={{ width: pct(top1) }} />
                  </span>
                  <em>{oddsPct(top1)}</em>
                </span>
                <span className="odds-line">
                  <b>Top 5</b>
                  <span className="meter">
                    <span style={{ width: pct(top5) }} />
                  </span>
                  <em>{oddsPct(top5)}</em>
                </span>
              </>
            ) : (
              <span className="odds-none">Most likely #{mostLikely(sim, slot.team).pick}</span>
            )
          ) : (
            <span className="odds-none shimmer">simulating…</span>
          )}
        </span>
        <span className="sos hide-md">{fmtSos(slot.sos)}</span>
        <span className="seed hide-md">
          {slot.seed ? <span className={`seed-pill ${t.conf}`}>{`${t.conf} ${slot.seed}`}</span> : <span className="out">—</span>}
        </span>
        <span className="chev">
          <span>{games.length ? `${games.length} left` : 'done'}</span>
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden>
            <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </span>
      </button>
      {isOpen && (
        <div className="panel">
          <div className="panel-games">
            <h4>Remaining games</h4>
            {games.length === 0 && <p className="muted">Season complete.</p>}
            <div className="tiles">
              {games.map((g) => (
                <GameTile key={g.id} team={slot.team} g={g} {...props} />
              ))}
            </div>
          </div>
          <div className="panel-dist">
            <h4>Where they could pick</h4>
            {sim ? <Histogram sim={sim} team={slot.team} /> : <p className="muted">Simulating…</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function mostLikely(sim: SimResult, team: string) {
  const c = sim.counts[team];
  let best = 0;
  for (let i = 1; i < 32; i++) if (c[i] > c[best]) best = i;
  return { pick: best + 1, p: sim.n ? c[best] / sim.n : 0 };
}

function Histogram({ sim, team }: { sim: SimResult; team: string }) {
  const c = sim.counts[team];
  const max = Math.max(1, ...c);
  const hit = c.map((x, i) => (x > 0 ? i + 1 : 0)).filter(Boolean);
  const ml = mostLikely(sim, team);
  return (
    <div className="hist">
      <div className="hist-bars">
        {c.map((x, i) => (
          <span
            key={i}
            className={i + 1 === ml.pick ? 'best' : ''}
            style={{ height: `${Math.max(x ? 6 : 2, (x / max) * 100)}%`, opacity: x ? 1 : 0.18 }}
            title={`Pick ${i + 1}: ${oddsPct(x / sim.n)}`}
          />
        ))}
      </div>
      <div className="hist-axis">
        <span>1</span>
        <span>10</span>
        <span className="axis-18">18</span>
        <span>32</span>
      </div>
      <p>
        Most likely <strong>#{ml.pick}</strong> ({oddsPct(ml.p)}) · range #{hit[0]}–#{hit[hit.length - 1]}
        <span className="muted"> · {sim.n.toLocaleString()} simulated seasons</span>
      </p>
    </div>
  );
}

/** Win-probability ring in the team's color. */
function Ring({ p }: { p: number }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <svg className="ring" viewBox="0 0 40 40" width="44" height="44" aria-hidden>
      <circle cx="20" cy="20" r={r} className="ring-bg" />
      <circle cx="20" cy="20" r={r} className="ring-fg" strokeDasharray={`${c * p} ${c}`} transform="rotate(-90 20 20)" />
      <text x="20" y="21">
        {Math.round(p * 100)}
      </text>
    </svg>
  );
}

/** One remaining game from one team's side: win chance and Win / Loss / Tie. */
function GameTile({ team, g, outcomeOf, setPick, overrides }: PickProps & { team: string; g: Game }) {
  const isHome = g.home === team;
  const opp = isHome ? g.away : g.home;
  const p = g.prob ? (isHome ? g.prob.home : 1 - g.prob.home) : 0.5;
  const mine: Outcome = isHome ? 'home' : 'away';
  const theirs: Outcome = isHome ? 'away' : 'home';
  const cur = outcomeOf(g);
  const edited = g.id in overrides;
  const nick = nickname(team);
  const opts: [Outcome, string, string][] = [
    [mine, 'W', 'w'],
    [theirs, 'L', 'l'],
    ['tie', 'T', 't'],
  ];
  return (
    <div className={`tile ${edited ? 'edited' : ''}`}>
      <div className="tile-top">
        <span title={fmtKick(g.kickoff)}>
          Wk {g.week} · {fmtDay(g.kickoff)}
        </span>
        <SourceBadge g={g} />
      </div>
      <div className="tile-mid">
        <Ring p={p} />
        <span className="tile-opp" style={teamVars(opp)}>
          <small>{isHome ? 'vs' : 'at'}</small>
          <Logo abbr={opp} size={28} />
          <b>{nickname(opp)}</b>
          {g.status === 'in_progress' && <span className="live">LIVE</span>}
        </span>
      </div>
      <div className="wlt" role="group" aria-label={`${nickname(team)} result`}>
        {opts.map(([o, label, cls]) => (
          <button
            key={label}
            className={cur === o ? `on ${cls} ${edited ? 'locked' : 'auto'}` : ''}
            aria-pressed={cur === o && edited}
            title={cur === o && edited ? 'Undo your pick' : cur === o ? `Favored. Click to lock it in` : `Lock in ${nick} ${label === 'W' ? 'win' : label === 'L' ? 'loss' : 'tie'}`}
            onClick={() => setPick(g, o)}
          >
            {label}
          </button>
        ))}
      </div>
      {edited && <span className="flag" title="You set this result">your pick</span>}
    </div>
  );
}
