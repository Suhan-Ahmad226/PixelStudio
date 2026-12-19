"""BiRefNet (MIT) optional GPU inference adapter."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Tuple

from .base import EngineUnavailableError, SegmentationEngine


class BiRefNetEngine(SegmentationEngine):
    model_id = "birefnet"

    def __init__(self) -> None:
        self.weights_dir = os.getenv("MODEL_WEIGHTS_DIR", "").strip()

    def is_available(self) -> Tuple[bool, str]:
        if not self.weights_dir:
            return False, "MODEL_WEIGHTS_DIR is not configured for BiRefNet."
        candidate = Path(self.weights_dir) / "birefnet.onnx"
        if not candidate.exists():
            return False, f"BiRefNet ONNX weights not found at {candidate.name}."
        try:
            import onnxruntime  # noqa: F401
        except ImportError:
            return False, "onnxruntime / onnxruntime-gpu is not installed in this environment."
        return True, "Ready"

    def segment_to_alpha_png(self, input_path: Path, output_path: Path) -> None:
        available, reason = self.is_available()
        if not available:
            raise EngineUnavailableError(reason)
        import numpy as np
        import onnxruntime as ort
        from PIL import Image

        weights_path = Path(self.weights_dir) / "birefnet.onnx"
        providers = ["CUDAExecutionProvider", "CPUExecutionProvider"]
        session = ort.InferenceSession(str(weights_path), providers=providers)
        input_name = session.get_inputs()[0].name
        img = Image.open(input_path).convert("RGB")
        orig_size = img.size
        resized = img.resize((1024, 1024), Image.Resampling.BILINEAR)
        arr = np.asarray(resized, dtype=np.float32) / 255.0
        mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
        std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
        arr = ((arr - mean) / std).transpose(2, 0, 1)[None, ...]
        raw_out = session.run(None, {input_name: arr})[0].squeeze()
        # Apply sigmoid if model outputs logits outside [0, 1]
        if raw_out.min() < -0.05 or raw_out.max() > 1.05:
            raw_out = 1.0 / (1.0 + np.exp(-np.clip(raw_out, -40.0, 40.0)))
        alpha = np.clip(raw_out * 255.0, 0, 255).astype(np.uint8)
        mask_img = Image.fromarray(alpha, mode="L").resize(orig_size, Image.Resampling.BILINEAR)
        rgba = Image.new("RGBA", orig_size, (255, 255, 255, 0))
        rgba.putalpha(mask_img)
        rgba.save(output_path, format="PNG")
