import type { Overrides } from '../shared/standings';
import type { Outcome } from '../shared/types';

const CODE: Record<Outcome, string> = { home: 'h', away: 'a', tie: 't' };
const DECODE: Record<string, Outcome> = { h: 'home', a: 'away', t: 'tie' };

/** "401873140h.401873141a" — compact enough to share as a URL hash. */
export function encodeOverrides(o: Overrides): string {
  return Object.entries(o)
    .map(([id, out]) => id + CODE[out])
    .join('.');
}

export function decodeOverrides(s: string): Overrides {
  const out: Overrides = {};
  for (const part of s.split('.')) {
    const m = /^(\d+)([hat])$/.exec(part);
    if (m) out[m[1]] = DECODE[m[2]];
  }
  return out;
}

const storageKey = (season: number) => `draft-board:overrides:${season}`;

export function loadOverrides(season: number): Overrides {
  // Links carry picks as #picks=…; ?picks=… works too.
  const fromUrl = new URLSearchParams(location.hash.slice(1)).get('picks') ?? new URLSearchParams(location.search).get('picks');
  if (fromUrl != null) return decodeOverrides(fromUrl);
  try {
    return decodeOverrides(localStorage.getItem(storageKey(season)) ?? '');
  } catch {
    return {};
  }
}

/** A link that opens this exact scenario. */
export function shareUrl(o: Overrides): string {
  const url = new URL(location.origin + location.pathname);
  const enc = encodeOverrides(o);
  if (enc) url.hash = `picks=${enc}`;
  return url.toString();
}

export function saveOverrides(season: number, o: Overrides) {
  const enc = encodeOverrides(o);
  try {
    localStorage.setItem(storageKey(season), enc);
  } catch {
    /* private mode */
  }
  const url = new URL(location.href);
  url.hash = enc ? `picks=${enc}` : '';
  history.replaceState(null, '', url);
}
