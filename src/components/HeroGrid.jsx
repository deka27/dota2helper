import React, { useMemo, useState } from 'react';

const ATTRS = [
  { key: 'str', label: 'Strength' },
  { key: 'agi', label: 'Agility' },
  { key: 'int', label: 'Intelligence' },
  { key: 'all', label: 'Universal' },
];

export default function HeroGrid({ heroes, picks, myHeroId, onToggle, compact = false }) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return heroes;
    return heroes.filter((h) => h.localizedName.toLowerCase().includes(q));
  }, [heroes, search]);

  const groups = useMemo(() => {
    const byAttr = { str: [], agi: [], int: [], all: [] };
    for (const h of filtered) {
      (byAttr[h.primaryAttr] || byAttr.all).push(h);
    }
    for (const arr of Object.values(byAttr)) {
      arr.sort((a, b) => a.localizedName.localeCompare(b.localizedName));
    }
    return byAttr;
  }, [filtered]);

  const enemySet = new Set(picks.enemies);
  const allySet = new Set(picks.allies);

  return (
    <div className={compact ? 'hero-grid compact' : 'hero-grid'}>
      <input
        className="search"
        placeholder="Search hero…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {ATTRS.map((attr) => (
        groups[attr.key].length > 0 && (
          <section key={attr.key}>
            <h3 className={`attr-h attr-${attr.key}`}>{attr.label}</h3>
            <div className="tiles">
              {groups[attr.key].map((h) => {
                const cls = [
                  'tile',
                  enemySet.has(h.id) ? 'is-enemy' : '',
                  allySet.has(h.id) ? 'is-ally' : '',
                  h.id === myHeroId ? 'is-me' : '',
                ].join(' ');
                return (
                  <button
                    key={h.id}
                    className={cls}
                    title={`${h.localizedName} — pos ${h.positions.join('/')}`}
                    onClick={() => onToggle(h.id)}
                  >
                    <img src={h.img} alt={h.localizedName} loading="lazy" />
                    <span className="tile-name">{h.localizedName}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )
      ))}
    </div>
  );
}
