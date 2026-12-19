"""MODNet (Apache-2.0) optional portrait matting adapter."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Tuple

from .base import EngineUnavailableError, SegmentationEngine


class MODNetEngine(SegmentationEngine):
    model_id = "modnet"

    def __init__(self) -> None:
        self.weights_dir = os.getenv("MODEL_WEIGHTS_DIR", "").strip()

    def is_available(self) -> Tuple[bool, str]:
        if not self.weights_dir:
            return False, "MODEL_WEIGHTS_DIR is not configured for MODNet."
        candidate = Path(self.weights_dir) / "modnet.onnx"
        if not candidate.exists():
            return False, f"MODNet ONNX weights not found at {candidate.name}."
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

        weights_path = Path(self.weights_dir) / "modnet.onnx"
        providers = ["CUDAExecutionProvider", "CPUExecutionProvider"]
        session = ort.InferenceSession(str(weights_path), providers=providers)
        input_name = session.get_inputs()[0].name
        img = Image.open(input_path).convert("RGB")
        orig_size = img.size
        resized = img.resize((512, 512), Image.Resampling.BILINEAR)
        arr = (np.asarray(resized, dtype=np.float32) / 127.5) - 1.0
        arr = arr.transpose(2, 0, 1)[None, ...]
        matte = session.run(None, {input_name: arr})[0].squeeze()
        alpha = np.clip(matte * 255.0, 0, 255).astype(np.uint8)
        mask_img = Image.fromarray(alpha, mode="L").resize(orig_size, Image.Resampling.BILINEAR)
        rgba = Image.new("RGBA", orig_size, (255, 255, 255, 0))
        rgba.putalpha(mask_img)
        rgba.save(output_path, format="PNG")
