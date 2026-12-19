# PixelStudio Deployment Guide

## 1. Frontend (Primary — Zero-Cost Static Hosting)
The frontend compiles to static assets in `dist/` including 23 prerendered SEO routes and local ONNX Runtime WASM/WebGPU assets under `dist/ort-wasm/`.

### Build Locally
```bash
npm install
npm run typecheck
npm test
npm run build
```

### Deploy to Cloudflare Pages
- **Build command**: `npm run build`
- **Build output directory**: `dist`
- **Node version**: `22`
- Leave `VITE_REMOTE_GPU_ENDPOINT` blank for 100% browser-side private processing.
- Optional recommended HTTP response headers (`_headers` or edge rules) to enable multi-threaded WASM (`crossOriginIsolated`):
  - `Cross-Origin-Opener-Policy: same-origin`
  - `Cross-Origin-Embedder-Policy: credentialless` (preferred over `require-corp` when serving third-party AdSense or external sample assets)

## 2. Optional Cloudflare Worker Edge Gateway
```bash
cd infrastructure/cloudflare
npx wrangler deploy
```
Configure variables in Cloudflare dashboard:
- `ALLOWED_ORIGINS` — comma-separated HTTPS origins (never `*`)
- `GPU_INFERENCE_ORIGIN` — optional HTTPS URL of your FastAPI GPU backend
- `MAX_UPLOAD_BYTES` — default `15728640`
- `RATE_LIMIT_PER_MINUTE` — default `30`

## 3. Optional Self-Hosted GPU Inference Server (FastAPI + Docker)
Only deploy this if you want optional server-side CUDA execution for **BiRefNet (MIT)** or **MODNet (Apache-2.0)**.
```bash
cd api/inference
docker build -t pixelstudio-inference:latest .
docker run --gpus all -p 8000:8000 \
  -e ALLOWED_ORIGINS="https://your-domain.example" \
  -e MODEL_WEIGHTS_DIR="/models" \
  -v /path/to/verified-onnx-models:/models:ro \
  pixelstudio-inference:latest
```
Expected ONNX filenames inside `MODEL_WEIGHTS_DIR`:
- `birefnet.onnx`
- `modnet.onnx`

When weights are not mounted, the service honestly returns HTTP `503` on `/v1/segment`.
