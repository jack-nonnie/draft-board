export function HowItWorks() {
  return (
    <section className="how" id="how">
      <h2>How the projection works</h2>
      <div className="how-grid">
        <article>
          <span className="step">1</span>
          <h3>DraftKings line</h3>
          <p>
            Each unplayed game goes to the favorite. A moneyline's implied probabilities add up to more than 100%: that's the
            bookmaker's edge. Dividing each side by the total removes it.
          </p>
          <div className="formula">
            <span>
              Jets <b>+200</b> → 33.3%
            </span>
            <span>
              Bills <b>−250</b> → 71.4%
            </span>
            <span className="eq">total 104.8%</span>
            <span>
              → <b>31.8%</b> / <b>68.2%</b>
            </span>
          </div>
        </article>
        <article>
          <span className="step">2</span>
          <h3>ESPN FPI</h3>
          <p>
            DraftKings only prices the next week or two. Later games use ESPN's Football Power Index, a model that rates every
            team and publishes a win chance for each scheduled game.
          </p>
        </article>
        <article>
          <span className="step">3</span>
          <h3>DK estimate</h3>
          <p>
            If ESPN has no number, the site rates all 32 teams from DraftKings' current lines and season point margins, and
            prices the matchup from those ratings. A game shows 50/50 only if nothing else exists.
          </p>
        </article>
        <article>
          <span className="step">4</span>
          <h3>Pick odds</h3>
          <p>
            Your browser plays out the rest of the season 2,000 times with these probabilities (keeping any results you set)
            and counts where each team lands.
          </p>
        </article>
      </div>
      <p className="rules">
        <strong>Draft order.</strong> Picks 1–18 go to non-playoff teams, worst record first. Ties go to strength of schedule
        (easier schedule picks first), then NFL division or conference tiebreakers, with the loser picking first. Picks 19–32
        don't simulate the playoffs: each conference's seven playoff teams go out in reverse order of record. That's 3 + 3 in
        the wild-card round, 2 + 2 divisional, 1 + 1 in the conference title games, then the Super Bowl.
      </p>
    </section>
  );
}
