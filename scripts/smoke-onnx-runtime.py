#!/usr/bin/env python3
"""CPU smoke inference for pinned ONNX artifacts; this is not a quality benchmark."""
from __future__ import annotations

import hashlib
import os
import tempfile
import urllib.request
from pathlib import Path

import numpy as np
import onnxruntime as ort

MODELS = {
    "ormbg-quantized": {
        "url": "https://huggingface.co/onnx-community/ormbg-ONNX/resolve/c491647edeccbd2729873e962c5af52aadeb8ffc/onnx/model_quantized.onnx",
        "sha256": "ffbcae62a7b675d616e64cb392ee028786c4cf74f83596590fba13733ef00171",
        "shape": (1, 3, 1024, 1024),
        "mean": (0.0, 0.0, 0.0),
        "std": (1.0, 1.0, 1.0),
    },
    "ormbg-fp16": {
        "url": "https://huggingface.co/onnx-community/ormbg-ONNX/resolve/c491647edeccbd2729873e962c5af52aadeb8ffc/onnx/model_fp16.onnx",
        "sha256": "06e4236d2c2fae771f56b6e4723b6ed870a554b661ea4da4a74f650bbd53cf57",
        "shape": (1, 3, 1024, 1024),
        "mean": (0.0, 0.0, 0.0),
        "std": (1.0, 1.0, 1.0),
    },
    "birefnet-lite-512": {
        "url": "https://huggingface.co/studioludens/birefnet-lite-512/resolve/962e67969ec6acec9c19fab76acee4f5e22e990c/onnx/model_fp16.onnx",
        "sha256": "eff9216bb2f9d3f023d9c2b7196845a7485739ab1f231593633e4d2344ffc516",
        "shape": (1, 3, 512, 512),
        "mean": (0.485, 0.456, 0.406),
        "std": (0.229, 0.224, 0.225),
    },
    "modnet-portrait": {
        "url": "https://huggingface.co/Xenova/modnet/resolve/c61fb909bcae504ff5af27da3d1b41ef50f0416b/onnx/model_quantized.onnx",
        "sha256": "92e49898c3e05a6d7a944fc67a8cb87c4aad754ffb6ebd949528c7d1105fee3a",
        "shape": (1, 3, 512, 512),
        "mean": (0.5, 0.5, 0.5),
        "std": (0.5, 0.5, 0.5),
    },
}


def download(spec: dict, path: Path) -> str:
    request = urllib.request.Request(spec["url"], headers={"User-Agent": "PixelStudio-ONNX-runtime-smoke/1.0"})
    digest = hashlib.sha256()
    with urllib.request.urlopen(request, timeout=900) as response, path.open("wb") as output:
        if response.status != 200:
            raise RuntimeError(f"Download failed: HTTP {response.status}")
        while True:
            chunk = response.read(1024 * 1024)
            if not chunk:
                break
            digest.update(chunk)
            output.write(chunk)
    return digest.hexdigest()


def make_input(model_id: str, spec: dict) -> np.ndarray:
    _, _, height, width = spec["shape"]
    rng = np.random.default_rng(20261219)
    rgb = rng.integers(0, 256, size=(height, width, 3), dtype=np.uint8).astype(np.float32) / 255.0
    mean = np.asarray(spec["mean"], dtype=np.float32)
    std = np.asarray(spec["std"], dtype=np.float32)
    normalized = (rgb - mean) / std
    return normalized.transpose(2, 0, 1)[None, ...].astype(np.float32)


def main() -> None:
    selected = os.environ.get("MODEL", "all")
    names = list(MODELS) if selected == "all" else [selected]
    if any(name not in MODELS for name in names):
        raise SystemExit(f"Unknown MODEL={selected}; choose all or {', '.join(MODELS)}")

    results = []
    with tempfile.TemporaryDirectory(prefix="pixelstudio-onnx-smoke-") as tmp:
        for model_id in names:
            spec = MODELS[model_id]
            path = Path(tmp) / f"{model_id}.onnx"
            print(f"Downloading and hashing {model_id} ...", flush=True)
            actual = download(spec, path)
            if actual != spec["sha256"]:
                raise RuntimeError(f"{model_id}: SHA-256 mismatch: {actual}")
            print(f"Creating CPU session for {model_id} ...", flush=True)
            session = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
            inputs = session.get_inputs()
            outputs = session.get_outputs()
            if len(inputs) != 1 or not outputs:
                raise RuntimeError(f"{model_id}: unexpected I/O count: {len(inputs)} inputs, {len(outputs)} outputs")
            input_tensor = make_input(model_id, spec)
            print(f"Running {model_id} on CPU ...", flush=True)
            result = session.run([outputs[0].name], {inputs[0].name: input_tensor})[0]
            if result.ndim not in (3, 4):
                raise RuntimeError(f"{model_id}: unexpected output rank {result.shape}")
            if not np.isfinite(result).all():
                raise RuntimeError(f"{model_id}: output contains NaN or Infinity")
            results.append({
                "model": model_id,
                "input_name": inputs[0].name,
                "input_shape": list(input_tensor.shape),
                "output_name": outputs[0].name,
                "output_shape": list(result.shape),
                "output_dtype": str(result.dtype),
                "output_min": float(result.min()),
                "output_max": float(result.max()),
                "finite_output": True,
                "provider": "CPUExecutionProvider",
            })
            del session, result, input_tensor
    for item in results:
        print(item)


if __name__ == "__main__":
    main()
