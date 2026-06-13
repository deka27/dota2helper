import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import { PORT, GSI_AUTH_TOKEN, STEAM_CDN } from './config.js';
import {
  getHeroStats,
  getItemConstants,
  getItemIds,
  getMatchups,
  getItemPopularity,
} from './opendota.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

const app = express();
// GSI payloads with abilities/items subscribed can be large.
app.use(express.json({ limit: '10mb' }));

// ---------------------------------------------------------------------------
// Game State Integration: Dota 2 POSTs the live game state here.
// ---------------------------------------------------------------------------
let latestGsi = null;
let latestGsiAt = 0;
let warnedBadToken = false;

app.post('/gsi', (req, res) => {
  const body = req.body || {};
  const token = body.auth && body.auth.token;
  if (GSI_AUTH_TOKEN && token !== GSI_AUTH_TOKEN) {
    if (!warnedBadToken) {
      warnedBadToken = true;
      console.warn('[gsi] received a post with a wrong/missing auth token — ignoring. ' +
        'Re-run "npm run setup" if you changed the token.');
    }
    return res.status(401).end();
  }
  latestGsi = body;
  latestGsiAt = Date.now();
  broadcast({ type: 'gsi', state: latestGsi, receivedAt: latestGsiAt });
  res.json({ ok: true });
});

app.get('/api/state', (_req, res) => {
  res.json({ state: latestGsi, receivedAt: latestGsiAt });
});

// "New game" in the UI: forget the last game state (e.g. leftover demo data).
app.post('/api/reset', (_req, res) => {
  latestGsi = null;
  latestGsiAt = 0;
  broadcast({ type: 'gsi', state: null, receivedAt: 0 });
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Data endpoints (OpenDota + local metadata), consumed by the UI.
// ---------------------------------------------------------------------------
function readDataFile(name) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', name), 'utf8'));
}

const ROLE_FALLBACK_POSITIONS = {
  Carry: [1],
  Nuker: [2],
  Initiator: [3],
  Durable: [3],
  Disabler: [4],
  Support: [4, 5],
};

function cdnUrl(p) {
  if (!p) return null;
  return p.startsWith('http') ? p : `${STEAM_CDN}${p}`;
}

// Hero list enriched with our curated positions/tags. Heroes missing from
// hero-meta.json (e.g. brand-new releases) get positions guessed from
// OpenDota's role tags so the app never breaks on a new patch.
app.get('/api/heroes', async (_req, res) => {
  try {
    const [stats] = await Promise.all([getHeroStats()]);
    let meta = {};
    try {
      meta = readDataFile('hero-meta.json');
    } catch (err) {
      console.warn('[data] hero-meta.json missing/unreadable:', err.message);
    }
    const heroes = stats.map((h) => {
      const shortName = (h.name || '').replace('npc_dota_hero_', '');
      const m = meta[shortName] || {};
      let positions = m.pos;
      if (!positions || positions.length === 0) {
        const set = new Set();
        for (const r of h.roles || []) {
          for (const p of ROLE_FALLBACK_POSITIONS[r] || []) set.add(p);
        }
        positions = set.size ? [...set].sort() : [1, 2, 3, 4, 5];
      }
      // Pub winrate across all ranked brackets (fields "1_pick".."8_pick").
      let picks = 0;
      let wins = 0;
      for (let b = 1; b <= 8; b++) {
        picks += h[`${b}_pick`] || 0;
        wins += h[`${b}_win`] || 0;
      }
      if (!picks) {
        picks = h.pub_pick || 0;
        wins = h.pub_win || 0;
      }
      return {
        id: h.id,
        name: shortName,
        localizedName: h.localized_name,
        primaryAttr: h.primary_attr, // str | agi | int | all
        attackType: h.attack_type,
        img: cdnUrl(h.img),
        icon: cdnUrl(h.icon),
        positions,
        tags: m.tags || [],
        pubPicks: picks,
        pubWinrate: picks ? wins / picks : 0.5,
      };
    });
    res.json(heroes);
  } catch (err) {
    console.error('[api/heroes]', err);
    res.status(502).json({ error: String(err.message || err) });
  }
});

app.get('/api/items', async (_req, res) => {
  try {
    const [items, itemIds] = await Promise.all([getItemConstants(), getItemIds()]);
    const byKey = {};
    for (const [key, it] of Object.entries(items)) {
      byKey[key] = {
        key,
        name: it.dname || key,
        cost: it.cost ?? null,
        qual: it.qual || null,
        created: !!it.created,
        components: Array.isArray(it.components) && it.components.length ? it.components : null,
        img: cdnUrl(it.img),
      };
    }
    res.json({ items: byKey, idToKey: itemIds });
  } catch (err) {
    console.error('[api/items]', err);
    res.status(502).json({ error: String(err.message || err) });
  }
});

app.get('/api/item-rules', (_req, res) => {
  try {
    res.json(readDataFile('item-rules.json'));
  } catch (err) {
    res.status(500).json({ error: String(err.message || err) });
  }
});

// Matchups for one hero, from that hero's perspective:
// [{ hero_id, games_played, wins }]
app.get('/api/matchups/:heroId', async (req, res) => {
  try {
    res.json(await getMatchups(req.params.heroId));
  } catch (err) {
    console.error('[api/matchups]', err.message);
    res.status(502).json({ error: String(err.message || err) });
  }
});

app.get('/api/item-popularity/:heroId', async (req, res) => {
  try {
    res.json(await getItemPopularity(req.params.heroId));
  } catch (err) {
    console.error('[api/item-popularity]', err.message);
    res.status(502).json({ error: String(err.message || err) });
  }
});

// ---------------------------------------------------------------------------
// Static UI (the built Vite app) + WebSocket for live updates.
// ---------------------------------------------------------------------------
const DIST = path.join(ROOT, 'dist');
app.use(express.static(DIST));
app.get(/^\/(?!api\/|gsi$|ws$).*/, (_req, res) => {
  const index = path.join(DIST, 'index.html');
  if (fs.existsSync(index)) return res.sendFile(index);
  res
    .status(200)
    .send('Dota 2 Helper server is running, but the UI is not built yet. ' +
      'Run "npm start" (builds + serves) or use "npm run dev" while developing.');
});

const server = http.createServer(app);
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n[!] Port ${PORT} is already in use — another Dota 2 Helper window is probably open.`);
    console.error('    Close that window, then start this one again. (start.bat does this for you.)\n');
    process.exit(1);
  }
  throw err;
});

const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('error', () => {
  // listen errors are reported by the http server handler above
});

function broadcast(msg) {
  const data = JSON.stringify(msg);
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(data);
  }
}

wss.on('connection', (socket) => {
  if (latestGsi) {
    socket.send(JSON.stringify({ type: 'gsi', state: latestGsi, receivedAt: latestGsiAt }));
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\nDota 2 Helper server running:`);
  console.log(`  Local:   http://localhost:${PORT}`);
  for (const ifaces of Object.values(os.networkInterfaces())) {
    for (const iface of ifaces || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        console.log(`  Phone:   http://${iface.address}:${PORT}  (same wifi)`);
      }
    }
  }
  console.log(`  GSI:     listening for Dota 2 on POST /gsi\n`);
});
