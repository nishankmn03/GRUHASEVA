"""Lightweight sliding-window in-memory rate limiting middleware."""

import time
from collections import defaultdict, deque
from typing import Deque, Dict
from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from app.config.settings import get_settings


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Per-IP sliding window rate limiter for API endpoints."""

    def __init__(self, app):
        super().__init__(app)
        self.settings = get_settings()
        self.requests: Dict[str, Deque[float]] = defaultdict(deque)

    async def dispatch(self, request: Request, call_next):
        if request.url.path in ("/health", "/docs", "/openapi.json", "/redoc"):
            return await call_next(request)

        client_ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        window = self.settings.RATE_LIMIT_WINDOW_SECONDS
        max_req = self.settings.RATE_LIMIT_REQUESTS

        bucket = self.requests[client_ip]
        while bucket and bucket[0] < now - window:
            bucket.popleft()

        if len(bucket) >= max_req:
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Please try again shortly."},
            )

        bucket.append(now)
        return await call_next(request)
