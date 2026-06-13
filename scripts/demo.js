// Replays a fake match against the local server so you can try the UI
// without launching Dota 2.  Usage:  npm run demo   (server must be running)
import { PORT, GSI_AUTH_TOKEN } from '../server/config.js';

const URL = `http://127.0.0.1:${PORT}/gsi`;
const TICK_MS = 700;

const HERO = { id: 8, name: 'npc_dota_hero_juggernaut' };
const MATCH_ID = `demo-${Math.floor(Math.random() * 1e6)}`;

// [game clock seconds, inventory at that point] — names use GSI's item_ prefix.
// 700s deliberately holds a half-built Battle Fury (pers + 1 of 2 broadswords)
// so the "Now building" recipe view has something to show.
const ITEM_TIMELINE = [
  [0, ['item_tango', 'item_quelling_blade', 'item_branches', 'item_branches', 'item_circlet']],
  [240, ['item_quelling_blade', 'item_boots', 'item_magic_wand', 'item_wraith_band']],
  [420, ['item_quelling_blade', 'item_phase_boots', 'item_magic_wand', 'item_wraith_band']],
  [700, ['item_quelling_blade', 'item_phase_boots', 'item_magic_wand', 'item_wraith_band', 'item_pers', 'item_broadsword']],
  [900, ['item_phase_boots', 'item_magic_wand', 'item_wraith_band', 'item_bfury']],
  [1200, ['item_phase_boots', 'item_magic_wand', 'item_bfury', 'item_yasha']],
  [1380, ['item_phase_boots', 'item_magic_wand', 'item_bfury', 'item_manta']],
  [1800, ['item_phase_boots', 'item_bfury', 'item_manta', 'item_basher']],
];

function itemsAt(clock) {
  let current = ITEM_TIMELINE[0][1];
  for (const [t, inv] of ITEM_TIMELINE) {
    if (clock >= t) current = inv;
  }
  const slots = {};
  for (let i = 0; i < 9; i++) {
    slots[`slot${i}`] = { name: current[i] || 'empty' };
  }
  for (let i = 0; i < 6; i++) slots[`stash${i}`] = { name: 'empty' };
  slots.teleport0 = { name: 'item_tpscroll' };
  slots.neutral0 = { name: 'empty' };
  return slots;
}

function payload(gameState, { clock = 0, gold = 0, level = 1, heroPicked = false } = {}) {
  const body = {
    auth: { token: GSI_AUTH_TOKEN },
    provider: { name: 'Dota 2', appid: 570, version: 47, timestamp: Math.floor(Date.now() / 1000) },
    map: {
      name: 'start',
      matchid: MATCH_ID,
      game_time: Math.max(0, clock + 90),
      clock_time: clock,
      daytime: true,
      game_state: gameState,
      paused: false,
      win_team: 'none',
    },
    player: {
      steamid: '76561190000000000',
      name: 'DemoPlayer',
      activity: 'playing',
      team_name: 'radiant',
      kills: Math.max(0, Math.floor(clock / 300)),
      deaths: Math.max(0, Math.floor(clock / 600)),
      assists: Math.max(0, Math.floor(clock / 250)),
      last_hits: Math.floor(Math.max(0, clock) / 9),
      denies: Math.floor(Math.max(0, clock) / 60),
      gold: gold,
      gold_reliable: Math.floor(gold / 2),
      gold_unreliable: Math.ceil(gold / 2),
      gpm: clock > 0 ? Math.floor(450 + clock / 60) : 0,
      xpm: clock > 0 ? Math.floor(520 + clock / 50) : 0,
    },
  };
  if (heroPicked) {
    body.hero = {
      id: HERO.id,
      name: HERO.name,
      level,
      alive: true,
      health_percent: 80,
      mana_percent: 60,
    };
    body.items = itemsAt(clock);
  }
  return body;
}

async function post(body) {
  try {
    await fetch(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (err) {
    console.error(`Could not reach ${URL} — is the server running? (${err.message})`);
    process.exit(1);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run() {
  console.log(`Replaying demo match ${MATCH_ID} → ${URL}`);

  console.log('Phase: hero selection (pick your role + click enemy heroes in the UI)');
  for (let i = 0; i < 30; i++) {
    await post(payload('DOTA_GAMERULES_STATE_HERO_SELECTION'));
    await sleep(TICK_MS);
  }

  console.log('Phase: strategy time (you picked Juggernaut)');
  for (let i = 0; i < 8; i++) {
    await post(payload('DOTA_GAMERULES_STATE_STRATEGY_TIME', { heroPicked: true, gold: 600 }));
    await sleep(TICK_MS);
  }

  console.log('Phase: pre-game');
  for (let clock = -75; clock < 0; clock += 15) {
    await post(payload('DOTA_GAMERULES_STATE_PRE_GAME', { clock, gold: 600, heroPicked: true }));
    await sleep(TICK_MS);
  }

  console.log('Phase: game in progress (~25 min compressed into ~2 min)');
  let gold = 100;
  for (let clock = 0; clock <= 1560; clock += 12) {
    gold += 55;
    // Rough spend at each item timing so "can afford" toggles realistically.
    for (const [t] of ITEM_TIMELINE) {
      if (clock >= t && clock < t + 12) gold = Math.max(150, gold - 1800);
    }
    const level = Math.min(25, 1 + Math.floor(clock / 75));
    await post(payload('DOTA_GAMERULES_STATE_GAME_IN_PROGRESS', { clock, gold, level, heroPicked: true }));
    await sleep(TICK_MS);
  }

  console.log('Phase: post-game');
  for (let i = 0; i < 6; i++) {
    await post(payload('DOTA_GAMERULES_STATE_POST_GAME', { clock: 1560, gold: 3000, level: 25, heroPicked: true }));
    await sleep(TICK_MS);
  }
  console.log('Demo finished.');
}

run();
