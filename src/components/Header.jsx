import React from 'react';
import { ROLES } from '../lib/roles.js';

export default function Header({ connected, dotaActive, role, setRole, tab, setTab, onNewGame }) {
  const status = !connected
    ? { cls: 'dot-red', text: 'server offline' }
    : dotaActive
      ? { cls: 'dot-green', text: 'Dota connected' }
      : { cls: 'dot-amber', text: 'waiting for Dota' };

  return (
    <header className="header">
      <div className="brand">
        <span className="logo">⚔</span>
        <span className="brand-name">Dota 2 Helper</span>
        <span className="status" title="GSI connection status">
          <span className={`dot ${status.cls}`} />
          {status.text}
        </span>
      </div>

      <nav className="tabs">
        <button className={tab === 'lobby' ? 'tab active' : 'tab'} onClick={() => setTab('lobby')}>
          Lobby
        </button>
        <button className={tab === 'draft' ? 'tab active' : 'tab'} onClick={() => setTab('draft')}>
          Draft
        </button>
        <button className={tab === 'game' ? 'tab active' : 'tab'} onClick={() => setTab('game')}>
          In-game
        </button>
      </nav>

      <div className="header-right">
        <div className="role-picker" title="Your role this game">
          <span className="role-label">Role</span>
          {ROLES.map((r) => (
            <button
              key={r.n}
              title={r.title}
              className={role === r.n ? 'role-btn active' : 'role-btn'}
              onClick={() => setRole(r.n)}
            >
              {r.n}
            </button>
          ))}
        </div>
        <button className="btn-ghost" onClick={onNewGame} title="Clear all picked heroes">
          New game
        </button>
      </div>
    </header>
  );
}
