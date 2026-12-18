import type { CSSProperties } from 'react';
import type { Bucket } from '../../shared/draftOrder';
import { logoUrl, TEAM, vividColor } from '../../shared/teams';
import type { Game, Outcome, ProbSource } from '../../shared/types';
import type { Overrides } from '../../shared/standings';

export interface PickProps {
  outcomeOf: (g: Game) => Outcome;
  setPick: (g: Game, o: Outcome) => void;
  overrides: Overrides;
}

/** Team logo from ESPN's CDN; hides itself if it can't load. */
export function Logo({ abbr, size, className }: { abbr: string; size: number; className?: string }) {
  return (
    <img
      className={className}
      src={logoUrl(abbr)}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
    />
  );
}

/** Exposes a team's color to CSS as --tc. */
export const teamVars = (abbr: string): CSSProperties => ({ ['--tc' as string]: vividColor(abbr) });

export const SOURCE: Record<ProbSource, { label: string; title: string }> = {
  draftkings: { label: 'DK', title: 'DraftKings moneyline, vig removed' },
  espn_fpi: { label: 'FPI', title: 'ESPN Football Power Index matchup predictor (no DraftKings line yet)' },
  dk_estimate: {
    label: 'DK est.',
    title: "No DraftKings line or ESPN prediction yet: estimated from team ratings fit to DraftKings' current lines",
  },
  none: { label: '50/50', title: 'No line or prediction yet: treated as 50/50' },
};

const fmtML = (n: number) => (n > 0 ? `+${n}` : `${n}`);

export function SourceBadge({ g }: { g: Game }) {
  const src = g.prob?.source ?? 'none';
  const s = SOURCE[src];
  const extra =
    src === 'draftkings' && g.prob?.homeML != null
      ? ` (${g.away} ${fmtML(g.prob.awayML!)}, ${g.home} ${fmtML(g.prob.homeML)})`
      : src === 'dk_estimate' && g.prob?.basedOn
        ? ` (${g.prob.basedOn} lines)`
        : '';
  return (
    <span className={`src src-${src}`} title={s.title + extra}>
      <i />
      {s.label}
    </span>
  );
}

export const BUCKET: Record<Bucket, { title: string; range: string }> = {
  'non-playoff': { title: 'Non-playoff teams', range: 'Picks 1–18' },
  'wild-card': { title: 'Out in the wild-card round', range: 'Picks 19–24' },
  divisional: { title: 'Out in the divisional round', range: 'Picks 25–28' },
  conference: { title: 'Lose the conference title game', range: 'Picks 29–30' },
  'super-bowl-loser': { title: 'Super Bowl', range: 'Picks 31–32' },
  champion: { title: 'Super Bowl', range: 'Picks 31–32' },
};

export const pct = (p: number) => `${Math.round(p * 100)}%`;
/** 0.004 → "<1%", 0.996 → ">99%". */
export const oddsPct = (p: number) => (p <= 0 ? '0%' : p < 0.01 ? '<1%' : p > 0.99 && p < 1 ? '>99%' : pct(p));
export const fmtSos = (x: number) => x.toFixed(3).replace(/^0/, '');
export const fmtKick = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const fmtDay = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'numeric', day: 'numeric' });
export const fmtUpdated = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const teamName = (abbr: string) => TEAM[abbr]?.name ?? abbr;
