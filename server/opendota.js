import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OPENDOTA_BASE, CACHE_TTL_HOURS } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(__dirname, '..', 'data-cache');
fs.mkdirSync(CACHE_DIR, { recursive: true });

function cachePath(name) {
  return path.join(CACHE_DIR, `${name}.json`);
}

function readCache(name, maxAgeHours) {
  try {
    const file = cachePath(name);
    const stat = fs.statSync(file);
    const ageHours = (Date.now() - stat.mtimeMs) / 36e5;
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { data, fresh: ageHours < maxAgeHours };
  } catch {
    return null;
  }
}

function writeCache(name, data) {
  try {
    fs.writeFileSync(cachePath(name), JSON.stringify(data));
  } catch (err) {
    console.warn(`[opendota] failed to write cache ${name}:`, err.message);
  }
}

// In-flight dedupe so parallel UI requests don't double-hit OpenDota.
const inflight = new Map();

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'dota2helper-local' } });
  if (res.status === 429) {
    // Free tier rate limit — wait once and retry.
    await new Promise((r) => setTimeout(r, 2500));
    const retry = await fetch(url, { headers: { 'User-Agent': 'dota2helper-local' } });
    if (!retry.ok) throw new Error(`OpenDota ${retry.status} for ${url}`);
    return retry.json();
  }
  if (!res.ok) throw new Error(`OpenDota ${res.status} for ${url}`);
  return res.json();
}

/**
 * Fetch an OpenDota endpoint with a disk cache.
 * Stale cache is still returned if the network fails — the app keeps working offline.
 */
async function cached(name, urlPath, maxAgeHours) {
  const hit = readCache(name, maxAgeHours);
  if (hit && hit.fresh) return hit.data;

  const key = name;
  if (inflight.has(key)) return inflight.get(key);

  const promise = (async () => {
    try {
      const data = await fetchJson(`${OPENDOTA_BASE}${urlPath}`);
      writeCache(name, data);
      return data;
    } catch (err) {
      if (hit) {
        console.warn(`[opendota] using stale cache for ${name}: ${err.message}`);
        return hit.data;
      }
      throw err;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, promise);
  return promise;
}

export function getHeroStats() {
  return cached('heroStats', '/heroStats', CACHE_TTL_HOURS.heroes);
}

export function getItemConstants() {
  return cached('items', '/constants/items', CACHE_TTL_HOURS.constants);
}

export function getItemIds() {
  return cached('item_ids', '/constants/item_ids', CACHE_TTL_HOURS.constants);
}

export function getMatchups(heroId) {
  const id = Number(heroId);
  if (!Number.isInteger(id) || id <= 0) throw new Error(`bad hero id: ${heroId}`);
  return cached(`matchups-${id}`, `/heroes/${id}/matchups`, CACHE_TTL_HOURS.matchups);
}

export function getItemPopularity(heroId) {
  const id = Number(heroId);
  if (!Number.isInteger(id) || id <= 0) throw new Error(`bad hero id: ${heroId}`);
  return cached(`itempop-${id}`, `/heroes/${id}/itemPopularity`, CACHE_TTL_HOURS.itemPopularity);
}
