"""HTTP middleware: request context, security headers and rate limiting.

These are plain ASGI middlewares rather than BaseHTTPMiddleware subclasses:
the base class buffers every response in an extra task per request, which is
pure latency on a single-worker Render instance serving a mobile app.
"""
import logging
import time
from collections import defaultdict, deque
from uuid import uuid4

from starlette.datastructures import Headers
from starlette.responses import JSONResponse

from app.config import get_settings
from app.utils.observability import request_id_var

logger = logging.getLogger("zayd.http")
SLOW_REQUEST_MS = 1500


def _resolve_client_ip(scope) -> str:
    headers = Headers(scope=scope)
    forwarded = headers.get("x-forwarded-for")
    if forwarded:
        # Only the first hop is the client; Render sets this header at the edge.
        return forwarded.split(",")[0].strip()
    client = scope.get("client")
    return client[0] if client else "unknown"


class RequestContextMiddleware:
    """Attach an id to every request so logs, responses and bug reports line up.

    It also owns the last-resort 500 handler. Doing this here rather than with
    app.exception_handler(Exception) matters: Starlette's ServerErrorMiddleware
    sits outside every user middleware, so its response would reach the browser
    without CORS or security headers, and the frontend would report it as an
    unreachable server instead of a real 500.
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        incoming = Headers(scope=scope).get("x-request-id")
        request_id = (incoming[:64] if incoming and incoming.isprintable() else uuid4().hex[:16])
        token = request_id_var.set(request_id)
        scope.setdefault("state", {})["request_id"] = request_id
        started = time.perf_counter()
        state = {"status": 0, "sent": False}

        async def send_with_context(message):
            if message["type"] == "http.response.start":
                state["status"] = message["status"]
                state["sent"] = True
                message = _with_headers(message, [(b"x-request-id", request_id.encode())])
            await send(message)

        method = scope.get("method", "-")
        path = scope.get("path", "-")
        try:
            try:
                await self.app(scope, receive, send_with_context)
            except Exception:
                logger.exception("unhandled error on %s %s", method, path)
                if not state["sent"]:
                    await JSONResponse(
                        status_code=500,
                        content={
                            "detail": "The server could not complete this request. Please try again.",
                            "request_id": request_id,
                        },
                    )(scope, receive, send_with_context)
        finally:
            duration_ms = round((time.perf_counter() - started) * 1000, 1)
            status_code = state["status"] or 500
            if status_code >= 500:
                logger.error("%s %s -> %s in %sms", method, path, status_code, duration_ms)
            elif duration_ms >= SLOW_REQUEST_MS:
                logger.warning("slow request %s %s -> %s in %sms", method, path, status_code, duration_ms)
            else:
                logger.info("%s %s -> %s in %sms", method, path, status_code, duration_ms)
            request_id_var.reset(token)


def _with_headers(message, extra: list[tuple[bytes, bytes]]) -> dict:
    """Append headers to an http.response.start message, replacing same-named ones."""
    names = {name.lower() for name, _ in extra}
    kept = [pair for pair in message.get("headers", []) if pair[0].lower() not in names]
    return {**message, "headers": [*kept, *extra]}


class SecurityHeadersMiddleware:
    """Attach secure HTTP headers to every response."""

    HEADERS = [
        (b"x-content-type-options", b"nosniff"),
        (b"x-frame-options", b"DENY"),
        (b"referrer-policy", b"strict-origin-when-cross-origin"),
        (b"permissions-policy", b"geolocation=(), microphone=(), camera=()"),
        (b"cache-control", b"no-store"),
    ]

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_with_headers(message):
            if message["type"] == "http.response.start":
                message = _with_headers(message, self.HEADERS)
            await send(message)

        await self.app(scope, receive, send_with_headers)


class RateLimitMiddleware:
    """Sliding-window rate limiter per client IP and route bucket."""

    def __init__(self, app, requests_per_minute: int | None = None, auth_requests_per_minute: int | None = None):
        settings = get_settings()
        self.app = app
        self.requests_per_minute = requests_per_minute or settings.RATE_LIMIT_PER_MINUTE
        self.auth_requests_per_minute = auth_requests_per_minute or settings.AUTH_RATE_LIMIT_PER_MINUTE
        self.buckets: dict[str, deque[float]] = defaultdict(deque)
        self._last_prune = 0.0

    def _prune(self, now: float) -> None:
        """Drop idle buckets so the limiter cannot grow without bound."""
        if now - self._last_prune < 300.0:
            return
        self._last_prune = now
        window_start = now - 60.0
        for key in [key for key, bucket in self.buckets.items() if not bucket or bucket[-1] < window_start]:
            del self.buckets[key]

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope.get("path") == "/api/health":
            await self.app(scope, receive, send)
            return

        now = time.monotonic()
        self._prune(now)
        path = scope.get("path", "")
        is_auth = path.startswith("/api/auth/")
        limit = self.auth_requests_per_minute if is_auth else self.requests_per_minute
        bucket_key = f"{_resolve_client_ip(scope)}:{'auth' if is_auth else 'api'}"
        window_start = now - 60.0
        bucket = self.buckets[bucket_key]
        while bucket and bucket[0] < window_start:
            bucket.popleft()

        if len(bucket) >= limit:
            retry_after = max(1, int(60.0 - (now - bucket[0])) + 1)
            await JSONResponse(
                status_code=429,
                content={"detail": "Too many requests. Please slow down and try again shortly."},
                headers={"Retry-After": str(retry_after)},
            )(scope, receive, send)
            return

        bucket.append(now)
        await self.app(scope, receive, send)
