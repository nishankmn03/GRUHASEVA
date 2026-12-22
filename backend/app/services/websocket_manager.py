"""WebSocket connection manager for real-time booking updates, notifications, and chat."""

from collections import defaultdict
from typing import Dict, Set
from fastapi import WebSocket


class ConnectionManager:
    """Tracks active WebSocket connections keyed by user_id."""

    def __init__(self) -> None:
        self.active_connections: Dict[int, Set[WebSocket]] = defaultdict(set)

    async def connect(self, user_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections[user_id].add(websocket)

    def disconnect(self, user_id: int, websocket: WebSocket) -> None:
        conns = self.active_connections.get(user_id)
        if conns and websocket in conns:
            conns.remove(websocket)
        if conns is not None and len(conns) == 0:
            self.active_connections.pop(user_id, None)

    async def send_to_user(self, user_id: int, event_type: str, payload: dict) -> None:
        conns = list(self.active_connections.get(user_id, []))
        dead = []
        for ws in conns:
            try:
                await ws.send_json({"type": event_type, "payload": payload})
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(user_id, ws)


ws_manager = ConnectionManager()
