import { useEffect, useMemo, useState } from 'react';

/** One-time load of hero list, item constants and situational rules. */
export function useAppData() {
  const [heroes, setHeroes] = useState(null);
  const [itemData, setItemData] = useState(null);
  const [rules, setRules] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const [h, i, r] = await Promise.all([
          fetch('/api/heroes').then((res) => {
            if (!res.ok) throw new Error('hero data unavailable (is the internet up?)');
            return res.json();
          }),
          fetch('/api/items').then((res) => {
            if (!res.ok) throw new Error('item data unavailable');
            return res.json();
          }),
          fetch('/api/item-rules').then((res) => res.json()),
        ]);
        if (!alive) return;
        setHeroes(h);
        setItemData(i);
        setRules(r.rules || []);
      } catch (err) {
        if (alive) setError(String(err.message || err));
      }
    }
    load();
    return () => {
      alive = false;
    };
  }, []);

  const heroesById = useMemo(() => {
    const m = new Map();
    for (const h of heroes || []) m.set(h.id, h);
    return m;
  }, [heroes]);

  const heroesByName = useMemo(() => {
    const m = new Map();
    for (const h of heroes || []) m.set(h.name, h);
    return m;
  }, [heroes]);

  return {
    heroes,
    heroesById,
    heroesByName,
    items: itemData ? itemData.items : null,
    idToKey: itemData ? itemData.idToKey : null,
    rules,
    loading: !error && !(heroes && itemData && rules),
    error,
  };
}
