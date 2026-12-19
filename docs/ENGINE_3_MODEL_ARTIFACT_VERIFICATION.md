# PixelStudio Engine 3.0: Model Artifact Verification

Last reviewed: 2026-12-19

This is an engineering provenance inventory, not legal advice. Model repository licenses and exact artifact hashes are tracked separately.

## Browser model artifacts

| Registry ID | Pinned revision | Artifact | SHA-256 | License evidence | Status |
|---|---|---|---|---|---|
| ORMBG INT8 | `c491647edeccbd2729873e962c5af52aadeb8ffc` | `onnx/model_quantized.onnx` | `ffbcae62a7b675d616e64cb392ee028786c4cf74f83596590fba13733ef00171` | Apache-2.0 model card | Revision and published file hash recorded |
| ORMBG FP16 | `c491647edeccbd2729873e962c5af52aadeb8ffc` | `onnx/model_fp16.onnx` | `06e4236d2c2fae771f56b6e4723b6ed870a554b661ea4da4a74f650bbd53cf57` | Apache-2.0 model card | Revision and published LFS hash recorded |
| BiRefNet Lite 512 FP16 | `962e67969ec6acec9c19fab76acee4f5e22e990c` | `onnx/model_fp16.onnx` | `eff9216bb2f9d3f023d9c2b7196845a7485739ab1f231593633e4d2344ffc516` | MIT; model card explicitly covers ONNX weights and redistribution with notices | Upstream Xet SHA-256 recorded; exact-byte CI recheck pending |
| MODNet INT8 | `c61fb909bcae504ff5af27da3d1b41ef50f0416b` | `onnx/model_quantized.onnx` | `92e49898c3e05a6d7a944fc67a8cb87c4aad754ffb6ebd949528c7d1105fee3a` | Apache-2.0 model card | Revision and published file hash recorded |

The ORMBG and MODNet checksums above are the SHA-256 values published by Hugging Face/Xet for the exact file/revision. They have not been recomputed from bytes downloaded in this workspace. Do not call them locally re-hashed or runtime-verified.

The BiRefNet Lite FP16 file page reports the Xet SHA-256 shown above. The separate FP32 `model.onnx` hash must not be substituted. On 2026-12-19, the GitHub Actions artifact-verification run downloaded the exact immutable revisions for all four registered ONNX files and recomputed SHA-256 over the received bytes. All four values matched the registry.

## ONNX graph metadata verification

On 2026-12-19, GitHub Actions downloaded the exact four immutable model files, rechecked their SHA-256 values, parsed their ONNX graphs with ONNX 1.20.1, and confirmed the browser worker's tensor contract.

| Model | Input name / dtype / shape | First output name / dtype / shape | Opset |
|---|---|---|---:|
| ORMBG INT8 | `pixel_values` / FLOAT / `[1, 3, 1024, 1024]` | `alphas` / FLOAT / `[1, 1, 1024, 1024]` | 11 |
| ORMBG FP16 | `pixel_values` / FLOAT / `[1, 3, 1024, 1024]` | `alphas` / FLOAT / `[1, 1, 1024, 1024]` | 11 |
| BiRefNet Lite FP16 | `input_image` / FLOAT / `[1, 3, 512, 512]` | `output_image` / FLOAT / `[1, 1, 512, 512]` | 17 |
| MODNet INT8 | `input` / FLOAT / `[batch_size, 3, height, width]` | `output` / FLOAT / `[batch_size, 1, height, width]` | 11 |

All four models expose one RGB NCHW input and a first single-channel matte output, matching the worker's current feed/output handling. MODNet intentionally uses symbolic batch and spatial dimensions. This verifies graph metadata and adapter shape assumptions; it does not prove numerical inference quality, WebGPU kernel compatibility, or browser performance.

## Model policy

- Keep BRIA RMBG 2.0 excluded from commercial routing under CC BY-NC 4.0.
- Keep BRIA RMBG 3.0 blocked unless a valid commercial license is obtained.
- SAM 2 is not an available working engine until its prompt-coordinate runner is implemented and tested.
- The `@imgly/background-removal` package was confirmed to have no executable source imports, removed from `package.json`, and removed from `bun.lock` using Bun. Remaining references are policy metadata and a bundler exclusion only.

## Remaining release gates

1. [x] Download all four exact pinned ONNX artifacts in GitHub Actions and independently recompute SHA-256. All four matched the registry.
2. [x] Enforce SHA-256 verification before ONNX session creation. Missing or mismatched hashes are rejected and the router falls back to ORMBG INT8.
3. [x] Parse ONNX input/output tensor names, dtypes, dimensions and opsets. All four graphs match the worker's single RGB NCHW input and first single-channel matte output contract.
4. Include MIT/Apache license texts and attribution notices if model files are self-hosted or redistributed by PixelStudio.
5. Assemble a consent-cleared paired image/ground-truth matte dataset with at least 10 reviewed pairs per category.
6. Run repeatable WebGPU/WASM benchmarks on actual Android, iOS, Windows and macOS devices.
7. [x] Audit executable source imports of `@imgly/background-removal`. No static, dynamic, re-export or require imports were found. The unused AGPL-3.0 package was removed and `bun.lock` regenerated with Bun.

## Benchmark evidence

The benchmark protocol, CSV schema and empty manifest template are committed. The paired dataset is not yet populated; no model ranking, quality percentage, or device latency claim is made. Runtime SHA-256 verification is enforced for model downloads and cached artifacts. GitHub Actions downloaded the four exact pinned ONNX artifacts and verified their SHA-256 values against the registry successfully.

## Sources

- ORMBG model repository: https://huggingface.co/onnx-community/ormbg-ONNX
- BiRefNet Lite 512 model repository: https://huggingface.co/studioludens/birefnet-lite-512
- MODNet model repository: https://huggingface.co/Xenova/modnet
