// Helpers for reading Dota's GSI payload.

export const DRAFT_STATES = new Set([
  'DOTA_GAMERULES_STATE_HERO_SELECTION',
  'DOTA_GAMERULES_STATE_STRATEGY_TIME',
  'DOTA_GAMERULES_STATE_TEAM_SHOWCASE',
  'DOTA_GAMERULES_STATE_WAIT_FOR_MAP_TO_LOAD',
]);

export const LIVE_STATES = new Set([
  'DOTA_GAMERULES_STATE_PRE_GAME',
  'DOTA_GAMERULES_STATE_GAME_IN_PROGRESS',
]);

export function gameState(gsi) {
  return gsi?.map?.game_state || null;
}

export function isPostGame(gsi) {
  return gameState(gsi) === 'DOTA_GAMERULES_STATE_POST_GAME';
}

const GAME_STATE_LABELS = {
  DOTA_GAMERULES_STATE_INIT: 'Initializing',
  DOTA_GAMERULES_STATE_WAIT_FOR_PLAYERS_TO_LOAD: 'Loading players',
  DOTA_GAMERULES_STATE_CUSTOM_GAME_SETUP: 'Game setup',
  DOTA_GAMERULES_STATE_HERO_SELECTION: 'Hero selection',
  DOTA_GAMERULES_STATE_STRATEGY_TIME: 'Strategy time',
  DOTA_GAMERULES_STATE_TEAM_SHOWCASE: 'Team showcase',
  DOTA_GAMERULES_STATE_WAIT_FOR_MAP_TO_LOAD: 'Loading map',
  DOTA_GAMERULES_STATE_PRE_GAME: 'Pre-game',
  DOTA_GAMERULES_STATE_GAME_IN_PROGRESS: 'Game in progress',
  DOTA_GAMERULES_STATE_POST_GAME: 'Post-game',
  DOTA_GAMERULES_STATE_DISCONNECT: 'Disconnected',
};

/** Human-readable game phase, e.g. "Hero selection". */
export function humanGameState(gsi) {
  const gs = gameState(gsi);
  if (!gs) return null;
  return GAME_STATE_LABELS[gs] || gs.replace('DOTA_GAMERULES_STATE_', '');
}

/** The match id from GSI, or null if absent / not assigned yet (it's "0" in some lobbies). */
export function matchId(gsi) {
  const id = gsi?.map?.matchid;
  if (!id || id === '0' || id === 0) return null;
  return String(id);
}

/** Short hero name ("juggernaut") of the hero you're playing, or null. */
export function myHeroName(gsi) {
  const name = gsi?.hero?.name;
  if (!name) return null;
  return name.replace('npc_dota_hero_', '');
}

/**
 * Map of item key -> how many you own (inventory + backpack + stash).
 * Counts matter: Battle Fury needs two Broadswords.
 */
export function ownedItemCounts(gsi) {
  const owned = new Map();
  const items = gsi?.items;
  if (!items) return owned;
  for (const slot of Object.values(items)) {
    const name = slot?.name;
    if (name && name !== 'empty') {
      const key = name.replace('item_', '');
      owned.set(key, (owned.get(key) || 0) + 1);
    }
  }
  return owned;
}

export function formatClock(seconds) {
  if (seconds == null) return '--:--';
  const sign = seconds < 0 ? '-' : '';
  const s = Math.abs(Math.trunc(seconds));
  return `${sign}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
