import type { DraftSlot } from '../../shared/draftOrder';
import { oddsTop, type SimResult } from '../../shared/simulate';
import { fmtRec, type Season } from '../../shared/standings';
import { nickname, TEAM } from '../../shared/teams';
import { Logo, oddsPct, teamVars } from './common';

interface Props {
  picks: DraftSlot[];
  current: Season;
  showNow: boolean;
  sim: SimResult | null;
  owner: (team: string) => string | undefined;
  onOpen: (team: string) => void;
}

/** "On the clock": the projected #1 pick, plus the rest of the top five. */
export function Hero({ picks, current, showNow, sim, owner, onOpen }: Props) {
  const top = picks[0];
  const t = TEAM[top.team];
  const own = owner(top.team);
  const odds1 = sim ? oddsTop(sim, top.team, 1) : null;
  return (
    <section className="hero" style={teamVars(top.team)}>
      <button className="clock" onClick={() => onOpen(top.team)}>
        <div className="clock-bg" aria-hidden>
          <Logo abbr={top.team} size={360} />
        </div>
        <div className="clock-label">
          <span className="pulse" /> On the clock · Pick 1
        </div>
        <div className="clock-main">
          <Logo abbr={top.team} size={112} className="clock-logo" />
          <div>
            <div className="clock-city">{t.name.replace(` ${nickname(top.team)}`, '')}</div>
            <div className="clock-name">{nickname(top.team)}</div>
            <div className="clock-rec">
              {showNow ? (
                <>
                  <strong>{fmtRec(top.record)}</strong> projected
                  <span className="dot">·</span>
                  {fmtRec(current.record(top.team))} now
                </>
              ) : (
                <>
                  <strong>{fmtRec(top.record)}</strong> record today
                </>
              )}
            </div>
          </div>
        </div>
        <div className="clock-foot">
          {odds1 != null && (
            <span>
              <strong>{oddsPct(odds1)}</strong> chance of the #1 pick
            </span>
          )}
          {own && <span className="clock-owner">Pick owned by {TEAM[own]?.name ?? own}</span>}
        </div>
      </button>

      <ol className="next">
        {picks.slice(1, 5).map((p) => {
          const o = owner(p.team);
          return (
            <li key={p.team} style={teamVars(p.team)}>
              <button onClick={() => onOpen(p.team)}>
                <span className="next-num">{p.pick}</span>
                <Logo abbr={p.team} size={40} />
                <span className="next-name">
                  <strong>{nickname(p.team)}</strong>
                  <small>
                    {fmtRec(p.record)}
                    {o ? ` · to ${o}` : ''}
                  </small>
                </span>
                {sim && <span className="next-odds">{oddsPct(oddsTop(sim, p.team, 1))} #1</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
