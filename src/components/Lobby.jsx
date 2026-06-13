import React from 'react';
import { ROLES } from '../lib/roles.js';
import {
  DRAFT_STATES,
  LIVE_STATES,
  gameState,
  humanGameState,
  matchId,
  formatClock,
  isPostGame,
} from '../lib/gsi.js';

export default function Lobby({ connected, dotaActive, gsi, role, onPickRole, myHero, onEnter }) {
  const gs = gameState(gsi);
  const inGame = gs && LIVE_STATES.has(gs);
  const inDraft = gs && DRAFT_STATES.has(gs);

  let status;
  if (!connected) status = { cls: 'red', text: 'Helper server offline' };
  else if (dotaActive) status = { cls: 'green', text: 'Dota 2 connected' };
  else status = { cls: 'amber', text: 'Waiting for Dota 2…' };

  const enterTarget = inGame ? 'game' : 'draft';
  const enterLabel = inGame ? 'Open in-game →' : inDraft ? 'Open draft →' : 'Open draft →';

  return (
    <div className="lobby">
      <div className="lobby-card">
        <div className="lobby-logo">⚔</div>
        <h1>Dota 2 Helper</h1>

        <div className={`conn conn-${status.cls}`}>
          <span className="conn-dot" />
          <span>{status.text}</span>
        </div>

        {dotaActive ? (
          <div className="session">
            <div className="session-row">
              <span className="k">Game session</span>
              <span className="v">{matchId(gsi) ? `#${matchId(gsi)}` : gs ? 'not assigned yet' : '—'}</span>
            </div>
            <div className="session-row">
              <span className="k">Phase</span>
              <span className="v">{humanGameState(gsi) || 'In menu (idle)'}</span>
            </div>
            {myHero && (
              <div className="session-row">
                <span className="k">Your hero</span>
                <span className="v">{myHero.localizedName}</span>
              </div>
            )}
            {gs && (LIVE_STATES.has(gs) || isPostGame(gsi)) && gsi?.map?.clock_time != null && (
              <div className="session-row">
                <span className="k">Clock</span>
                <span className="v">{formatClock(gsi.map.clock_time)}</span>
              </div>
            )}
          </div>
        ) : (
          <p className="lobby-hint muted">
            {connected ? (
              <>
                Waiting for Dota 2. Note: Dota only starts sending data once you’ve{' '}
                <b>loaded into a game</b> — a match, bot game, or even Demo Hero. Sitting at the
                main menu won’t connect on a fresh launch (that’s normal). Make sure the{' '}
                <code>-gamestateintegration</code> launch option is set. You can pick your role now.
              </>
            ) : (
              <>The helper server isn’t reachable. If you opened this page by hand, run{' '}
                <code>start.bat</code> first.</>
            )}
          </p>
        )}

        <div className="lobby-roles">
          <div className="lobby-roles-label">Your role this game</div>
          <div className="role-cards">
            {ROLES.map((r) => (
              <button
                key={r.n}
                className={r.n === role ? 'role-card current' : 'role-card'}
                onClick={() => onPickRole(r.n)}
              >
                <span className="role-num">{r.n}</span>
                <span className="role-name">{r.name}</span>
                <span className="role-blurb">{r.blurb}</span>
              </button>
            ))}
          </div>
        </div>

        <button className="lobby-enter" onClick={() => onEnter(enterTarget)}>
          {enterLabel}
        </button>
        {!role && (
          <p className="muted small lobby-foot">
            Tip: pick a role to tailor the hero suggestions. You can change it any time up top.
          </p>
        )}
      </div>
    </div>
  );
}
