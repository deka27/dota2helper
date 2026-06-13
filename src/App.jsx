import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useGsi } from './hooks/useGsi.js';
import { useAppData } from './hooks/useAppData.js';
import { DRAFT_STATES, LIVE_STATES, gameState, myHeroName } from './lib/gsi.js';
import Header from './components/Header.jsx';
import RolePrompt from './components/RolePrompt.jsx';
import Lobby from './components/Lobby.jsx';
import DraftView from './components/DraftView.jsx';
import GameView from './components/GameView.jsx';

function load(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const data = useAppData();
  const { gsi, dotaActive, connected } = useGsi();

  // A brand-new browser session (helper relaunch / new tab) must NOT inherit the
  // previous game's picks or leftover game state. A mid-session refresh keeps
  // them (the sentinel is already set), so you don't lose picks by refreshing.
  const isNewSession = !sessionStorage.getItem('d2h_session');

  const [role, setRole] = useState(() => load('d2h_role', null));
  const [picks, setPicks] = useState(() =>
    isNewSession ? { enemies: [], allies: [] } : load('d2h_picks', { enemies: [], allies: [] }),
  );
  // Land on the Lobby: confirm Dota is feeding data + pick a role before diving in.
  const [tab, setTab] = useState('lobby');
  const [matchups, setMatchups] = useState({});
  // The Lobby gathers the role on launch, so the modal is only for re-asking
  // mid-session when a new draft begins (and you've already left the lobby).
  const [showRolePrompt, setShowRolePrompt] = useState(false);
  const prevStateRef = useRef(null);
  const matchIdRef = useRef(isNewSession ? null : load('d2h_matchid', null));

  // Fresh session: forget the old match's server-side state and stamp the
  // session so later refreshes are treated as continuations.
  useEffect(() => {
    if (isNewSession) {
      sessionStorage.setItem('d2h_session', '1');
      localStorage.removeItem('d2h_matchid');
      fetch('/api/reset', { method: 'POST' }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    localStorage.setItem('d2h_role', JSON.stringify(role));
  }, [role]);
  useEffect(() => {
    localStorage.setItem('d2h_picks', JSON.stringify(picks));
  }, [picks]);

  // Once Dota stops posting (game closed, demo ended), stop treating the last
  // payload as live — otherwise you stay "Juggernaut" forever.
  const liveGsi = dotaActive ? gsi : null;

  const myHero = useMemo(() => {
    const name = myHeroName(liveGsi);
    return name ? data.heroesByName.get(name) || null : null;
  }, [liveGsi, data.heroesByName]);

  // Auto-switch tabs on draft/game transitions and reset picks when a new
  // match's draft begins (matchid changes).
  const gs = gameState(gsi);
  useEffect(() => {
    const prev = prevStateRef.current;
    if (gs !== prev) {
      prevStateRef.current = gs;
      // The lobby is a deliberate gate — don't yank the user out of it; they
      // leave by pressing Enter. Auto-switching only applies once they're in.
      if (tab !== 'lobby') {
        if (gs && DRAFT_STATES.has(gs) && (!prev || !DRAFT_STATES.has(prev))) setTab('draft');
        if (gs && LIVE_STATES.has(gs) && (!prev || !LIVE_STATES.has(prev))) setTab('game');
      }
    }
    const matchid = gsi?.map?.matchid;
    if (matchid && matchid !== matchIdRef.current) {
      matchIdRef.current = matchid;
      localStorage.setItem('d2h_matchid', JSON.stringify(matchid));
      if (gs === 'DOTA_GAMERULES_STATE_HERO_SELECTION') {
        setPicks({ enemies: [], allies: [] });
        // The lobby already shows the role picker; only the modal needs a nudge.
        if (tab !== 'lobby') setShowRolePrompt(true);
      }
    }
  }, [gs, gsi, tab]);

  function closeRolePrompt() {
    sessionStorage.setItem('d2h_role_prompted', '1');
    setShowRolePrompt(false);
  }

  function pickRole(n) {
    setRole(n);
    closeRolePrompt();
  }

  // Pull matchup data for each enemy as it gets picked (cached server-side).
  useEffect(() => {
    for (const id of picks.enemies) {
      if (matchups[id] !== undefined) continue;
      setMatchups((m) => ({ ...m, [id]: 'loading' }));
      fetch(`/api/matchups/${id}`)
        .then((r) => {
          if (!r.ok) throw new Error('matchup fetch failed');
          return r.json();
        })
        .then((rows) => setMatchups((m) => ({ ...m, [id]: rows })))
        .catch(() => setMatchups((m) => ({ ...m, [id]: 'error' })));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picks.enemies]);

  function togglePick(heroId, side) {
    setPicks((p) => {
      const other = side === 'enemies' ? 'allies' : 'enemies';
      if (p[side].includes(heroId)) {
        return { ...p, [side]: p[side].filter((id) => id !== heroId) };
      }
      const limit = side === 'enemies' ? 5 : 4;
      if (p[side].length >= limit) return p;
      return {
        ...p,
        [side]: [...p[side], heroId],
        [other]: p[other].filter((id) => id !== heroId),
      };
    });
  }

  function enterFromLobby(target) {
    sessionStorage.setItem('d2h_role_prompted', '1');
    setTab(target);
  }

  function clearPicks() {
    setPicks({ enemies: [], allies: [] });
    setTab('lobby'); // back to the front door for the next game
    // Also drop any lingering game state on the server (post-game leftovers).
    fetch('/api/reset', { method: 'POST' }).catch(() => {});
  }

  if (data.error) {
    return (
      <div className="splash">
        <h2>Could not load hero data</h2>
        <p>{data.error}</p>
        <p className="muted">
          The server fetches hero/item stats from OpenDota on first run — check your internet
          connection and that the server is running, then refresh.
        </p>
      </div>
    );
  }
  if (data.loading) {
    return <div className="splash"><h2>Loading hero data…</h2></div>;
  }

  return (
    <div className="app">
      <Header
        connected={connected}
        dotaActive={dotaActive}
        role={role}
        setRole={setRole}
        tab={tab}
        setTab={setTab}
        onNewGame={clearPicks}
      />
      {showRolePrompt && tab !== 'lobby' && (
        <RolePrompt current={role} onPick={pickRole} onClose={role ? closeRolePrompt : null} />
      )}
      <main>
        {tab === 'lobby' && (
          <Lobby
            connected={connected}
            dotaActive={dotaActive}
            gsi={liveGsi}
            role={role}
            onPickRole={setRole}
            myHero={myHero}
            onEnter={enterFromLobby}
          />
        )}
        {tab === 'draft' && (
          <DraftView
            heroes={data.heroes}
            heroesById={data.heroesById}
            role={role}
            picks={picks}
            togglePick={togglePick}
            matchups={matchups}
            myHero={myHero}
          />
        )}
        {tab === 'game' && (
          <GameView
            gsi={liveGsi}
            dotaActive={dotaActive}
            myHero={myHero}
            picks={picks}
            togglePick={togglePick}
            heroesById={data.heroesById}
            heroes={data.heroes}
            items={data.items}
            idToKey={data.idToKey}
            rules={data.rules}
            role={role}
          />
        )}
      </main>
    </div>
  );
}
