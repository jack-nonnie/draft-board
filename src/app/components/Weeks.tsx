import { useState } from 'react';
import { nickname } from '../../shared/teams';
import type { Game, Outcome } from '../../shared/types';
import { fmtKick, Logo, pct, SourceBadge, teamVars, type PickProps } from './common';

export function Weeks({ games, outcomeOf, setPick, overrides }: PickProps & { games: Game[] }) {
  const weeks = [...new Set(games.map((g) => g.week))].sort((a, b) => a - b);
  const [week, setWeek] = useState<number | 'all'>('all');
  const shown = week === 'all' ? weeks : [week];
  return (
    <div className="weeks">
      <nav className="week-pills" aria-label="Week">
        <button className={week === 'all' ? 'on' : ''} onClick={() => setWeek('all')}>
          All weeks
        </button>
        {weeks.map((w) => {
          const n = games.filter((g) => g.week === w);
          const edits = n.filter((g) => g.id in overrides).length;
          return (
            <button key={w} className={week === w ? 'on' : ''} onClick={() => setWeek(w)}>
              Week {w}
              <small>
                {n.length} games{edits ? ` · ${edits} set` : ''}
              </small>
            </button>
          );
        })}
      </nav>
      {shown.map((w) => (
        <section key={w}>
          <h2>
            Week {w}
            <small>{games.filter((g) => g.week === w).length} games · tap a team to lock in the winner · tap again to undo</small>
          </h2>
          <div className="matchups">
            {games
              .filter((g) => g.week === w)
              .map((g) => (
                <Matchup key={g.id} g={g} outcome={outcomeOf(g)} edited={g.id in overrides} setPick={setPick} />
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function Matchup({ g, outcome, edited, setPick }: { g: Game; outcome: Outcome; edited: boolean; setPick: PickProps['setPick'] }) {
  const ph = g.prob?.home ?? 0.5;
  const side = (abbr: string, o: Outcome, p: number, align: 'l' | 'r') => (
    <button
      className={`side side-${align} ${outcome === o ? 'on' : outcome === 'tie' ? '' : 'off'} ${edited ? 'locked' : ''}`}
      style={teamVars(abbr)}
      onClick={() => setPick(g, o)}
      aria-pressed={outcome === o && edited}
      title={outcome === o && edited ? 'Undo your pick' : outcome === o ? `Favored. Click to lock in a ${nickname(abbr)} win` : `Lock in a ${nickname(abbr)} win`}
    >
      <span className="side-top">
        <Logo abbr={abbr} size={44} />
        <span className="side-p">{pct(p)}</span>
      </span>
      <span className="side-name">
        <small>{align === 'l' ? 'Away' : 'Home'}</small>
        <strong>{nickname(abbr)}</strong>
      </span>
      {outcome === o && !edited && <span className="fav">favored</span>}
      {outcome === o && edited && (
        <svg className="check" viewBox="0 0 16 16" width="16" height="16" aria-hidden>
          <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      )}
    </button>
  );
  return (
    <div className={`matchup ${edited ? 'edited' : ''}`}>
      <div className="m-top">
        <span>{fmtKick(g.kickoff)}</span>
        {g.status === 'in_progress' && <span className="live">LIVE</span>}
        <SourceBadge g={g} />
      </div>
      <div className="m-sides">
        {side(g.away, 'away', 1 - ph, 'l')}
        {side(g.home, 'home', ph, 'r')}
      </div>
      <div className="split" aria-hidden>
        <span style={{ width: pct(1 - ph), ...teamVars(g.away) }} />
        <span style={{ width: pct(ph), ...teamVars(g.home) }} />
      </div>
      <div className="m-foot">
        <button className={`tie ${outcome === 'tie' ? 'on' : ''}`} onClick={() => setPick(g, 'tie')} aria-pressed={outcome === 'tie'} title={outcome === 'tie' ? 'Undo your pick' : 'Lock in a tie'}>
          Tie
        </button>
        {edited && <span className="flag">your pick</span>}
      </div>
    </div>
  );
}
