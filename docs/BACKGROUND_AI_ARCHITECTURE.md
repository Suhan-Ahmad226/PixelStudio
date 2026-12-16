# BGPic Background AI Architecture

## Goals

- Keep background removal client-side; image pixels are not sent to an application server.
- Avoid paid inference APIs and per-image inference charges.
- Prefer WebGPU when an adapter is available, then fall back to WASM/CPU.
- Keep the existing IMG.LY integration and editor workflow compatible.
- Add alternative model providers only after model-weight, training-data, and commercial-use terms have been reviewed.

## Current implementation

The editor calls `runLocalAiBackgroundRemoval()` from `src/engine/backgroundEngine.ts`.

- Fast CPU model: IMG.LY `isnet_quint8`.
- HD CPU model: IMG.LY `isnet_fp16`.
- WebGPU model: IMG.LY `isnet_fp16` for both quality modes.
- Model inference input: 1024 x 1024.
- The mask is mapped back to the source image, currently capped at 1600 px on its longest side.
- Existing alpha cleanup, editor brush controls, and compositing are retained.

## Hybrid execution strategy

1. Check whether `navigator.gpu.requestAdapter()` returns an adapter.
2. If available, preload IMG.LY with `device: 'gpu'` and the FP16 ISNet model.
3. If WebGPU initialization or inference fails, retry with `device: 'cpu'`.
4. On CPU, use the quantized model for Fast mode and FP16 for HD mode.
5. Serialize inference calls to avoid concurrent GPU/WASM memory spikes.
6. Cache the selected execution device for the current page session.

WebGPU availability does not guarantee that a particular browser, driver, or model will run successfully. The CPU retry is therefore required. A browser or GPU process crash cannot always be recovered by JavaScript.

## Multi-model extension status

This release implements a hybrid execution backend for the existing IMG.LY/ISNet model. It does not yet ship a second segmentation model.

BiRefNet Lite is a candidate alternative model provider, not enabled by this change. Its browser-ready FP16 artifact is large (about 123 MB), and the model card notes that the training data has separate terms that may restrict commercial use. Before production integration:

- Review the model license and training-data terms for an ad-supported public website.
- Verify the exact model artifact and preprocessing contract.
- Benchmark mobile memory, cold download, warm inference, and output quality.
- Load it only on demand; never download it on the initial page load.
- Keep IMG.LY available as a known fallback until browser regression tests pass.

Do not integrate non-commercial weights (including BRIA non-commercial model releases) into the commercial production path without an appropriate commercial license.

## Quality and performance constraints

- WebGPU is a preferred path, not a universal guarantee of speed.
- WASM/CPU remains available for browsers without WebGPU.
- First use requires downloading model assets; later use depends on browser cache retention.
- Device memory, browser limits, image dimensions, and network bandwidth prevent a literal unlimited guarantee.
- The current 1024 px inference and 1600 px mask cap remain unchanged in this compatibility-first phase. Higher-resolution tiling or multi-scale inference needs separate quality and memory tests.

## Regression checklist

- Background remover: upload, sample image, Fast, HD, progress, retry, brush erase/restore.
- Background changer: transparent, solid, gradient, blur, and custom background.
- Export: PNG transparency, JPEG background fill, WebP, metadata handling.
- Other editor routes: resize, crop, compress, enhance, filters, creative layers.
- Browsers: Chromium with WebGPU, Chromium without WebGPU, Firefox, Safari, Android Chrome.
- Device classes: low-memory mobile, mid-range mobile, desktop integrated GPU, desktop discrete GPU.
- Verify that uploaded image bytes are never sent to an application API.
