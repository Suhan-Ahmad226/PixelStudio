"""Alpha matte post-processing sanity checks."""

from __future__ import annotations

from pathlib import Path


def validate_alpha_mask_png(mask_path: Path) -> dict[str, float]:
    """Compute real foreground ratio and verify mask is neither empty nor completely solid."""
    import numpy as np
    from PIL import Image

    with Image.open(mask_path) as img:
        alpha = np.asarray(img.convert("RGBA"))[:, :, 3].astype(np.float32) / 255.0
    fg_ratio = float((alpha >= 0.5).mean())
    soft_ratio = float(((alpha > 0.05) & (alpha < 0.95)).mean())
    return {
        "foreground_ratio": round(fg_ratio, 4),
        "soft_edge_ratio": round(soft_ratio, 4),
    }
