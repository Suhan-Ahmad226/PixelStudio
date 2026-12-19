#!/usr/bin/env python3
"""Download pinned ONNX artifacts and inspect the exact tensor contract used by the browser worker."""
from __future__ import annotations

import hashlib
import json
import os
import tempfile
import urllib.request
from pathlib import Path

import onnx
from onnx import TensorProto

MODELS = {
    "ormbg-quantized": {
        "url": "https://huggingface.co/onnx-community/ormbg-ONNX/resolve/c491647edeccbd2729873e962c5af52aadeb8ffc/onnx/model_quantized.onnx",
        "sha256": "ffbcae62a7b675d616e64cb392ee028786c4cf74f83596590fba13733ef00171",
        "input_dim": 1024,
    },
    "ormbg-fp16": {
        "url": "https://huggingface.co/onnx-community/ormbg-ONNX/resolve/c491647edeccbd2729873e962c5af52aadeb8ffc/onnx/model_fp16.onnx",
        "sha256": "06e4236d2c2fae771f56b6e4723b6ed870a554b661ea4da4a74f650bbd53cf57",
        "input_dim": 1024,
    },
    "birefnet-lite-512": {
        "url": "https://huggingface.co/studioludens/birefnet-lite-512/resolve/962e67969ec6acec9c19fab76acee4f5e22e990c/onnx/model_fp16.onnx",
        "sha256": "eff9216bb2f9d3f023d9c2b7196845a7485739ab1f231593633e4d2344ffc516",
        "input_dim": 512,
    },
    "modnet-portrait": {
        "url": "https://huggingface.co/Xenova/modnet/resolve/c61fb909bcae504ff5af27da3d1b41ef50f0416b/onnx/model_quantized.onnx",
        "sha256": "92e49898c3e05a6d7a944fc67a8cb87c4aad754ffb6ebd949528c7d1105fee3a",
        "input_dim": 512,
    },
}


def dim_value(dim):
    if dim.dim_value:
        return dim.dim_value
    if dim.dim_param:
        return dim.dim_param
    return "?"


def value_info(info):
    tensor = info.type.tensor_type
    shape = [dim_value(d) for d in tensor.shape.dim]
    return {
        "name": info.name,
        "dtype": TensorProto.DataType.Name(tensor.elem_type),
        "shape": shape,
    }


def download(url: str, path: Path) -> str:
    request = urllib.request.Request(url, headers={"User-Agent": "PixelStudio-ONNX-contract-audit/1.0"})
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


def validate(model_id: str, spec: dict, model_path: Path) -> dict:
    model = onnx.load(str(model_path), load_external_data=False)
    initializers = {item.name for item in model.graph.initializer}
    inputs = [value_info(item) for item in model.graph.input if item.name not in initializers]
    outputs = [value_info(item) for item in model.graph.output]
    if len(inputs) != 1:
        raise RuntimeError(f"{model_id}: worker feeds one input, but graph exposes {len(inputs)} inputs: {inputs}")
    shape = inputs[0]["shape"]
    if len(shape) != 4:
        raise RuntimeError(f"{model_id}: expected NCHW rank-4 input, got {shape}")
    if (isinstance(shape[0], int) and shape[0] != 1) or (isinstance(shape[1], int) and shape[1] != 3):
        raise RuntimeError(f"{model_id}: expected batch=1 and RGB channels=3, got {shape}")
    for axis in (2, 3):
        value = shape[axis]
        if isinstance(value, int) and value != spec["input_dim"]:
            raise RuntimeError(f"{model_id}: input axis {axis} expected {spec['input_dim']}, got {value}")
    if not outputs:
        raise RuntimeError(f"{model_id}: graph has no outputs")
    out_shape = outputs[0]["shape"]
    if len(out_shape) not in (3, 4):
        raise RuntimeError(f"{model_id}: worker expects a single alpha matte output, got {out_shape}")
    if len(out_shape) == 4 and isinstance(out_shape[1], int) and out_shape[1] != 1:
        raise RuntimeError(f"{model_id}: first output is not a single-channel alpha matte: {out_shape}")
    if len(out_shape) == 3 and isinstance(out_shape[0], int) and out_shape[0] != 1:
        raise RuntimeError(f"{model_id}: first output is not a single-channel alpha matte: {out_shape}")
    return {
        "model": model_id,
        "sha256": spec["sha256"],
        "input": inputs[0],
        "outputs": outputs,
        "opset": [{"domain": op.domain or "ai.onnx", "version": op.version} for op in model.opset_import],
        "nodes": len(model.graph.node),
        "workerContract": "compatible: single RGB NCHW input and first single-channel matte output",
    }


def main():
    selected = os.environ.get("MODEL", "all")
    names = list(MODELS) if selected == "all" else [selected]
    if any(name not in MODELS for name in names):
        raise SystemExit(f"Unknown MODEL={selected}; choose all or {', '.join(MODELS)}")
    results = []
    with tempfile.TemporaryDirectory(prefix="pixelstudio-onnx-audit-") as tmp:
        for model_id in names:
            spec = MODELS[model_id]
            model_path = Path(tmp) / f"{model_id}.onnx"
            print(f"Downloading {model_id} ...", flush=True)
            actual_hash = download(spec["url"], model_path)
            if actual_hash != spec["sha256"]:
                raise RuntimeError(f"{model_id}: SHA-256 mismatch: {actual_hash}")
            print(f"Inspecting {model_id} ...", flush=True)
            results.append(validate(model_id, spec, model_path))
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
