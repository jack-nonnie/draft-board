import type { Snapshot } from '../shared/types';

export const DAILY_CRON = '0 14 * * MON-SAT';
export const SUNDAY_CRON = '0 16,17,21,22 * * SUN';
/** New York hours (24h) at which the Sunday refreshes run. */
export const SUNDAY_HOURS_ET = [12, 17];

const nyParts = (d: Date) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hour: 'numeric',
    hourCycle: 'h23',
    weekday: 'short',
  }).formatToParts(d);
  return {
    hour: Number(parts.find((p) => p.type === 'hour')!.value),
    weekday: parts.find((p) => p.type === 'weekday')!.value,
  };
};

/** The NFL season a date belongs to: August onward is that year's season, January–July the previous one. */
export const seasonFor = (d: Date) => (d.getUTCMonth() >= 7 ? d.getUTCFullYear() : d.getUTCFullYear() - 1);

export const seasonComplete = (s: Snapshot) => s.games.length > 0 && s.games.every((g) => g.status === 'final');

export type Plan = { run: false; reason: string } | { run: true; season: number; reason: string };

/**
 * Decide whether a cron tick should refresh.
 * - The Sunday cron fires at both EDT and EST hours; only the ticks that land on 12pm/5pm ET run.
 * - Once every regular-season game is final, ticks do nothing until a newer season starts.
 *   For a newer season, `week1Kickoff` (when known) must be within 7 days.
 */
export function planRefresh(now: Date, cron: string, prev: Snapshot | null, week1Kickoff?: Date): Plan {
  if (cron === SUNDAY_CRON) {
    const { hour, weekday } = nyParts(now);
    if (weekday !== 'Sun' || !SUNDAY_HOURS_ET.includes(hour)) {
      return { run: false, reason: `Sunday tick at ${weekday} ${hour}:00 ET is the other DST offset` };
    }
  }
  const season = seasonFor(now);
  if (!prev) return { run: true, season, reason: 'no snapshot yet' };
  if (prev.season < season) {
    if (!week1Kickoff) return { run: false, reason: `waiting for the ${season} schedule` };
    const days = (week1Kickoff.getTime() - now.getTime()) / 86_400_000;
    return days <= 7
      ? { run: true, season, reason: `${season} season starts in ${days.toFixed(1)} days` }
      : { run: false, reason: `${season} season starts in ${days.toFixed(1)} days` };
  }
  if (seasonComplete(prev)) return { run: false, reason: `${prev.season} regular season is over` };
  return { run: true, season: prev.season, reason: 'in season' };
}
