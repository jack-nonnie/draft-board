# Data sources — findings (tested 2026-12-18, during Week 15)

| Source | What it gave us | Reach | Key needed |
|---|---|---|---|
| ESPN scoreboard `site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?seasontype=2&week=N&dates=YYYY` | Schedule, status, scores, **DraftKings moneyline** (`competitions[0].odds[provider.name=DraftKings].moneyline.{home,away}.close.odds`, which is the current line before kickoff) | DK lines for the current week and next week only (Weeks 15–16 had them; 17–18 had none) | No |
| ESPN predictor `sports.core.api.espn.com/v2/sports/football/leagues/nfl/events/{id}/competitions/{id}/predictor` | ESPN FPI win % (`homeTeam.statistics[name=gameProjection]`, plus tie chance) | **Every scheduled game, including Week 18**; refreshed daily | No |
| Kalshi `api.elections.kalshi.com/trade-api/v2/events?series_ticker=KXNFLGAME` | Per-game markets | Same two weeks as DK only | No |
| Polymarket `gamma-api.polymarket.com/events?tag_slug=nfl` | Season-series and futures markets | No single-game markets weeks out | No |
| ESPN draft `sports.core.api.espn.com/v2/sports/football/leagues/nfl/seasons/{year}/draft/rounds` | Real draft order with `tradeNote` ("From CLE") | Only once the draft order is set (2027 is empty) | No |
| The Odds API / TheRundown | Not needed: ESPN already carries the same DraftKings moneylines | — | Yes |

## Decision
- **Primary:** DraftKings moneylines from the ESPN scoreboard, de-vigged.
- **Fallback (no DK line yet):** ESPN FPI matchup predictor.
- **Last resort:** 50/50, flagged as "none".
- No sportsbook API key is needed. `src/worker/sources/` keeps odds behind an `OddsProvider`-style function, so The Odds API can be dropped in if ESPN's feed changes.
- ESPN's endpoints are unofficial and could change without notice. The Worker keeps the last good snapshot if a refresh fails.

## Request budget per cron run (Workers free plan: 50 subrequests)
- 18 scoreboard calls, one per week. The single-call `dates=YYYY` form mixes in preseason and other seasons, so it isn't used.
- Up to 30 predictor calls, the soonest and stalest games first. Results are carried over between runs, so early in the season the full schedule fills in over a few days.
