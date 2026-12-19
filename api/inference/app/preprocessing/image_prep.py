"""Image preprocessing utilities verifying dimensions before inference."""

from __future__ import annotations

from io import BytesIO
from pathlib import Path

from ..security.validation import DEFAULT_MAX_IMAGE_PIXELS, validate_dimensions


def decode_and_save_sanitized_png(
    raw_bytes: bytes,
    dest_path: Path,
    max_pixels: int = DEFAULT_MAX_IMAGE_PIXELS,
) -> tuple[int, int]:
    """Decode untrusted image bytes safely, strip metadata, validate pixels, save temp PNG."""
    from PIL import Image, ImageOps

    Image.MAX_IMAGE_PIXELS = max_pixels
    with Image.open(BytesIO(raw_bytes)) as img:
        validate_dimensions(img.width, img.height, max_pixels)
        oriented = ImageOps.exif_transpose(img)
        rgb = oriented.convert("RGB")
        rgb.save(dest_path, format="PNG")
        return rgb.width, rgb.height
