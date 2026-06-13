import React, { useEffect } from 'react';
import { ROLES } from '../lib/roles.js';

export default function RolePrompt({ current, onPick, onClose }) {
  // Esc keeps the current role (only possible once a role exists).
  useEffect(() => {
    if (!onClose) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="overlay" onClick={onClose || undefined}>
      <div className="role-prompt" onClick={(e) => e.stopPropagation()}>
        <h2>{current ? 'What role this game?' : 'What role are you queuing?'}</h2>
        <p className="muted">
          Hero suggestions are filtered and scored for this position. You can change it any
          time in the top bar.
        </p>
        <div className="role-cards">
          {ROLES.map((r) => (
            <button
              key={r.n}
              className={r.n === current ? 'role-card current' : 'role-card'}
              onClick={() => onPick(r.n)}
            >
              <span className="role-num">{r.n}</span>
              <span className="role-name">{r.name}</span>
              <span className="role-blurb">{r.blurb}</span>
            </button>
          ))}
        </div>
        {onClose && (
          <button className="btn-ghost role-keep" onClick={onClose}>
            Keep pos {current} (Esc)
          </button>
        )}
      </div>
    </div>
  );
}
