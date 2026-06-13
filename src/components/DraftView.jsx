import React, { useMemo, useState } from 'react';
import HeroGrid from './HeroGrid.jsx';
import DraftEdge from './DraftEdge.jsx';
import { scoreCandidates } from '../lib/scoring.js';
import { draftEdge } from '../lib/prediction.js';

function HeroChip({ hero, kind, onRemove }) {
  return (
    <span className={`chip chip-${kind}`}>
      <img src={hero.icon || hero.img} alt="" />
      {hero.localizedName}
      {onRemove && (
        <button className="chip-x" onClick={onRemove} title="Remove">✕</button>
      )}
    </span>
  );
}

export default function DraftView({ heroes, heroesById, role, picks, togglePick, matchups, myHero }) {
  const [target, setTarget] = useState('enemies');

  const { suggestions, avoid, needs } = useMemo(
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

  return (
    <div className="draft">
      <aside className="panel draft-panel">
        <div className="target-toggle">
          <button
            className={target === 'enemies' ? 'toggle-btn enemies active' : 'toggle-btn enemies'}
            onClick={() => setTarget('enemies')}
          >
            Enemy picks ({picks.enemies.length}/5)
          </button>
          <button
            className={target === 'allies' ? 'toggle-btn allies active' : 'toggle-btn allies'}
            onClick={() => setTarget('allies')}
          >
            My team ({picks.allies.length}/4)
          </button>
        </div>

        <div className="chip-rows">
          {myHero && (
            <div className="chip-row">
              <span className="chip-row-label">You</span>
              <HeroChip hero={myHero} kind="me" />
            </div>
          )}
          <div className="chip-row">
            <span className="chip-row-label">Enemy</span>
            {picks.enemies.length === 0 && <span className="muted small">click heroes in the grid →</span>}
            {picks.enemies.map((id) => {
              const h = heroesById.get(id);
              return h && (
                <HeroChip key={id} hero={h} kind="enemy" onRemove={() => togglePick(id, 'enemies')} />
              );
            })}
          </div>
          <div className="chip-row">
            <span className="chip-row-label">Allies</span>
            {picks.allies.length === 0 && <span className="muted small">optional</span>}
            {picks.allies.map((id) => {
              const h = heroesById.get(id);
              return h && (
                <HeroChip key={id} hero={h} kind="ally" onRemove={() => togglePick(id, 'allies')} />
              );
            })}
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

        <div className="lanes">
          <div className="lane">
            <div className="sugg-head">
              <h2 className="pick-title">Pick — best for pos {role || '?'}</h2>
              {loadingMatchups && <span className="muted small">loading…</span>}
            </div>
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

      <section className="panel grid-panel">
        <p className="grid-hint muted small">
          Click a hero to add it to <b className={target === 'enemies' ? 'enemy-word' : 'ally-word'}>
          {target === 'enemies' ? 'enemy picks' : 'your team'}</b>. Click again to remove.
        </p>
        <HeroGrid
          heroes={heroes}
          picks={picks}
          myHeroId={myHero ? myHero.id : null}
          onToggle={(id) => togglePick(id, target)}
        />
      </section>
    </div>
  );
}
