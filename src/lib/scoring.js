// Draft suggestion scoring.
//
// For every enemy hero we have OpenDota matchup data *from the enemy's
// perspective*: an array of { hero_id, games_played, wins }. A candidate's
// winrate against that enemy is therefore 1 - wins/games for the candidate's
// row. The score blends the candidate's overall pub winrate with how much
// better than usual it performs into the picked enemies.

const MIN_GAMES = 25; // ignore matchup samples smaller than this
const NEED_BONUS = 2.5; // score points for filling a gap in your team's comp

/**
 * What your team (allies + you, when known) is missing, based on hero tags.
 * Only speaks up once 2+ teammates are picked, and only about the two things
 * the tag data supports well: damage balance and disable coverage.
 */
export function analyzeTeamNeeds(allyHeroes) {
  if (allyHeroes.length < 2) return [];
  const count = (tag) => allyHeroes.filter((h) => (h.tags || []).includes(tag)).length;
  const needs = [];
  const magic = count('magicBurst');
  const physical = count('physical');
  if (magic >= 2 && physical === 0) needs.push({ tag: 'physical', label: 'physical damage' });
  if (physical >= 2 && magic === 0) needs.push({ tag: 'magicBurst', label: 'magic damage' });
  if (count('heavyControl') === 0) needs.push({ tag: 'heavyControl', label: 'disables / initiation' });
  return needs;
}

// Score one hero against the picked enemies: blended pub-winrate + matchup
// advantage + comp-need bonus, with the matchup vs% lines collected as `reasons`.
function scoreHero(h, vsMaps, heroesById, needs) {
  const basePts = (h.pubWinrate - 0.5) * 100;
  let matchupPts = 0;
  const reasons = [];

  for (const { enemyId, map } of vsMaps) {
    const entry = map.get(h.id);
    if (!entry) continue;
    const advPts = (entry.wr - h.pubWinrate) * 100;
    const shrink = entry.games / (entry.games + 80);
    matchupPts += advPts * shrink;
    const enemy = heroesById.get(enemyId);
    if (enemy && Math.abs(advPts) >= 1.5) {
      reasons.push({
        good: advPts > 0,
        adv: advPts,
        text: `${(entry.wr * 100).toFixed(0)}% vs ${enemy.localizedName}`,
      });
    }
  }

  reasons.sort((a, b) => Math.abs(b.adv) - Math.abs(a.adv));
  const top = reasons.slice(0, 3);
  if (h.pubWinrate >= 0.525) {
    top.push({ good: true, adv: 0, text: 'strong this patch' });
  }

  let needPts = 0;
  for (const need of needs) {
    if ((h.tags || []).includes(need.tag)) {
      needPts += NEED_BONUS;
      top.push({ good: true, adv: 0, text: `fills: ${need.label}` });
    }
  }

  return {
    hero: h,
    score: basePts * 0.6 + matchupPts * 1.2 + needPts,
    matchupPts,
    reasons: top,
    badReasons: reasons.filter((r) => !r.good).sort((a, b) => a.adv - b.adv).slice(0, 3),
  };
}

export function scoreCandidates({ heroes, role, enemyIds, allyIds, myHeroId, matchupsByEnemy, heroesById }) {
  const taken = new Set([...enemyIds, ...allyIds]);
  if (myHeroId) taken.add(myHeroId);

  const allyHeroes = [...allyIds, ...(myHeroId ? [myHeroId] : [])]
    .map((id) => heroesById.get(id))
    .filter(Boolean);
  const needs = analyzeTeamNeeds(allyHeroes);

  const pool = heroes.filter(
    (h) => !taken.has(h.id) && (!role || h.positions.includes(role)),
  );

  // enemyId -> Map(candidateId -> candidate winrate vs that enemy)
  const vsMaps = [];
  for (const enemyId of enemyIds) {
    const rows = matchupsByEnemy[enemyId];
    if (!Array.isArray(rows)) continue;
    const m = new Map();
    for (const row of rows) {
      if ((row.games_played || 0) >= MIN_GAMES) {
        m.set(row.hero_id, {
          wr: 1 - row.wins / row.games_played,
          games: row.games_played,
        });
      }
    }
    vsMaps.push({ enemyId, map: m });
  }

  const results = pool.map((h) => scoreHero(h, vsMaps, heroesById, needs));

  results.sort((a, b) => b.score - a.score);
  const suggestions = results.slice(0, 12);
  const suggestedIds = new Set(suggestions.map((s) => s.hero.id));

  // "Avoid" = heroes for your role that match up badly into the picked enemies.
  // Only meaningful once an enemy is on the board, and we require a clearly
  // negative matchup (not just a slightly-below-average hero).
  const avoid = enemyIds.length
    ? results
        .filter((r) => r.matchupPts <= -1.5 && r.badReasons.length && !suggestedIds.has(r.hero.id))
        .sort((a, b) => a.matchupPts - b.matchupPts)
        .slice(0, 6)
    : [];

  // Your own picked hero, scored the same way, so the UI can show how YOUR pick
  // fares vs the lineup (it's kept out of `suggestions`, which are alternatives).
  const myHeroEntry = myHeroId ? heroesById.get(myHeroId) : null;
  const mine = myHeroEntry ? scoreHero(myHeroEntry, vsMaps, heroesById, needs) : null;

  return { suggestions, avoid, needs, mine };
}
