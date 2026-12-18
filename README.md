# NFL Draft Board

A projected NFL draft order, built from every team's remaining regular-season games.

- **Picks each unplayed game.** It goes to the favorite on DraftKings' moneyline, with the bookmaker's edge removed. Games DraftKings hasn't priced yet use ESPN's FPI matchup predictor.
- **Shows the win probability** for every game, labeled with its source (DK / FPI).
- **Lets you change any result** (win / loss / tie) and re-sorts the order instantly. Your picks are saved in your browser and in the URL, so a scenario can be shared.
- **Follows the NFL's draft-order rules.** Ties go to strength of schedule first, then the division / conference tiebreakers, with the inverse winner picking first. Across conferences: head-to-head, common games, strength of victory.
- **Picks 19–32** assume each conference's playoff teams go out in reverse order of record. Each round has the same number of AFC and NFC teams: 3 + 3 wild-card losers, 2 + 2 divisional, 1 + 1 conference title, then the Super Bowl.

## How it runs (free tiers)
One Cloudflare Worker serves the site and `GET /api/snapshot`. Cron Triggers refresh the data into Workers KV:
- Mon–Sat once a day (14:00 UTC).
- Sunday at 12pm and 5pm ET. Both DST offsets are scheduled and the code keeps the right two ticks.
- After the last regular-season game is final, the cron does nothing until a week before the next season's Week 1.

All the standings and tiebreaker math runs in the browser (`src/shared/`).

Data comes from ESPN's public JSON, which already carries DraftKings' lines, so no API keys are needed. See [docs/data-sources.md](docs/data-sources.md).

## Develop
```bash
npm install
```
```bash
npm test
```
```bash
npm run dev
```
`npm run dev` serves the UI with `dev/snapshot.json` as fake API data.

To run the real Worker locally:
```bash
npm run preview
```

## Deploy (one time)
```bash
npx wrangler login
```
```bash
npx wrangler kv namespace create SNAPSHOTS
```
Paste the printed id into `wrangler.jsonc` (`kv_namespaces[0].id`), then:
```bash
npx wrangler secret put REFRESH_TOKEN
```
```bash
npm run deploy
```
Load data right away instead of waiting for the first cron tick:
```bash
curl -X POST -H "Authorization: Bearer YOUR_TOKEN" https://draft-board.<your-subdomain>.workers.dev/api/refresh
```

## Traded picks
Edit `data/pick-owners-2027.json` (first round only) after each trade, then redeploy:
```json
{ "originalTeam": "IND", "owner": "NYJ", "note": "Sauce Gardner trade" }
```

## Layout
- `src/shared/` — types, teams, odds (`devig`), standings, tiebreakers, draft order. Pure TypeScript, unit tested.
- `src/worker/` — Worker entry, cron gate (`schedule.ts`), refresh, ESPN source.
- `src/app/` — React UI.
- `tests/` — Vitest. Includes a replay of the 2025 season that reproduces the real 2026 picks 1–18 and the 14 playoff teams.
