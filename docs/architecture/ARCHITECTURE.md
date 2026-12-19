# PixelStudio Hybrid Architecture

## Overview
PixelStudio uses a **privacy-first, browser-first hybrid architecture** designed to deliver high-quality background removal and image processing at minimal hosting cost with zero mandatory login and zero permanent image storage.

> **Workspace Framework Note**: This live hosted workspace runs **React 19 + TypeScript + Tailwind CSS 4 + Vite 8** (preserving all 23 prerendered SEO routes, PWA setup, and existing image tools without breaking production functionality). The modular engines (`src/engine/`), optional FastAPI GPU backend (`api/inference/`), and Cloudflare Worker edge gateway (`infrastructure/cloudflare/`) are decoupled cleanly so the frontend can be hosted on any static edge platform or ported into a Next.js App Router monorepo if desired in the future.

## Three Processing Layers

### Layer A: Browser On-Device Processing (Primary & Default)
- **Runtime**: ONNX Runtime Web (`onnxruntime-web/webgpu` with automatic `onnxruntime-web/wasm` fallback) served from local `/ort-wasm/` assets.
- **Safety**: Single active heavy ONNX session at a time inside a dedicated Web Worker (`src/engine/bgRemoval.worker.ts`) to prevent browser tab crashes and OOM errors.
- **Privacy**: Images remain completely on the user's device during default processing.
- **Caching**: Downloaded ONNX weights are cached locally in CacheStorage (`pixelstudio-onnx-models-v2`).

### Layer B: Cloudflare Workers Edge Gateway (Optional)
- Located in `infrastructure/cloudflare/`.
- Enforces strict CORS allowlists, per-IP sliding-window rate limiting, upload size limits, and PNG/JPEG/WebP magic-byte validation.
- Contains **no** PyTorch or heavy ML weights.

### Layer C: Self-Hosted Python FastAPI GPU Inference (Optional)
- Located in `api/inference/`.
- Provides optional CUDA/ONNX Runtime GPU adapters for **BiRefNet (MIT)**, **MODNet (Apache-2.0)**, and **SAM 2 (Apache-2.0)**.
- Strictly **opt-in and consent-gated** from the browser via `VITE_REMOTE_GPU_ENDPOINT`.
- Uses ephemeral `tempfile.mkdtemp` directories deleted in `finally` blocks before returning responses.
- Returns **HTTP 503** honestly when optional model weights or GPU dependencies are not installed — never fabricates masks or returns unchanged images.

## Intelligent Model Router (`src/engine/modelRouter.ts`)
Supports `auto`, `fast`, `quality`, and `manual` modes:
1. Detects real browser GPU support via `navigator.gpu.requestAdapter()`.
2. Reads available device memory / CPU cores / mobile heuristics.
3. Routes to commercially verified MIT / Apache-2.0 checkpoints only.
4. Evaluates output masks with `evaluateAlphaMask()` (`src/engine/matteRefinement.ts`). Rejects empty or unseparated full masks honestly instead of claiming success.
5. Applies connected-component speck removal, dual-axis hole filling inside detected subject boxes, and edge-aware He-Sun-Tang guided filtering preserving hair, fur, and translucent regions.
