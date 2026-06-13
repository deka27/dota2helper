// Installs the Game State Integration config into the Dota 2 folder.
// Usage: npm run setup            (auto-detects Steam libraries)
//        npm run setup -- "D:\SteamLibrary"   (point at a library manually)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { PORT, GSI_AUTH_TOKEN } from '../server/config.js';

const CFG_NAME = 'gamestate_integration_dota2helper.cfg';
const CFG_CONTENT = `"dota2helper"
{
    "uri"           "http://127.0.0.1:${PORT}/gsi"
    "timeout"       "5.0"
    "buffer"        "0.1"
    "throttle"      "0.1"
    "heartbeat"     "10.0"
    "data"
    {
        "provider"      "1"
        "map"           "1"
        "player"        "1"
        "hero"          "1"
        "abilities"     "1"
        "items"         "1"
        "draft"         "1"
        "events"        "1"
    }
    "auth"
    {
        "token"         "${GSI_AUTH_TOKEN}"
    }
}
`;

function findSteamPath() {
  const home = os.homedir();

  if (process.platform === 'win32') {
    try {
      const out = execSync('reg query "HKCU\\Software\\Valve\\Steam" /v SteamPath', {
        encoding: 'utf8',
      });
      const match = out.match(/SteamPath\s+REG_SZ\s+(.+)/i);
      if (match) return path.normalize(match[1].trim());
    } catch {
      // registry key not found — fall through to common locations
    }
    return firstExisting(['C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam']);
  }

  if (process.platform === 'darwin') {
    return firstExisting([path.join(home, 'Library', 'Application Support', 'Steam')]);
  }

  // Linux (native + Flatpak + Snap)
  return firstExisting([
    path.join(home, '.steam', 'steam'),
    path.join(home, '.local', 'share', 'Steam'),
    path.join(home, '.var', 'app', 'com.valvesoftware.Steam', '.local', 'share', 'Steam'),
    path.join(home, 'snap', 'steam', 'common', '.local', 'share', 'Steam'),
  ]);
}

function firstExisting(candidates) {
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

// An OS-appropriate example library path for the "point me at it manually" hint.
function exampleLibPath() {
  if (process.platform === 'win32') return 'D:\\SteamLibrary';
  if (process.platform === 'darwin') return '~/Library/Application Support/Steam';
  return '~/.local/share/Steam';
}

function findSteamLibraries(steamPath) {
  const libs = new Set([steamPath]);
  const vdf = path.join(steamPath, 'steamapps', 'libraryfolders.vdf');
  try {
    const text = fs.readFileSync(vdf, 'utf8');
    for (const m of text.matchAll(/"path"\s+"([^"]+)"/g)) {
      libs.add(path.normalize(m[1].replace(/\\\\/g, '\\')));
    }
  } catch {
    // no extra libraries
  }
  return [...libs];
}

function findDotaCfgDir(libraries) {
  for (const lib of libraries) {
    const dota = path.join(lib, 'steamapps', 'common', 'dota 2 beta', 'game', 'dota');
    if (fs.existsSync(dota)) {
      return path.join(dota, 'cfg', 'gamestate_integration');
    }
  }
  return null;
}

let manualLib = process.argv[2];
if (manualLib && manualLib.startsWith('~')) {
  manualLib = path.join(os.homedir(), manualLib.slice(1)); // expand leading ~
}
let cfgDir = null;

if (manualLib) {
  cfgDir = findDotaCfgDir([manualLib]);
  if (!cfgDir) {
    console.error(`Could not find "steamapps/common/dota 2 beta" under: ${manualLib}`);
    process.exit(1);
  }
} else {
  const steamPath = findSteamPath();
  if (!steamPath) {
    console.error('Could not locate Steam automatically.');
    console.error(`Run again with your library path, e.g.:  npm run setup -- "${exampleLibPath()}"`);
    process.exit(1);
  }
  console.log(`Steam found at: ${steamPath}`);
  cfgDir = findDotaCfgDir(findSteamLibraries(steamPath));
  if (!cfgDir) {
    console.error('Steam was found, but no Dota 2 install was detected in any library.');
    console.error(`Run again with the right library path, e.g.:  npm run setup -- "${exampleLibPath()}"`);
    process.exit(1);
  }
}

fs.mkdirSync(cfgDir, { recursive: true });
const target = path.join(cfgDir, CFG_NAME);

// Idempotent: if the exact config is already in place (the launcher runs this
// on every launch), just confirm and stay quiet.
let existing = null;
try {
  existing = fs.readFileSync(target, 'utf8');
} catch {
  // not installed yet
}
if (existing === CFG_CONTENT) {
  console.log(`✔ GSI config already installed (${target})`);
  process.exit(0);
}

fs.writeFileSync(target, CFG_CONTENT);

console.log(`\n✔ GSI config installed:\n  ${target}\n`);
console.log('One manual step left (Valve requires it):');
console.log('  Steam → Library → right-click Dota 2 → Properties → General → Launch Options');
console.log('  add:   -gamestateintegration\n');
console.log('Then restart Dota 2 if it was running. Start the helper with:  npm start');
