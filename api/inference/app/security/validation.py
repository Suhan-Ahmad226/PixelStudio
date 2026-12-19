"""Security validation helpers for image uploads (stdlib-only for zero-dep testing)."""

from __future__ import annotations

import os
import re
import threading
import time
from collections import deque
from dataclasses import dataclass
from typing import Deque, Dict, Optional

DEFAULT_MAX_UPLOAD_BYTES = 15 * 1024 * 1024  # 15 MB
DEFAULT_MAX_IMAGE_PIXELS = 40_000_000  # 40 MP decompression-bomb guard
DEFAULT_RATE_LIMIT_PER_MINUTE = 30

ALLOWED_MIME_TYPES = frozenset({"image/png", "image/jpeg", "image/webp"})
_SAFE_NAME_RE = re.compile(r"[^a-zA-Z0-9._-]+")


@dataclass(frozen=True)
class ValidationError(Exception):
    code: str
    message: str
    status_code: int = 400


def detect_image_mime_from_magic(data: bytes) -> Optional[str]:
    """Identify image MIME strictly from leading magic bytes (ignores untrusted headers/extensions)."""
    if len(data) < 12:
        return None
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def sanitize_filename(name: Optional[str], fallback: str = "upload.png") -> str:
    """Strip path segments and unsafe characters to prevent path traversal."""
    if not name:
        return fallback
    base = os.path.basename(name.replace("\\", "/")).strip()
    base = base.lstrip(".")
    cleaned = _SAFE_NAME_RE.sub("-", base).strip(".-_")
    if not cleaned:
        return fallback
    return cleaned[:100]


def validate_upload_bytes(
    data: bytes,
    max_bytes: int = DEFAULT_MAX_UPLOAD_BYTES,
) -> str:
    """Validate non-empty size cap and magic bytes; return verified MIME type."""
    if not data:
        raise ValidationError("empty_file", "Uploaded file is empty.", 400)
    if len(data) > max_bytes:
        mb = round(max_bytes / (1024 * 1024), 1)
        raise ValidationError(
            "file_too_large",
            f"Uploaded image exceeds the {mb} MB limit.",
            413,
        )
    mime = detect_image_mime_from_magic(data)
    if mime is None or mime not in ALLOWED_MIME_TYPES:
        raise ValidationError(
            "unsupported_format",
            "Only valid PNG, JPEG, or WebP images are accepted.",
            415,
        )
    return mime


def validate_dimensions(
    width: int,
    height: int,
    max_pixels: int = DEFAULT_MAX_IMAGE_PIXELS,
) -> None:
    """Guard against decompression bombs and degenerate zero-size images."""
    if width <= 0 or height <= 0:
        raise ValidationError("invalid_dimensions", "Image dimensions must be positive.", 400)
    if width * height > max_pixels:
        raise ValidationError(
            "image_too_large",
            f"Image resolution ({width}x{height}) exceeds the {max_pixels:,} pixel safety cap.",
            413,
        )


def parse_allowed_origins(raw: Optional[str]) -> list[str]:
    """Parse explicit CORS allowlist; rejects wildcard '*' for credential/safety hygiene."""
    if not raw:
        return ["http://localhost:3000", "http://127.0.0.1:3000"]
    origins: list[str] = []
    for item in raw.split(","):
        cleaned = item.strip().rstrip("/")
        if not cleaned or cleaned == "*":
            continue
        if cleaned.startswith("https://") or cleaned.startswith("http://localhost") or cleaned.startswith("http://127.0.0.1"):
            origins.append(cleaned)
    return origins or ["http://localhost:3000", "http://127.0.0.1:3000"]


class SlidingWindowRateLimiter:
    """Thread-safe per-IP sliding-window rate limiter with bounded memory."""

    def __init__(self, max_requests: int = DEFAULT_RATE_LIMIT_PER_MINUTE, window_seconds: int = 60, max_keys: int = 5000):
        self.max_requests = max(1, max_requests)
        self.window_seconds = max(1, window_seconds)
        self.max_keys = max(100, max_keys)
        self._buckets: Dict[str, Deque[float]] = {}
        self._lock = threading.Lock()

    def allow(self, key: str, now: Optional[float] = None) -> bool:
        ts = now if now is not None else time.monotonic()
        cutoff = ts - self.window_seconds
        with self._lock:
            if key not in self._buckets and len(self._buckets) >= self.max_keys:
                # Evict expired buckets first, then oldest entry if still full
                expired = [k for k, dq in self._buckets.items() if not dq or dq[-1] <= cutoff]
                for k in expired:
                    del self._buckets[k]
                if len(self._buckets) >= self.max_keys:
                    oldest_key = next(iter(self._buckets))
                    del self._buckets[oldest_key]

            bucket = self._buckets.setdefault(key, deque())
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= self.max_requests:
                return False
            bucket.append(ts)
            return True
