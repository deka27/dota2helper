// Single place for knobs shared by the server and helper scripts.
export const PORT = 53300;

// Must match the token in the gamestate_integration cfg installed into Dota.
export const GSI_AUTH_TOKEN = 'dota2helper-local';

export const OPENDOTA_BASE = 'https://api.opendota.com/api';
export const STEAM_CDN = 'https://cdn.cloudflare.steamstatic.com';

// How long cached OpenDota responses stay fresh (hours).
export const CACHE_TTL_HOURS = {
  heroes: 24 * 3,
  constants: 24 * 7,
  matchups: 24 * 7,
  itemPopularity: 24 * 7,
};
