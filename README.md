# Dota 2 Helper

A local web app that suggests **heroes during the draft** and **items during the game**, powered by Dota 2's official Game State Integration (GSI) and OpenDota's public stats. Read-only — no memory reading, no automation, nothing bannable. No API key needed.

## Quick start

**Windows — double-click `start.bat`.** **macOS — double-click `start.command`** (first time
only: `chmod +x start.command` in Terminal so Finder will run it). **Linux —
`bash start.command`.**

The launcher installs dependencies on first run, drops the GSI config into your Dota folder
(Steam auto-detected on all three platforms — registry/`Program Files` on Windows,
`~/Library/Application Support/Steam` on macOS, the usual `~/.steam` / Flatpak / Snap paths on
Linux — then `libraryfolders.vdf` for extra drives), builds the UI, starts the server and opens
the browser. No admin needed.

To stop the helper, close its window (or Ctrl+C). The launcher always gets you a fresh one: if a
helper is already running, it's stopped and replaced automatically, so you never have to stop
before starting.

Plus the one manual step Valve requires — enable GSI:

1. Steam → Library → right-click **Dota 2** → **Properties** → **General**
2. In **Launch Options**, add: `-gamestateintegration`
3. Restart Dota 2 if it was running.

That launch option and the config file are one-time; after that, `start.bat` is all you run.

The UI lives at **http://localhost:53300** — ideally on a second monitor, or on your phone
using the `http://192.168.x.x:53300` address the server prints (same wifi).

> **Dota only sends data once you're in a game.** Unlike CS, Dota 2's GSI stays silent at the
> main menu on a fresh launch — it starts posting the moment you load into a match, bot game,
> or even Demo Hero, and then keeps connected for the rest of that session. So if the Lobby dot
> is amber while you're idling in the menu, that's expected: load into anything and it goes green.

<details>
<summary>Manual commands (what the launcher does — same on every OS)</summary>

```sh
npm install       # once
npm run setup     # once — installs the GSI config. If auto-detect fails, point it at
                  # your Steam library:  npm run setup -- "<path to Steam>"
                  #   Windows:  npm run setup -- "D:\SteamLibrary"
                  #   macOS:    npm run setup -- "~/Library/Application Support/Steam"
npm start         # each session: builds the UI and runs the server
```
</details>

### Lobby

The app opens on a **Lobby** screen that confirms the helper is wired up before you dive in:

- A live connection light — green once Dota 2 is sending data, amber while waiting, red if the
  server is down.
- The current **game session** (match id), phase (hero selection / in progress / …), your detected
  hero and the clock, all updating live.
- Your **role** picker, with your last role pre-highlighted.

Pick a role and hit **Open draft / Open in-game** to enter. You can come back any time via the
Lobby tab; "New game" returns you here too.

### Draft

1. Pick your **role** (pos 1–5) — suggestions are filtered and scored for it.

A **Draft edge** meter sits above the suggestions: as you fill in both teams it estimates which
side the *draft* favours (your team % vs enemy %), with a confidence that grows as more heroes
are known, plus a heads-up on your toughest lane. It's built from hero-vs-hero matchup winrates
and is deliberately conservative — draft is only a small slice of what decides a pub game, so
treat it as "who has the paper edge", not a result.

The suggestions sit in two side-by-side lanes: a green **Pick** lane (best heroes for your role)
and a red **Avoid** lane (heroes that match up *badly* into the enemies you've picked, with the
damning winrates — e.g. "35% vs Lion"). The Avoid lane only lists clearly rough picks once enemies
are on the board.
2. As enemies pick, **click their heroes** in the grid (GSI doesn't broadcast enemy draft
   picks in your own matches, so this is 5 quick clicks). Suggestions re-rank instantly with
   reasons like "60% vs Phantom Assassin".
3. Click your allies into the **My team** tab too — it flags composition gaps ("team needs:
   physical damage") and boosts heroes that fill them.
4. Your own hero is detected automatically once you lock it.

### In game

The view switches automatically when the match starts — a two-column dashboard, glanceable at
arm's length:

- A **HUD strip** with your live level, gold, clock, K/D/A and GPM in big numerals.
- A **Now building** card: your next item, its recipe with the parts you already own ticked off,
  and a "gold to go" bar that flips green the moment you can afford it. Click any item anywhere
  to plan that one instead.
- A **build path** from recent high-rank games (✓ = owned, gold border = affordable now) that
  only shows the stages you're at or heading into — no Tango/Branch clutter once you're past
  laning.
- **Situational** items driven by the enemy lineup (BKB vs heavy control, MKB vs evasion,
  detection vs invis, Vessel vs healing, …), and a click-an-enemy preview of what that hero
  usually builds.

Picks reset automatically when the next match's draft begins, and a fresh helper launch always
starts clean.

## Try it without Dota

With the server running: `npm run demo` replays a fake match (draft → game → post-game) so
you can click around the whole flow.

## Tweaking

- `data/hero-meta.json` — each hero's positions (1–5) and tags. Heroes missing from the
  file (new releases) automatically fall back to OpenDota role data.
- `data/item-rules.json` — the situational item rules ("2+ heroes with `magicBurst` →
  suggest BKB for cores"). Add your own.
- `server/config.js` — port and GSI auth token (re-run `npm run setup` after changing).

Hero/item stats come from the free OpenDota API (~6 small requests per match, cached for a
week in `data-cache/`), so there is no API key and you won't hit rate limits.

## Development

`npm run dev` runs the server plus Vite with hot reload at http://localhost:5173.
