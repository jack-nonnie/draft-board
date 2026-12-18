import { useEffect, useRef, useState } from 'react';
import type { SimResult } from '../../shared/simulate';
import type { Overrides } from '../../shared/standings';
import type { Game } from '../../shared/types';

export const SIMS = 2000;

/** Runs the season simulation in a Web Worker; results stream in as batches finish. */
export function useSimulation(games: Game[] | null, overrides: Overrides) {
  const [sim, setSim] = useState<SimResult | null>(null);
  const [done, setDone] = useState(false);
  const worker = useRef<Worker | null>(null);
  const reqId = useRef(0);

  useEffect(() => {
    const w = new Worker(new URL('../sim.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ id: number; sim: SimResult; done: boolean }>) => {
      if (e.data.id !== reqId.current) return;
      setSim(e.data.sim);
      setDone(e.data.done);
    };
    worker.current = w;
    return () => w.terminate();
  }, []);

  useEffect(() => {
    if (!games || !worker.current) return;
    const t = setTimeout(() => {
      reqId.current++;
      setDone(false);
      worker.current!.postMessage({ id: reqId.current, games, overrides, total: SIMS });
    }, 200);
    return () => clearTimeout(t);
  }, [games, overrides]);

  return { sim, done };
}
