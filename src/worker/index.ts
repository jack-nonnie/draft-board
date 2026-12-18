import type { Snapshot } from '../shared/types';
import { buildSnapshot } from './refresh';
import { planRefresh, seasonFor } from './schedule';
import { fetchWeek1Kickoff } from './sources/espn';

export interface Env {
  SNAPSHOTS: KVNamespace;
  ASSETS: Fetcher;
  /** Optional: lets POST /api/refresh force a refresh (wrangler secret put REFRESH_TOKEN). */
  REFRESH_TOKEN?: string;
}

const KEY = 'snapshot';

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...extra } });

async function refresh(env: Env, season: number, prev: Snapshot | null): Promise<Snapshot> {
  const snap = await buildSnapshot(season, prev);
  await env.SNAPSHOTS.put(KEY, JSON.stringify(snap));
  return snap;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/snapshot') {
      const body = await env.SNAPSHOTS.get(KEY);
      if (!body) return json({ error: 'No data yet. The first scheduled refresh has not run.' }, 503);
      return new Response(body, {
        headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300' },
      });
    }
    if (url.pathname === '/api/refresh' && req.method === 'POST') {
      const expected = env.REFRESH_TOKEN?.trim();
      if (!expected) {
        return json({ error: 'REFRESH_TOKEN is not set on this Worker (add it under Settings → Variables and Secrets)' }, 503);
      }
      const sent = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
      if (!sent) return json({ error: 'unauthorized: no token sent (expected "Authorization: Bearer <token>")' }, 401);
      if (sent !== expected) return json({ error: 'unauthorized: token does not match REFRESH_TOKEN' }, 401);
      const prev = await env.SNAPSHOTS.get<Snapshot>(KEY, 'json');
      const snap = await refresh(env, Number(url.searchParams.get('season')) || seasonFor(new Date()), prev);
      return json({ ok: true, games: snap.games.length, generatedAt: snap.generatedAt });
    }
    if (url.pathname.startsWith('/api/')) return json({ error: 'not found' }, 404);
    return env.ASSETS.fetch(req);
  },

  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const now = new Date(event.scheduledTime);
    const prev = await env.SNAPSHOTS.get<Snapshot>(KEY, 'json');
    let week1: Date | undefined;
    if (prev && prev.season < seasonFor(now)) week1 = await fetchWeek1Kickoff(seasonFor(now)).catch(() => undefined);
    const plan = planRefresh(now, event.cron, prev, week1);
    console.log(`cron ${event.cron}: ${plan.reason}`);
    if (!plan.run) return;
    ctx.waitUntil(
      refresh(env, plan.season, prev).then(
        (s) => console.log(`refreshed ${s.games.length} games`),
        // Keep serving the previous snapshot; the next tick tries again.
        (e) => console.error(`refresh failed: ${e instanceof Error ? e.message : e}`),
      ),
    );
  },
} satisfies ExportedHandler<Env>;
