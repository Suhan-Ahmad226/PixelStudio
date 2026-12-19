# Engine 3.0 Phase 0: Repository and Dependency Audit

Last reviewed: 2026-12-19.

This is a source and artifact audit. It records completed code-level checks separately from the still-open real-image and device validation gates.

## Current architecture confirmed in source

| Area | Current implementation | Audit result |
|---|---|---|
| Portrait segmentation | ORMBG INT8 / FP16 | Present; upstream RGB 0..1 preprocessing and min-max matte normalization now match reference inference |
| General-object segmentation | BiRefNet Lite 512 FP16 | Present; routed for known non-human categories on capable WebGPU devices |
| Portrait refinement | MODNet INT8 | Present; dynamic NCHW input and single-channel output confirmed |
| Runtime | ONNX Runtime Web 1.21.0 direct dependency | Present |
| GPU/CPU | WebGPU preferred, WASM fallback | Present in router/worker |
| Worker | Dedicated module worker | Present |
| Preprocessing | Aspect-preserving letterbox; model-specific normalization | Present |
| Matte refinement | Guided alpha filtering, mask metrics, cleanup | Present |
| Quality metrics | MAE, IoU, precision, recall, boundary F1 | Present |
| Model integrity | Four immutable model revisions and SHA-256 | Exact downloaded bytes independently verified in GitHub Actions |
| ONNX tensor metadata | Input/output names, dtypes, ranks, dimensions and opsets | All four graphs pass the worker contract audit |
| IMG.LY AGPL dependency | No executable imports found | Package removed from manifest and Bun lockfile |
| Real benchmark images | No committed paired source/ground-truth dataset found | Missing |
| Device benchmark | No reproducible Android/iOS/desktop result set found | Missing |

## Completed findings

### P0: Direct ONNX Runtime dependency

`onnxruntime-web: 1.21.0` is declared directly in `package.json` and synchronized in `bun.lock`. Do not upgrade the runtime independently of the worker's WASM asset path.

### P1: Remove unused restricted package

The source audit checked static imports, dynamic imports, re-exports and `require` calls for `@imgly/background-removal`. No executable imports were found. The AGPL-3.0 package was removed using `bun remove`, which regenerated `bun.lock`. The remaining model-registry mention is policy metadata only; the stale Vite optimizer exclusion has also been removed.

### P1: Verify exact model artifacts and ONNX tensor contracts

All four immutable ONNX artifacts were downloaded in GitHub Actions and independently SHA-256 checked against the registry. The ONNX 1.20.1 parser confirmed one RGB NCHW input and one single-channel matte output for each model. Exact names, dtypes, shapes and opsets are recorded in [the artifact verification report](ENGINE_3_MODEL_ARTIFACT_VERIFICATION.md).

### P1: Correct ORMBG preprocessing and routing

ORMBG expects RGB values in [0, 1] with no mean/std normalization. Its reference inference min-max normalizes the raw output matte. The registry and worker now implement those rules. Known object/product/animal categories use BiRefNet on capable WebGPU devices; memory-constrained fallbacks disclose that ORMBG is portrait-focused.

## Remaining production gates

1. Build a consent-cleared paired source-image / ground-truth matte dataset, with category coverage and rights/consent records.
2. Run model quality evaluation using MAE, IoU, precision, recall and boundary F1. Do not claim a quality ranking before results exist.
3. Run repeatable WebGPU and WASM performance tests on physical Android, iOS, Windows and macOS devices. Record median and p95, cold and warm runs separately.
4. Exercise browser inference, cancellation, model fallback, low-memory behavior and output correctness in real browsers.
5. Link an authorized Vercel project and verify Preview and Production deployment health.
6. Include complete upstream license texts and notices if PixelStudio begins self-hosting or redistributing model weights.

## Commercial model policy

- Keep BRIA RMBG 2.0 excluded under CC BY-NC 4.0.
- Keep BRIA RMBG 3.0 blocked unless a valid commercial license is obtained.
- Keep SAM 2 as a non-working optional server adapter until prompt-coordinate inference is implemented and tested.
- Keep model repository licenses, checkpoint rights, ONNX conversion provenance and dataset attribution as separate review items.

CI success and ONNX metadata checks do not by themselves establish real-world segmentation quality or production readiness.
