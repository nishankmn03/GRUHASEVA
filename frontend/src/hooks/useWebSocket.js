import { useEffect, useRef } from "react";
import { getWebSocketUrl } from "../services/api";

export function useWebSocket(onEvent) {
  const wsRef = useRef(null);
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    const token = localStorage.getItem("gruhaseva_token");
    if (!token) return undefined;

    const wsUrl = getWebSocketUrl(token);
    if (!wsUrl) return undefined;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (onEventRef.current) onEventRef.current(parsed);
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
  }, []);

  return wsRef;
}
