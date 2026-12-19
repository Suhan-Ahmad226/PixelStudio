# Engine 3.0 Phase 0: Repository and Dependency Audit

Audit base: `main` at `bfa0a8d02f58031f27e95f63ea6daa8de1ef410a`.

This is a source-level audit. It does not claim real-device validation, model-weight verification, or commercial legal clearance.

## Current architecture confirmed in source

| Area | Current implementation | Audit result |
|---|---|---|
| Main segmentation | ORMBG INT8 and FP16 model registry | Present |
| Alternate segmentation | BiRefNet Lite 512 registry entry | Present; benchmark before routing changes |
| Portrait model | MODNet registry entry | Present; portrait-specific validation required |
| Runtime | ONNX Runtime Web dynamic imports | Worker imports `onnxruntime-web/webgpu` and `onnxruntime-web/wasm` |
| GPU/CPU | WebGPU preferred, WASM fallback | Present in router/worker |
| Worker | Dedicated module worker | Present |
| Preprocessing | Aspect-preserving letterbox | Present |
| Matte refinement | Guided alpha filtering, mask metrics, cleanup | Present |
| Quality metrics | MAE, IoU, precision, recall, boundary F1 | Present |
| Unit tests | Router, matte, preprocessing, quality tests | Present |
| Real benchmark images | No committed paired source/ground-truth dataset found | Missing |
| Device benchmark | No reproducible Android/iOS/desktop result set found | Missing |

## Findings requiring action

### P0: Make ONNX Runtime an explicit direct dependency

`src/engine/bgRemoval.worker.ts` imports ONNX Runtime dynamically, but `package.json` does not list `onnxruntime-web` as a direct dependency. The current `bun.lock` contains version `1.21.0` through dependency resolution, but relying on a transitive/peer dependency is fragile.

Status on this branch: addressed. `onnxruntime-web: 1.21.0` is now a direct dependency and the Bun lockfile workspace dependency is synchronized. The Bun workspace name was also aligned with `package.json` (`pixel-studio`). Do not upgrade the runtime independently of the worker's WASM asset path, currently pinned to 1.21.0.

### P1: Remove unused restricted package only after usage audit

`package.json` includes `@imgly/background-removal`. The licensing inventory says the wrapper is not part of the default runtime and remains only for compatibility. Before removal, search the complete application for imports and dynamic references. If unused, remove it and regenerate `bun.lock` with Bun rather than hand-editing transitive package records.

### P1: Verify model artifacts, not just metadata

For every ONNX model, record:
- Exact upstream repository and immutable revision/commit.
- Model-weight license file and attribution notices.
- SHA-256 of the exact downloaded ONNX artifact.
- Input/output tensor names, dimensions, normalization and output activation.
- Redistribution permission for hosted model files.

A repository-level MIT/Apache license does not automatically prove that every third-party checkpoint or converted ONNX artifact has the same license.

### P1: Correct benchmark evidence

Existing tests use synthetic arrays and verify metric calculations. They do not establish that one model is more accurate than another. Do not publish model rankings, quality percentages or latency claims until a consent-cleared paired dataset and target-device runs exist.

### P2: Reproducible device and performance data

Record browser/OS/device class, WebGPU adapter availability, backend, model revision, cold download, warm inference, post-processing, peak memory where measurable, failures and output dimensions. Report median and p95 separately for cold and warm runs.

## Commercial model policy

- Keep only model artifacts with verified commercial-use and redistribution rights in the default commercial registry.
- Treat upstream code license, checkpoint license, ONNX conversion license and dataset attribution as separate checks.
- Do not enable BRIA RMBG 2.0 or any other non-commercial checkpoint in commercial routing without written permission covering the intended use.
- Keep SAM 2 as a separately evaluated interactive segmentation option; do not imply that an optional server adapter is already wired into browser inference.
- Do not use the AGPL IMG.LY wrapper in a proprietary hosted deployment without an appropriate commercial license or a reviewed compliance plan.

## Phase 0 exit criteria

- [x] Direct runtime dependency declared and lockfile consistent.
- [ ] All imports of the IMG.LY wrapper identified; remove only if unused.
- [ ] Model artifact revisions, hashes and licenses recorded.
- [ ] Benchmark dataset manifest and consent/attribution records prepared.
- [ ] Existing CI passes on this branch.
- [ ] No claim of production readiness based solely on CI.
