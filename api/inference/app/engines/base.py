"""Base interface for optional server-side segmentation engines."""

from __future__ import annotations

from abc import ABC, abstractmethod
from pathlib import Path
from typing import Tuple


class EngineUnavailableError(RuntimeError):
    """Raised honestly when optional model weights or GPU runtime packages are absent."""


class SegmentationEngine(ABC):
    model_id: str

    @abstractmethod
    def is_available(self) -> Tuple[bool, str]:
        """Return (available, reason_if_unavailable)."""

    @abstractmethod
    def segment_to_alpha_png(self, input_path: Path, output_path: Path) -> None:
        """Read image from input_path and write single-channel/RGBA alpha mask PNG to output_path."""
