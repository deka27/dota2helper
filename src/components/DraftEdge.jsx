import React from 'react';

const CONF_LABEL = {
  low: 'low confidence',
  medium: 'fair confidence',
  high: 'good confidence',
};

export default function DraftEdge({ edge, heroesById }) {
  if (!edge) return null;
  const you = edge.pct;
  const them = 100 - you;
  const lean = you >= 53 ? 'you' : you <= 47 ? 'them' : 'even';

  const leanText =
    lean === 'even'
      ? 'Roughly even on paper.'
      : lean === 'you'
        ? 'Your draft has the matchup edge.'
        : 'Their draft has the matchup edge.';

  const worstName = edge.worst && heroesById.get(edge.worst.allyId)?.localizedName;
  const worstEnemy = edge.worst && heroesById.get(edge.worst.enemyId)?.localizedName;

  return (
    <div className="edge">
      <div className="edge-head">
        <span>Draft edge</span>
        <span className="muted small">{CONF_LABEL[edge.confidence]}</span>
      </div>
      <div className="edge-bar">
        <div className="edge-you" style={{ width: `${you}%` }}>{you}%</div>
        <div className="edge-them" style={{ width: `${them}%` }}>{them}%</div>
      </div>
      <div className="edge-labels">
        <span className="you">Your team</span>
        <span className="them">Enemy</span>
      </div>
      <p className="edge-note muted small">
        {leanText} Draft only — skill and play decide the rest.
      </p>
      {edge.confidence === 'low' && (
        <p className="muted small">Add your own team’s heroes (My team) for a sharper read.</p>
      )}
      {edge.worst && edge.worst.adv <= -0.04 && worstName && worstEnemy && (
        <p className="muted small">
          Toughest lane: {worstName} into {worstEnemy} ({Math.round(edge.worst.wr * 100)}%).
        </p>
      )}
    </div>
  );
}
