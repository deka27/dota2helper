import React, { useEffect, useMemo, useRef, useState } from 'react';
import HeroGrid from './HeroGrid.jsx';
import { situationalItems } from '../lib/rules.js';
import { ownedItemCounts, formatClock, isPostGame } from '../lib/gsi.js';

// Starting items are consumables/parts by nature; later stages only show
// completed ("created") items — the parts live inside the recipe breakdown.
const STAGES = [
  { key: 'start_game_items', label: 'Starting', completedOnly: false },
  { key: 'early_game_items', label: 'Early game', completedOnly: true },
  { key: 'mid_game_items', label: 'Mid game', completedOnly: true },
  { key: 'late_game_items', label: 'Late game', completedOnly: true },
];

function stageIndexForClock(clock) {
  if (clock == null || clock < 0) return 0;
  if (clock < 600) return 1;
  if (clock < 1500) return 2;
  return 3;
}

/** Recipe parts of an item, each marked owned/missing (duplicates handled). */
function componentChips(item, ownedCounts) {
  const used = new Map();
  return (item.components || []).map((key, i) => {
    const have = ownedCounts.get(key) || 0;
    const usedSoFar = used.get(key) || 0;
    const owned = usedSoFar < have;
    used.set(key, usedSoFar + 1);
    return { key, owned, i };
  });
}

function ItemCard({ item, owned, affordable, target, onClick }) {
  const cls = [
    'item-card',
    owned ? 'owned' : '',
    affordable ? 'affordable' : '',
    target ? 'target' : '',
    onClick ? 'clickable' : '',
  ].join(' ');
  return (
    <div
      className={cls}
      title={onClick ? `${item.name} — click to plan this item` : item.name}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      {item.img ? <img src={item.img} alt="" loading="lazy" /> : <span className="item-noimg" />}
      <div className="item-meta">
        <span className="item-name">{item.name}</span>
        <span className="item-cost">{owned ? '✓ owned' : item.cost ? `${item.cost} g` : ''}</span>
      </div>
    </div>
  );
}

export default function GameView({
  gsi, dotaActive, myHero, picks, togglePick, heroesById, heroes, items, idToKey, rules, role,
}) {
  const [popularity, setPopularity] = useState({});
  const [editEnemies, setEditEnemies] = useState(false);
  const [targetKey, setTargetKey] = useState(null);
  const [expandedEnemy, setExpandedEnemy] = useState(null);

  function ensurePopularity(heroId, force = false) {
    if (!heroId) return;
    setPopularity((p) => {
      if (!force && p[heroId] !== undefined) return p;
      fetch(`/api/item-popularity/${heroId}`)
        .then((r) => {
          if (!r.ok) throw new Error('failed');
          return r.json();
        })
        .then((data) => setPopularity((prev) => ({ ...prev, [heroId]: data })))
        .catch(() => setPopularity((prev) => ({ ...prev, [heroId]: 'error' })));
      return { ...p, [heroId]: 'loading' };
    });
  }

  const heroId = myHero ? myHero.id : null;
  useEffect(() => {
    ensurePopularity(heroId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heroId]);

  const owned = useMemo(() => ownedItemCounts(gsi), [gsi]);
  const player = gsi?.player;
  const gold = player?.gold ?? null;
  const clock = gsi?.map?.clock_time ?? null;
  const currentStageIdx = stageIndexForClock(clock);

  const enemyHeroes = useMemo(
    () => picks.enemies.map((id) => heroesById.get(id)).filter(Boolean),
    [picks.enemies, heroesById],
  );
  const allyHeroes = useMemo(
    () => picks.allies.map((id) => heroesById.get(id)).filter(Boolean),
    [picks.allies, heroesById],
  );
  const fired = useMemo(
    () => situationalItems({ rules, enemyHeroes, role, myHero }),
    [rules, enemyHeroes, role, myHero],
  );

  // Build the per-stage lists from popularity data.
  const pop = heroId ? popularity[heroId] : null;
  // Build only the stages we'll actually show (current + future), so the
  // de-dup runs over visible stages and a hidden earlier stage can't "claim"
  // (and then take down with it) an item that's relevant now.
  const stageLists = useMemo(() => {
    if (!pop || pop === 'loading' || pop === 'error' || !items || !idToKey) return null;
    const seen = new Set();
    return STAGES.map((stage, stageIdx) => ({ stage, stageIdx }))
      .filter(({ stageIdx }) => stageIdx >= currentStageIdx)
      .map(({ stage, stageIdx }) => {
        const counts = pop[stage.key] || {};
        const list = Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          .map(([itemId, count]) => ({ item: items[idToKey[itemId]], count, stageIdx }))
          .filter((e) => e.item)
          .filter((e) => !stage.completedOnly || e.item.created)
          .filter((e) => {
            if (seen.has(e.item.key)) return false;
            seen.add(e.item.key);
            return true;
          })
          .slice(0, 6);
        return { ...stage, stageIdx, list };
      });
  }, [pop, items, idToKey, currentStageIdx]);

  // Pick the build target: a manually clicked item wins; otherwise prefer the
  // item you've already got the most gold-value of parts for, then the most
  // popular item of the current game stage.
  const target = useMemo(() => {
    if (!stageLists) return null;
    if (targetKey && items[targetKey] && !(owned.get(targetKey) > 0)) return items[targetKey];

    // Items you already hold parts of always win; otherwise prefer the current
    // stage's most popular item (items from past stages — e.g. the boots you
    // didn't pick — rank last instead of being suggested at minute 30).
    const candidates = [];
    for (const stage of stageLists) {
      if (stage.stageIdx === 0) continue; // starting consumables aren't build goals
      for (const e of stage.list) {
        if (owned.get(e.item.key) > 0 || !e.item.created) continue;
        const chips = componentChips(e.item, owned);
        const progress = e.item.cost
          ? chips.reduce((sum, c) => sum + (c.owned ? items[c.key]?.cost || 0 : 0), 0) / e.item.cost
          : 0;
        candidates.push({ ...e, progress, past: e.stageIdx < currentStageIdx ? 1 : 0 });
      }
    }
    candidates.sort(
      (a, b) =>
        b.progress - a.progress || a.past - b.past || a.stageIdx - b.stageIdx || b.count - a.count,
    );
    return candidates.length ? candidates[0].item : null;
  }, [stageLists, targetKey, owned, items, currentStageIdx]);

  // A manual target that you finished building goes back to auto.
  useEffect(() => {
    if (targetKey && owned.get(targetKey) > 0) setTargetKey(null);
  }, [owned, targetKey]);

  const targetInfo = useMemo(() => {
    if (!target) return null;
    const chips = componentChips(target, owned).map((c) => ({ ...c, item: items[c.key] }));
    const compsCost = chips.reduce((sum, c) => sum + (c.item?.cost || 0), 0);
    const recipeCost = Math.max(0, (target.cost || 0) - compsCost);
    const recipeOwned = owned.get(`recipe_${target.key}`) > 0;
    let goldNeeded = chips.reduce((sum, c) => sum + (!c.owned ? c.item?.cost || 0 : 0), 0);
    if (recipeCost > 0 && !recipeOwned) goldNeeded += recipeCost;
    if (chips.length === 0) goldNeeded = target.cost || 0;
    return { chips, recipeCost, recipeOwned, goldNeeded };
  }, [target, owned, items]);

  // State-change motion: a quick pop when you level up, and a one-shot green
  // glow on the build target the moment it becomes affordable.
  const heroLevel = gsi?.hero?.level ?? null;
  const prevLevel = useRef(null);
  const [leveled, setLeveled] = useState(false);
  useEffect(() => {
    if (heroLevel != null && prevLevel.current != null && heroLevel > prevLevel.current) {
      setLeveled(true);
      const t = setTimeout(() => setLeveled(false), 650);
      prevLevel.current = heroLevel;
      return () => clearTimeout(t);
    }
    prevLevel.current = heroLevel;
  }, [heroLevel]);

  const buildReady = !!(targetInfo && gold != null && targetInfo.goldNeeded <= gold);
  const prevReady = useRef(false);
  const [justReady, setJustReady] = useState(false);
  useEffect(() => {
    if (buildReady && !prevReady.current) {
      setJustReady(true);
      prevReady.current = true;
      const t = setTimeout(() => setJustReady(false), 850);
      return () => clearTimeout(t);
    }
    if (!buildReady) prevReady.current = false;
  }, [buildReady]);

  if (!dotaActive) {
    return (
      <div className="panel placeholder">
        <h2>No live game detected</h2>
        <p className="muted">
          Once Dota 2 is running with GSI set up, this tab fills itself: your hero, gold,
          and item suggestions that react to the game.
        </p>
        <p className="muted small">
          Setup: run <code>npm run setup</code>, add the <code>-gamestateintegration</code> launch
          option in Steam, restart Dota. Or try <code>npm run demo</code> to see it in action now.
        </p>
      </div>
    );
  }

  const enemyPop = expandedEnemy ? popularity[expandedEnemy] : null;
  const expandedEnemyHero = expandedEnemy ? heroesById.get(expandedEnemy) : null;

  return (
    <div className="game">
      {isPostGame(gsi) && (
        <div className="banner">Game over — GG. Picks reset automatically when the next draft starts.</div>
      )}

      <div className="panel game-strip">
        {myHero ? (
          <>
            <img className="me-img" src={myHero.img} alt="" />
            <div className="me-name">
              <b>{myHero.localizedName}</b>
              <span className="muted small">pos {role || '?'}</span>
            </div>
          </>
        ) : (
          <div className="me-name"><b>Waiting for your hero…</b></div>
        )}
        <div className="stat"><span className="stat-label">Level</span><span className={leveled ? 'stat-val leveled' : 'stat-val'}>{gsi?.hero?.level ?? '—'}</span></div>
        <div className="stat"><span className="stat-label">Gold</span><span className="stat-val gold">{gold ?? '—'}</span></div>
        <div className="stat"><span className="stat-label">Time</span><span className="stat-val">{formatClock(clock)}</span></div>
        <div className="stat"><span className="stat-label">K / D / A</span><span className="stat-val">{player ? `${player.kills ?? 0} / ${player.deaths ?? 0} / ${player.assists ?? 0}` : '—'}</span></div>
        <div className="stat"><span className="stat-label">GPM</span><span className="stat-val">{player?.gpm ?? '—'}</span></div>
      </div>

      <div className="game-cols">
        <div className="game-col">

      {target && targetInfo && (
        <div className={justReady ? 'panel now-building ready' : 'panel now-building'}>
          <div className="card-head">
            <h2>Now building</h2>
            <span className="muted small">click any item below to plan it instead</span>
          </div>
          <div className="nb-body">
            <div className="nb-item">
              {target.img && <img src={target.img} alt="" />}
              <div>
                <div className="nb-name">{target.name}</div>
                <div className="nb-cost">{target.cost} g total</div>
              </div>
            </div>
            {targetInfo.chips.length > 0 && (
              <div className="nb-recipe">
                {targetInfo.chips.map((c) => (
                  <span key={c.i} className={c.owned ? 'comp owned' : 'comp'} title={c.item?.name}>
                    {c.item?.img && <img src={c.item.img} alt="" />}
                    <span className="comp-name">{c.item?.name || c.key}</span>
                    <span className="comp-cost">{c.owned ? '✓' : `${c.item?.cost ?? '?'} g`}</span>
                  </span>
                ))}
                {targetInfo.recipeCost > 0 && (
                  <span className={targetInfo.recipeOwned ? 'comp owned' : 'comp'}>
                    <span className="comp-name">Recipe</span>
                    <span className="comp-cost">{targetInfo.recipeOwned ? '✓' : `${targetInfo.recipeCost} g`}</span>
                  </span>
                )}
              </div>
            )}
            <div className="nb-progress">
              {gold != null && (
                targetInfo.goldNeeded <= gold ? (
                  <span className="nb-ready">You can finish it now — {targetInfo.goldNeeded} g</span>
                ) : (
                  <>
                    <div className="need-track">
                      <div
                        className="need-bar"
                        style={{ width: `${Math.min(100, (gold / Math.max(1, targetInfo.goldNeeded)) * 100)}%` }}
                      />
                    </div>
                    <span className="muted small">
                      {targetInfo.goldNeeded - gold} g to go ({gold} / {targetInfo.goldNeeded})
                    </span>
                  </>
                )
              )}
            </div>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="card-head">
          <h2>Enemy lineup</h2>
          <button className="btn-ghost small" onClick={() => setEditEnemies((v) => !v)}>
            {editEnemies ? 'Done' : picks.enemies.length ? 'Edit' : 'Add enemies'}
          </button>
        </div>
        {enemyHeroes.length === 0 && !editEnemies && (
          <p className="muted small">
            No enemies set — add them (or do it during the draft) to unlock situational item advice.
          </p>
        )}
        {enemyHeroes.length > 0 && (
          <p className="muted small">Click an enemy to see what that hero usually builds.</p>
        )}
        <div className="enemy-strip">
          {enemyHeroes.map((h) => (
            <button
              key={h.id}
              className={expandedEnemy === h.id ? 'enemy-btn open' : 'enemy-btn'}
              title={h.localizedName}
              onClick={() => {
                const next = expandedEnemy === h.id ? null : h.id;
                setExpandedEnemy(next);
                if (next) ensurePopularity(h.id);
              }}
            >
              <img src={h.img} alt={h.localizedName} />
            </button>
          ))}
        </div>
        {expandedEnemyHero && (
          <div className="enemy-build">
            <b>{expandedEnemyHero.localizedName}</b> usually builds:
            {enemyPop === 'loading' && <span className="muted small"> loading…</span>}
            {enemyPop === 'error' && (
              <span className="muted small">
                {' '}couldn’t load —{' '}
                <button className="retry-btn" onClick={() => ensurePopularity(expandedEnemy, true)}>
                  retry
                </button>
              </span>
            )}
            {enemyPop && enemyPop !== 'loading' && enemyPop !== 'error' && (
              <div className="enemy-build-rows">
                {[['mid_game_items', 'Mid'], ['late_game_items', 'Late']].map(([k, label]) => {
                  const list = Object.entries(enemyPop[k] || {})
                    .sort((a, b) => b[1] - a[1])
                    .map(([itemId]) => items[idToKey[itemId]])
                    .filter((it) => it && it.created)
                    .slice(0, 4);
                  return (
                    <div key={k} className="enemy-build-row">
                      <span className="muted small row-label">{label}</span>
                      {list.map((it) => (
                        <span key={it.key} className="mini-item" title={it.name}>
                          {it.img && <img src={it.img} alt="" />}
                          {it.name}
                        </span>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
        {editEnemies && (
          <HeroGrid
            heroes={heroes}
            picks={picks}
            myHeroId={heroId}
            onToggle={(id) => togglePick(id, 'enemies')}
            compact
          />
        )}
        {allyHeroes.length > 0 && (
          <div className="team-row">
            <span className="muted small">Your team:</span>
            <div className="ally-strip">
              {allyHeroes.map((h) => (
                <img key={h.id} src={h.img} alt={h.localizedName} title={h.localizedName} />
              ))}
            </div>
          </div>
        )}
      </div>

      {fired.length > 0 && (
        <div className="panel">
          <h2>Situational — because of their lineup</h2>
          <div className="situ-list">
            {fired.map((f) => (
              <div key={f.id} className="situ">
                <div className="situ-items">
                  {f.items.map((key) => {
                    const it = items[key];
                    return it ? (
                      <ItemCard
                        key={key}
                        item={it}
                        owned={owned.get(key) > 0}
                        affordable={gold != null && it.cost != null && !(owned.get(key) > 0) && gold >= it.cost}
                        onClick={it.created ? () => setTargetKey(key) : undefined}
                      />
                    ) : null;
                  })}
                </div>
                <div className="situ-text">
                  <span>{f.reason}</span>
                  <span className="muted small">they have: {f.matchedNames.join(', ')}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
        </div>

        <div className="game-col">
      <div className="panel">
        <div className="card-head">
          <h2>Popular build {myHero ? `for ${myHero.localizedName}` : ''}</h2>
          <span className="muted small">from recent high-rank matches · ✓ = owned · gold border = can buy now</span>
        </div>
        {!myHero && <p className="muted small">Waiting for your hero pick…</p>}
        {pop === 'loading' && <p className="muted small">Loading item data…</p>}
        {pop === 'error' && (
          <p className="muted small">
            Couldn’t load item data (OpenDota unreachable).{' '}
            <button className="retry-btn" onClick={() => ensurePopularity(heroId, true)}>
              Retry
            </button>
          </p>
        )}
        {stageLists && (
          <div className="stages">
            {stageLists.map((stage) => (
              <div key={stage.label} className={stage.stageIdx === currentStageIdx ? 'stage current' : 'stage'}>
                <h3>{stage.label}{stage.stageIdx === currentStageIdx ? ' · now' : ''}</h3>
                <div className="stage-items">
                  {stage.list.map(({ item }) => (
                    <ItemCard
                      key={item.key}
                      item={item}
                      owned={owned.get(item.key) > 0}
                      affordable={gold != null && item.cost != null && !(owned.get(item.key) > 0) && gold >= item.cost}
                      target={target && target.key === item.key}
                      onClick={item.created ? () => setTargetKey(item.key) : undefined}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
        </div>
      </div>
    </div>
  );
}
