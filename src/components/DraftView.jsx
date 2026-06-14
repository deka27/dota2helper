import React, { useMemo, useState } from 'react';
import HeroGrid from './HeroGrid.jsx';
import DraftEdge from './DraftEdge.jsx';
import { scoreCandidates } from '../lib/scoring.js';
import { draftEdge } from '../lib/prediction.js';

// One slot in a team roster — a hero, or an empty placeholder.
function RosterSlot({ hero, kind, you, onRemove }) {
  if (!hero) {
    return (
      <div className="rslot empty">
        <span className="rslot-ph">+</span>
      </div>
    );
  }
  return (
    <div className={`rslot ${kind}`}>
      <img src={hero.img} alt="" />
      <span className="rslot-name">{hero.localizedName}</span>
      {you && <span className="rslot-you">YOU</span>}
      {onRemove && (
        <button className="rslot-x" onClick={onRemove} title="Remove">✕</button>
      )}
    </div>
  );
}

export default function DraftView({ heroes, heroesById, role, picks, togglePick, matchups, myHero }) {
  const [target, setTarget] = useState('enemies');

  const { suggestions, avoid, needs, mine } = useMemo(
    () =>
      scoreCandidates({
        heroes,
        role,
        enemyIds: picks.enemies,
        allyIds: picks.allies,
        myHeroId: myHero ? myHero.id : null,
        matchupsByEnemy: matchups,
        heroesById,
      }),
    [heroes, role, picks, matchups, myHero, heroesById],
  );

  const edge = useMemo(
    () =>
      draftEdge({
        allyIds: picks.allies,
        enemyIds: picks.enemies,
        myHeroId: myHero ? myHero.id : null,
        matchupsByEnemy: matchups,
        heroesById,
      }),
    [picks, myHero, matchups, heroesById],
  );

  const loadingMatchups = picks.enemies.some((id) => matchups[id] === 'loading');
  const maxScore = Math.max(1, ...suggestions.map((s) => Math.abs(s.score)));
  const maxBad = Math.max(1, ...avoid.map((a) => Math.abs(a.matchupPts)));

  // Rosters: 5 enemy slots; your team = you (when known) + allies, padded to 5.
  const enemyHeroes = picks.enemies.map((id) => heroesById.get(id)).filter(Boolean);
  const allyHeroes = picks.allies.map((id) => heroesById.get(id)).filter(Boolean);
  const enemySlots = Array.from({ length: 5 }, (_, i) => enemyHeroes[i] || null);
  const teamSlots = [];
  if (myHero) teamSlots.push({ hero: myHero, you: true });
  for (const h of allyHeroes) teamSlots.push({ hero: h, you: false });
  while (teamSlots.length < 5) teamSlots.push(null);

  return (
    <div className="draft">
      {/* Column 1 — the matchup */}
      <aside className="panel draft-teams">
        <div className="target-toggle">
          <button
            className={target === 'enemies' ? 'toggle-btn enemies active' : 'toggle-btn enemies'}
            onClick={() => setTarget('enemies')}
          >
            Enemy ({picks.enemies.length}/5)
          </button>
          <button
            className={target === 'allies' ? 'toggle-btn allies active' : 'toggle-btn allies'}
            onClick={() => setTarget('allies')}
          >
            My team ({picks.allies.length}/4)
          </button>
        </div>
        <p className="muted small teams-hint">
          Click heroes in the grid to fill{' '}
          {target === 'enemies'
            ? <b className="enemy-word">enemy</b>
            : <b className="ally-word">your team</b>}.
        </p>

        <div className="versus">
          <div className="vs-label enemy-word">Enemy</div>
          <div className="roster">
            {enemySlots.map((h, i) => (
              <RosterSlot
                key={h ? h.id : `e${i}`}
                hero={h}
                kind="enemy"
                onRemove={h ? () => togglePick(h.id, 'enemies') : undefined}
              />
            ))}
          </div>

          <div className="vs-mid"><span>VS</span></div>

          <div className="vs-label ally-word">Your team</div>
          <div className="roster">
            {teamSlots.map((slot, i) => (
              <RosterSlot
                key={slot ? slot.hero.id : `a${i}`}
                hero={slot ? slot.hero : null}
                kind={slot && slot.you ? 'me' : 'ally'}
                you={slot ? slot.you : false}
                onRemove={slot && !slot.you ? () => togglePick(slot.hero.id, 'allies') : undefined}
              />
            ))}
          </div>
        </div>

        <DraftEdge edge={edge} heroesById={heroesById} />

        {needs.length > 0 && (
          <div className="needs-row">
            <span className="muted small">Team needs:</span>
            {needs.map((n) => (
              <span key={n.tag} className="need-chip">{n.label}</span>
            ))}
          </div>
        )}
      </aside>

      {/* Column 2 — the hero chooser */}
      <section className="panel grid-panel">
        <HeroGrid
          heroes={heroes}
          picks={picks}
          myHeroId={myHero ? myHero.id : null}
          onToggle={(id) => togglePick(id, target)}
        />
      </section>

      {/* Column 3 — the suggestions */}
      <aside className="panel draft-suggest">
        <div className="lanes">
          <div className="lane">
            <div className="sugg-head">
              <h2 className="pick-title">Pick — best for pos {role || '?'}</h2>
              {loadingMatchups && <span className="muted small">loading…</span>}
            </div>
            {mine && (
              <>
                <div className="your-pick-label">Your pick</div>
                <div className="sugg mine">
                  <img className="sugg-img" src={mine.hero.img} alt="" />
                  <div className="sugg-body">
                    <div className="sugg-top">
                      <span className="sugg-name">{mine.hero.localizedName}</span>
                      <span className="rslot-you">YOU</span>
                    </div>
                    <div className="score-track">
                      <div
                        className={mine.score >= 0 ? 'score-bar' : 'score-bar neg'}
                        style={{ width: `${Math.min(100, (Math.abs(mine.score) / maxScore) * 100)}%` }}
                      />
                    </div>
                    <div className="reasons">
                      {mine.reasons.slice(0, 4).map((r, i) => (
                        <span key={i} className={r.good ? 'reason good' : 'reason bad'}>{r.text}</span>
                      ))}
                    </div>
                  </div>
                </div>
                {suggestions.length > 0 && (
                  <div className="your-pick-label alt">Other options</div>
                )}
              </>
            )}
            {picks.enemies.length === 0 && (
              <p className="muted small">
                No enemy picks yet — overall ranking for your role. Add enemies and it becomes
                counter-pick aware.
              </p>
            )}
            <ol className="sugg-list">
              {suggestions.slice(0, 8).map((s) => (
                <li key={s.hero.id} className="sugg">
                  <img className="sugg-img" src={s.hero.img} alt="" />
                  <div className="sugg-body">
                    <div className="sugg-top">
                      <span className="sugg-name">{s.hero.localizedName}</span>
                      <span className="pos-badges">
                        {s.hero.positions.map((p) => (
                          <i key={p} className={p === role ? 'pos active' : 'pos'}>{p}</i>
                        ))}
                      </span>
                    </div>
                    <div className="score-track">
                      <div
                        className={s.score >= 0 ? 'score-bar' : 'score-bar neg'}
                        style={{ width: `${Math.min(100, (Math.abs(s.score) / maxScore) * 100)}%` }}
                      />
                    </div>
                    <div className="reasons">
                      {s.reasons.slice(0, 3).map((r, i) => (
                        <span key={i} className={r.good ? 'reason good' : 'reason bad'}>{r.text}</span>
                      ))}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="lane">
            <div className="sugg-head">
              <h2 className="avoid-title">Avoid — rough into them</h2>
            </div>
            {avoid.length > 0 ? (
              <ul className="avoid-list">
                {avoid.map((a) => (
                  <li key={a.hero.id} className="avoid">
                    <img className="sugg-img" src={a.hero.img} alt="" />
                    <div className="sugg-body">
                      <div className="sugg-top">
                        <span className="sugg-name">{a.hero.localizedName}</span>
                      </div>
                      <div className="score-track">
                        <div
                          className="score-bar neg"
                          style={{ width: `${Math.min(100, (Math.abs(a.matchupPts) / maxBad) * 100)}%` }}
                        />
                      </div>
                      <div className="reasons">
                        {a.badReasons.slice(0, 3).map((r, i) => (
                          <span key={i} className="reason bad">{r.text}</span>
                        ))}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">
                {picks.enemies.length === 0
                  ? 'Add enemy picks to see which heroes to dodge for your role.'
                  : 'No clearly bad picks for your role into this lineup.'}
              </p>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
