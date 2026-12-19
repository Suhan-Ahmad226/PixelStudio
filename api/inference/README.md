# PixelStudio Optional GPU Inference Service

This standalone Python FastAPI service provides Layer B/C GPU inference adapters for deployments that choose to host optional **BiRefNet (MIT)**, **MODNet (Apache-2.0)**, or **SAM 2 (Apache-2.0)** weights on their own CUDA server.

## Privacy & Security Guarantees
- **No permanent storage**: Uploaded bytes are written to an ephemeral `tempfile.TemporaryDirectory` only when needed and deleted inside a `finally` block before returning the response.
- **Strict validation**: Magic-byte verification (`PNG`, `JPEG`, `WebP`), hard byte limit (`15 MB` default), decompression-bomb pixel cap (`40 MP` default), filename sanitization, per-IP sliding-window rate limiting, and explicit `ALLOWED_ORIGINS` CORS allowlist.
- **Honest model availability**: If optional PyTorch/ONNX weights are not installed or configured, `/v1/segment` returns **HTTP 503** with a clear diagnostic message — it never fabricates masks or echoes unchanged images.
- **Commercial license enforcement**: Only verified MIT/Apache-2.0 models are enabled by default. BRIA RMBG 3.0 is blocked unless `ENABLE_RMBG3_COMMERCIAL=true` is explicitly set with a valid license.

## Environment Variables
- `ALLOWED_ORIGINS` — Comma-separated HTTPS origins (defaults to `http://localhost:3000,http://127.0.0.1:3000`).
- `MAX_UPLOAD_BYTES` — Max upload size in bytes (default `15728640`, 15 MB).
- `MAX_IMAGE_PIXELS` — Decompression-bomb pixel cap (default `40000000`, 40 MP).
- `RATE_LIMIT_PER_MINUTE` — Max requests per IP per minute (default `30`).
- `MODEL_WEIGHTS_DIR` — Optional local directory containing verified safetensors/ONNX checkpoints.
- `ENABLE_RMBG3_COMMERCIAL` — Must remain `false` unless you hold a commercial license from BRIA.

## Run Locally
```bash
cd api/inference
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

## Run Unit Tests
```bash
python3 -m unittest discover -s api/inference/tests
```


## Optional English handwriting OCR (TrOCR)

The optional `/v1/ocr/handwriting` endpoint uses the public `microsoft/trocr-small-handwritten` checkpoint (MIT model card). It is English handwriting only and must not be presented as Bengali handwriting recognition.

Install the additional CPU runtime on a separately provisioned host:

```bash
pip install -r requirements-ocr.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1
```

Set `VITE_OCR_API_ENDPOINT` in the frontend to the service origin and add the frontend HTTPS origin to `ALLOWED_ORIGINS`. The browser asks for explicit consent before sending each selected image or rendered PDF page. Uploads are validated and processed in memory; no OCR file is intentionally persisted. The default inference image does not install PyTorch/Transformers, so the endpoint returns 503 until the optional requirements are installed. CPU inference can be slow and is not a free-tier hosting guarantee.
