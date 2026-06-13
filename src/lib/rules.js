// Situational item rules engine: which rules fire given the enemy lineup,
// your role and your hero. Rules live in data/item-rules.json.

export function situationalItems({ rules, enemyHeroes, role, myHero }) {
  if (!rules || enemyHeroes.length === 0) return [];

  const fired = [];
  for (const rule of rules) {
    if (role && rule.roles && !rule.roles.includes(role)) continue;
    if (rule.attackType && myHero && myHero.attackType !== rule.attackType) continue;

    const matched = enemyHeroes.filter((e) => (e.tags || []).some((t) => rule.tags.includes(t)));
    if (matched.length < (rule.minCount || 1)) continue;

    fired.push({
      id: rule.id,
      items: rule.items,
      reason: rule.reason,
      priority: rule.priority || 2,
      matchedNames: matched.map((m) => m.localizedName),
    });
  }
  fired.sort((a, b) => a.priority - b.priority);
  return fired;
}
