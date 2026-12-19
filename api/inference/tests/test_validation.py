"""Runnable stdlib unit tests for upload security, validation, and model licensing."""

from __future__ import annotations

import os
import sys
import unittest

# Ensure api/inference is importable when invoked from repo root
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.models.registry import is_model_allowed, list_public_models
from app.security.validation import (
    SlidingWindowRateLimiter,
    ValidationError,
    detect_image_mime_from_magic,
    parse_allowed_origins,
    sanitize_filename,
    validate_dimensions,
    validate_upload_bytes,
)


PNG_MAGIC = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16
JPEG_MAGIC = b"\xff\xd8\xff\xe0" + b"\x00" * 16
WEBP_MAGIC = b"RIFF\x24\x00\x00\x00WEBP" + b"\x00" * 16


class TestInferenceSecurity(unittest.TestCase):
    def test_magic_bytes_detection(self) -> None:
        self.assertEqual(detect_image_mime_from_magic(PNG_MAGIC), "image/png")
        self.assertEqual(detect_image_mime_from_magic(JPEG_MAGIC), "image/jpeg")
        self.assertEqual(detect_image_mime_from_magic(WEBP_MAGIC), "image/webp")
        self.assertIsNone(detect_image_mime_from_magic(b"<html>fake image</html>"))
        self.assertIsNone(detect_image_mime_from_magic(b"tiny"))

    def test_validate_upload_bytes_rejects_bad_inputs(self) -> None:
        with self.assertRaises(ValidationError) as ctx:
            validate_upload_bytes(b"")
        self.assertEqual(ctx.exception.status_code, 400)

        with self.assertRaises(ValidationError) as ctx:
            validate_upload_bytes(PNG_MAGIC, max_bytes=10)
        self.assertEqual(ctx.exception.status_code, 413)

        with self.assertRaises(ValidationError) as ctx:
            validate_upload_bytes(b"%PDF-1.7 fake image bytes")
        self.assertEqual(ctx.exception.status_code, 415)

        self.assertEqual(validate_upload_bytes(PNG_MAGIC), "image/png")

    def test_dimension_decompression_bomb_guard(self) -> None:
        validate_dimensions(1920, 1080)
        with self.assertRaises(ValidationError):
            validate_dimensions(0, 100)
        with self.assertRaises(ValidationError):
            validate_dimensions(10000, 10000)

    def test_filename_sanitization(self) -> None:
        self.assertEqual(sanitize_filename("../../etc/passwd.png"), "passwd.png")
        self.assertEqual(sanitize_filename("C:\\Users\\a\\my photo!.jpg"), "my-photo-.jpg")
        self.assertEqual(sanitize_filename("..."), "upload.png")

    def test_cors_allowlist_blocks_wildcard(self) -> None:
        origins = parse_allowed_origins("*, https://pixelstudio.example, http://insecure.example")
        self.assertEqual(origins, ["https://pixelstudio.example"])

    def test_rate_limiter_enforces_window(self) -> None:
        limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)
        self.assertTrue(limiter.allow("1.2.3.4", now=100.0))
        self.assertTrue(limiter.allow("1.2.3.4", now=110.0))
        self.assertFalse(limiter.allow("1.2.3.4", now=120.0))
        self.assertTrue(limiter.allow("1.2.3.4", now=161.0))

    def test_commercial_model_registry_policy(self) -> None:
        os.environ.pop("ENABLE_RMBG3_COMMERCIAL", None)
        self.assertTrue(is_model_allowed("birefnet")[0])
        self.assertTrue(is_model_allowed("modnet")[0])
        self.assertTrue(is_model_allowed("sam2")[0])
        allowed, reason = is_model_allowed("rmbg-3")
        self.assertFalse(allowed)
        self.assertIsNotNone(reason)
        models = list_public_models()
        self.assertGreaterEqual(len(models), 4)


if __name__ == "__main__":
    unittest.main()
