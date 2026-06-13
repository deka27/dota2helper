import { useEffect, useRef, useState } from 'react';

// Dota's menu heartbeat is ~30s apart, so this must comfortably exceed it or
// the connection light flickers between heartbeats while idle in the menu.
// In an actual game, packets arrive every ~0.1–10s, so freshness is unaffected.
const STALE_AFTER_MS = 40000;

/**
 * Live game state from the local server. WebSocket with auto-reconnect,
 * plus an initial snapshot fetch so a page refresh mid-game still works.
 */
export function useGsi() {
  const [snapshot, setSnapshot] = useState({ state: null, receivedAt: 0 });
  const [connected, setConnected] = useState(false);
  const [now, setNow] = useState(Date.now());
  const wsRef = useRef(null);

  useEffect(() => {
    let alive = true;
    let retryTimer = null;

    fetch('/api/state')
      .then((r) => r.json())
      .then((data) => {
        if (alive && data.state) setSnapshot(data);
      })
      .catch(() => {});

    function connect() {
      if (!alive) return;
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${window.location.host}/ws`);
      wsRef.current = ws;
      ws.onopen = () => alive && setConnected(true);
      ws.onmessage = (ev) => {
        if (!alive) return;
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'gsi') setSnapshot({ state: msg.state, receivedAt: msg.receivedAt });
        } catch {
          // ignore malformed frames
        }
      };
      ws.onclose = () => {
        if (!alive) return;
        setConnected(false);
        retryTimer = setTimeout(connect, 2000);
      };
      ws.onerror = () => ws.close();
    }
    connect();

    const tick = setInterval(() => setNow(Date.now()), 3000);
    return () => {
      alive = false;
      clearTimeout(retryTimer);
      clearInterval(tick);
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  const dotaActive = snapshot.receivedAt > 0 && now - snapshot.receivedAt < STALE_AFTER_MS;
  return { gsi: snapshot.state, dotaActive, connected };
}
