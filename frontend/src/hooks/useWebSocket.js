import { useEffect, useRef } from "react";

export function useWebSocket(onEvent) {
  const wsRef = useRef(null);

  useEffect(() => {
    const token = localStorage.getItem("gruhaseva_token");
    if (!token) return undefined;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/api/ws/${token}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (onEvent) onEvent(parsed);
      } catch {
        // ignore malformed frames
      }
    };

    const ping = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send("ping");
      }
    }, 25000);

    return () => {
      clearInterval(ping);
      ws.close();
    };
  }, [onEvent]);

  return wsRef;
}
