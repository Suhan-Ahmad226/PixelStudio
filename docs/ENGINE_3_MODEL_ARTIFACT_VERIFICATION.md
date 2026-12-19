# PixelStudio Engine 3.0: Model Artifact Verification

Last reviewed: 2026-12-19

This inventory distinguishes repository/model-card license metadata from verification of the exact binary artifact. A model must not be enabled for redistribution merely because its source code is permissively licensed.

## Browser model registry

| Registry ID | Artifact repository | Published license evidence | Commercial status | Immutable revision | Binary SHA-256 | Decision |
|---|---|---|---|---|---|---|
| `ormbg-quantized` | https://huggingface.co/onnx-community/ormbg-ONNX | Hugging Face model card declares Apache-2.0 | Model-card license is permissive; verify exact file notice and redistribution terms | Not pinned in app URL (currently `main`) | Not recorded | Keep only as existing candidate; do not claim artifact integrity is verified |
| `ormbg-fp16` | https://huggingface.co/onnx-community/ormbg-ONNX | Hugging Face model card declares Apache-2.0 | Same as above | Not pinned in app URL (currently `main`) | Not recorded | Same |
| `birefnet-lite-512` | https://huggingface.co/studioludens/birefnet-lite-512 | Repository README explicitly licenses ONNX weights and config under MIT; requires copyright and permission notice to travel with copies | Commercial use and redistribution are expressly allowed by the model card, subject to MIT notice | Current model card history shows commit `962e679`; app URL still uses `main` | Not recorded | Eligible after pinning exact artifact and storing MIT notice |
| `modnet-portrait` | https://huggingface.co/Xenova/modnet | Hugging Face model card declares Apache-2.0 | Permissive model-card license; verify exact artifact and notices | Not pinned in app URL (currently `main`) | Not recorded | Candidate; pin and hash before artifact-integrity sign-off |

## Optional server models

| Model | Evidence | Runtime status | Decision |
|---|---|---|---|
| SAM 2 | Official Meta repository states code and checkpoints are Apache-2.0 | Current adapter explicitly reports that the prompt-coordinates runner is not wired | Do not advertise as available or enable as a working engine |
| BRIA RMBG 3.0 | Commercial license required | Blocked by default | Keep blocked unless a valid license is obtained and documented |

## Required artifact lock procedure

Before any model binary is mirrored, bundled, or treated as production-verified:

1. Resolve the model repository to an immutable commit/revision.
2. Download the exact ONNX file from that revision.
3. Compute SHA-256 locally from the downloaded bytes.
4. Record the exact filename, byte size, revision, SHA-256, license URL, and required notices.
5. Verify ONNX input/output names, tensor dimensions, normalization, and output activation against the runtime adapter.
6. Add the model's license notice to the distributed application/model bundle.
7. Add a CI check that fails if the pinned revision, checksum, or notice is missing.

Do not copy a checksum from a third-party blog or infer it from a model size. The app's current `resolve/main` URLs are mutable and are not integrity pins.

## Benchmark evidence status

- The benchmark runner and CSV schema exist.
- The paired, consent-cleared source-image / human-reviewed alpha-mask dataset is not yet assembled.
- No model ranking, quality percentage, or device latency result is asserted.
- Real Android, iOS, Windows, and macOS runs must be collected on those devices. CI cannot substitute for physical-device measurements.

## Legal and attribution note

This is an engineering inventory, not legal advice. Check the full license text, upstream notices, model-weight terms, conversion/export terms, and dataset attribution for each exact artifact before commercial redistribution.
