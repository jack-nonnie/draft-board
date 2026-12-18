/// <reference lib="webworker" />
import { emptySim, mulberry32, simulate } from '../shared/simulate';
import type { Overrides } from '../shared/standings';
import type { Game } from '../shared/types';

export interface SimRequest {
  id: number;
  games: Game[];
  overrides: Overrides;
  total: number;
}

let current = 0;

self.onmessage = (e: MessageEvent<SimRequest>) => {
  const { id, games, overrides, total } = e.data;
  current = id;
  const rng = mulberry32(20270424);
  const acc = emptySim();
  const BATCH = 200;
  const step = () => {
    if (id !== current) return; // a newer scenario arrived
    simulate(games, overrides, Math.min(BATCH, total - acc.n), rng, acc);
    (self as unknown as Worker).postMessage({ id, sim: acc, done: acc.n >= total });
    if (acc.n < total) setTimeout(step, 0);
  };
  step();
};
