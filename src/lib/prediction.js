// "Draft edge" — a deliberately modest read on which side the *draft* favours.
//
// It reuses the same OpenDota matchup data the suggester already fetches: for
// every (your hero, enemy hero) pair we know your hero's winrate into theirs.
// The average of those is the core signal, nudged by solo winrates and a small
// composition term. We clamp the result to a believable band because draft
// explains only a sliver of pub outcomes — skill and play dominate. This is a
// lean, not a prophecy.
import { analyzeTeamNeeds } from './scoring.js';

const MIN_GAMES = 25;

function avgWinrate(ids, heroesById) {
  const v = ids
    .map((id) => heroesById.get(id)?.pubWinrate)
    .filter((x) => typeof x === 'number');
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0.5;
}

export function draftEdge({ allyIds = [], enemyIds = [], myHeroId = null, matchupsByEnemy = {}, heroesById }) {
  const allies = [...new Set([...allyIds, ...(myHeroId ? [myHeroId] : [])])];
  if (allies.length === 0 || enemyIds.length === 0) return null;

  // 1) Cross-team matchups (the main signal).
  let wrSum = 0;
  let pairs = 0;
  let worst = null;
  let best = null;
  for (const eId of enemyIds) {
    const rows = matchupsByEnemy[eId];
    if (!Array.isArray(rows)) continue; // 'loading' / 'error' / not fetched
    const byHero = new Map(rows.map((r) => [r.hero_id, r]));
    for (const aId of allies) {
      const row = byHero.get(aId);
      if (!row || (row.games_played || 0) < MIN_GAMES) continue;
      const allyWr = 1 - row.wins / row.games_played; // your hero's winrate vs this enemy
      wrSum += allyWr;
      pairs += 1;
      const rec = { allyId: aId, enemyId: eId, wr: allyWr, adv: allyWr - 0.5 };
      if (!best || rec.adv > best.adv) best = rec;
      if (!worst || rec.adv < worst.adv) worst = rec;
    }
  }
  const matchupMean = pairs ? wrSum / pairs : 0.5;

  // 2) Solo winrate delta (secondary) and 3) composition gaps (minor).
  const soloDelta = avgWinrate(allies, heroesById) - avgWinrate(enemyIds, heroesById);
  const allyHeroes = allies.map((id) => heroesById.get(id)).filter(Boolean);
  const enemyHeroes = enemyIds.map((id) => heroesById.get(id)).filter(Boolean);
  const needsDelta = analyzeTeamNeeds(allyHeroes).length - analyzeTeamNeeds(enemyHeroes).length;

  let p =
    0.5 +
    (matchupMean - 0.5) * 0.9 + // matchups lead
    soloDelta * 0.5 + // small solo-strength nudge
    needsDelta * -0.01; // each unmet comp gap on your side: tiny handicap
  p = Math.max(0.35, Math.min(0.65, p)); // honest band — draft rarely swings further

  const confidence =
    pairs >= 12 && allies.length >= 3 && enemyIds.length >= 3
      ? 'high'
      : pairs >= 4
        ? 'medium'
        : 'low';

  return {
    pct: Math.round(p * 100),
    confidence,
    pairs,
    alliesKnown: allies.length,
    enemiesKnown: enemyIds.length,
    best,
    worst,
  };
}
