"""Commercially verified server-side model registry (stdlib-only)."""

from __future__ import annotations

import os
from dataclasses import asdict, dataclass
from typing import Dict, List


@dataclass(frozen=True)
class ServerModelSpec:
    id: str
    display_name: str
    license: str
    commercial_allowed: bool
    source_repo: str
    purpose: str
    restricted_reason: str | None = None


SERVER_MODELS: Dict[str, ServerModelSpec] = {
    "birefnet": ServerModelSpec(
        id="birefnet",
        display_name="BiRefNet (General / High Precision)",
        license="MIT",
        commercial_allowed=True,
        source_repo="ZhengPeng7/BiRefNet",
        purpose="General-purpose, product, animal, vehicle, and complex object segmentation.",
    ),
    "modnet": ServerModelSpec(
        id="modnet",
        display_name="MODNet (Portrait & Hair Matting)",
        license="Apache-2.0",
        commercial_allowed=True,
        source_repo="ZHKKKe/MODNet",
        purpose="Portrait segmentation and fine human hair alpha matting.",
    ),
    "sam2": ServerModelSpec(
        id="sam2",
        display_name="SAM 2 (Interactive Segmentation)",
        license="Apache-2.0",
        commercial_allowed=True,
        source_repo="facebook/sam2",
        purpose="Prompt-based interactive object segmentation (loaded on demand only).",
    ),
    "rmbg-3": ServerModelSpec(
        id="rmbg-3",
        display_name="BRIA RMBG 3.0 (Restricted)",
        license="Commercial-Required",
        commercial_allowed=False,
        source_repo="briaai/RMBG-3.0",
        purpose="Blocked by default unless ENABLE_RMBG3_COMMERCIAL=true with valid license.",
        restricted_reason="Requires a paid commercial license from BRIA AI.",
    ),
}


def is_model_allowed(model_id: str) -> tuple[bool, str | None]:
    spec = SERVER_MODELS.get(model_id)
    if spec is None:
        return False, f"Unknown model '{model_id}'."
    if spec.commercial_allowed:
        return True, None
    if model_id == "rmbg-3" and os.getenv("ENABLE_RMBG3_COMMERCIAL", "false").lower() == "true":
        return True, None
    return False, spec.restricted_reason or f"Model '{model_id}' is not enabled for commercial use."


def list_public_models() -> List[dict]:
    items = []
    for spec in SERVER_MODELS.values():
        allowed, reason = is_model_allowed(spec.id)
        data = asdict(spec)
        data["enabled"] = allowed
        if not allowed and reason:
            data["restricted_reason"] = reason
        items.append(data)
    return items
