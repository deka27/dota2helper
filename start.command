#!/usr/bin/env bash
# Dota 2 Helper launcher — macOS & Linux (the cross-platform twin of start.bat).
#   macOS: double-click it (after a one-time `chmod +x start.command`).
#   Linux: `bash start.command`, or chmod +x then `./start.command`.
# Closing the window or pressing Ctrl+C stops the helper.

cd "$(dirname "$0")" || exit 1
PORT=53300

if ! command -v node >/dev/null 2>&1; then
  echo "[!] Node.js is not installed. Get it from https://nodejs.org"
  read -rn 1 -p "Press any key to close..."
  exit 1
fi

# Restart semantics: if a helper already holds the port, replace it with this one.
if command -v lsof >/dev/null 2>&1; then
  PID="$(lsof -ti "tcp:$PORT" 2>/dev/null || true)"
  if [ -n "$PID" ]; then
    echo "A helper was already running (pid $PID) — restarting it fresh."
    kill -9 $PID 2>/dev/null || true
    sleep 1
  fi
fi

if [ ! -d node_modules ]; then
  echo "First run — installing dependencies..."
  npm install || { echo "[!] npm install failed."; read -rn 1 -p "Press any key..."; exit 1; }
fi

# Self-heal the Dota GSI config (quiet no-op when already installed).
npm run setup --silent || echo "[!] Couldn't auto-install the GSI config. Run:  npm run setup -- \"/path/to/your/Steam\""

echo "Building UI..."
npm run build --silent || { echo "[!] Build failed."; read -rn 1 -p "Press any key..."; exit 1; }

# Open the browser shortly after the server comes up.
( sleep 2
  if command -v open >/dev/null 2>&1; then open "http://localhost:$PORT"
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open "http://localhost:$PORT"
  fi ) >/dev/null 2>&1 &

echo ""
echo "Dota 2 Helper running — Ctrl+C or close this window to stop it."
node server/index.js
