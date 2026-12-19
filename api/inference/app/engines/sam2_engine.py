"""SAM 2 (Apache-2.0) optional interactive segmentation adapter."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Tuple

from .base import EngineUnavailableError, SegmentationEngine


class SAM2Engine(SegmentationEngine):
    model_id = "sam2"

    def __init__(self) -> None:
        self.weights_dir = os.getenv("MODEL_WEIGHTS_DIR", "").strip()

    def is_available(self) -> Tuple[bool, str]:
        if not self.weights_dir:
            return False, "MODEL_WEIGHTS_DIR is not configured for SAM 2."
        checkpoint = Path(self.weights_dir) / "sam2_hiera_small.pt"
        if not checkpoint.exists():
            return False, f"SAM 2 checkpoint not found at {checkpoint.name}."
        try:
            import torch  # noqa: F401
        except ImportError:
            return False, "PyTorch is not installed for SAM 2 execution."
        return False, "SAM 2 interactive prompt coordinates endpoint is not yet wired to a checkpoint runner."

    def segment_to_alpha_png(self, input_path: Path, output_path: Path) -> None:
        available, reason = self.is_available()
        if not available:
            raise EngineUnavailableError(reason)
        raise EngineUnavailableError("SAM 2 requires interactive foreground point prompts.")
