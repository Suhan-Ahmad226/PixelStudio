"""Optional English handwriting OCR endpoint using Microsoft's MIT-licensed TrOCR checkpoint.

The model and torch are optional dependencies. If they are not installed, this
endpoint returns 503 and the browser can continue using local Tesseract OCR.
"""
from __future__ import annotations

import io
import os
import time
from functools import lru_cache

from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from ..security.validation import (
    DEFAULT_MAX_IMAGE_PIXELS,
    DEFAULT_MAX_UPLOAD_BYTES,
    SlidingWindowRateLimiter,
    ValidationError,
    validate_dimensions,
    validate_upload_bytes,
)

router = APIRouter(prefix="/v1/ocr", tags=["ocr"])
MAX_BYTES = int(os.getenv("OCR_MAX_UPLOAD_BYTES", str(min(DEFAULT_MAX_UPLOAD_BYTES, 10 * 1024 * 1024))))
MAX_PIXELS = int(os.getenv("OCR_MAX_IMAGE_PIXELS", str(DEFAULT_MAX_IMAGE_PIXELS)))
limiter = SlidingWindowRateLimiter(
    max_requests=int(os.getenv("OCR_RATE_LIMIT_PER_MINUTE", "10")),
    window_seconds=60,
)


@lru_cache(maxsize=1)
def _load_trocr():
    try:
        import torch
        from transformers import TrOCRProcessor, VisionEncoderDecoderModel
    except ImportError as exc:
        raise RuntimeError(
            "TrOCR is not installed on this server. Install api/inference/requirements-ocr.txt."
        ) from exc

    model_id = os.getenv("TROCR_MODEL_ID", "microsoft/trocr-small-handwritten")
    processor = TrOCRProcessor.from_pretrained(model_id)
    model = VisionEncoderDecoderModel.from_pretrained(model_id)
    model.eval()
    if hasattr(torch, "set_num_threads"):
        torch.set_num_threads(max(1, int(os.getenv("OCR_CPU_THREADS", "2"))))
    return torch, processor, model


@router.post("/handwriting")
async def recognize_english_handwriting(
    request: Request,
    file: UploadFile = File(...),
) -> dict:
    client_ip = request.client.host if request.client else "unknown"
    if not limiter.allow(client_ip):
        raise HTTPException(status_code=429, detail="OCR rate limit exceeded. Please wait before retrying.")

    raw = await file.read(MAX_BYTES + 1)
    try:
        validate_upload_bytes(raw, max_bytes=MAX_BYTES)
    except ValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    try:
        with Image.open(io.BytesIO(raw)) as opened:
            validate_dimensions(opened.width, opened.height, max_pixels=MAX_PIXELS)
            image = ImageOps.exif_transpose(opened).convert("RGB")
            # Copy detaches the image from the in-memory decoder before inference.
            image = image.copy()
    except ValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(status_code=400, detail="Unable to decode the uploaded image safely.") from exc

    started = time.perf_counter()
    try:
        torch, processor, model = _load_trocr()
        pixel_values = processor(images=image, return_tensors="pt").pixel_values
        with torch.inference_mode():
            generated_ids = model.generate(pixel_values, max_new_tokens=160, num_beams=1)
        text = processor.batch_decode(generated_ids, skip_special_tokens=True)[0]
    except RuntimeError as exc:
        if "not installed" in str(exc):
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        raise HTTPException(status_code=503, detail="TrOCR runtime is unavailable on this server.") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Handwriting OCR inference failed.") from exc
    finally:
        try:
            image.close()
        except Exception:
            pass

    return {
        "text": text,
        "model": os.getenv("TROCR_MODEL_ID", "microsoft/trocr-small-handwritten"),
        "language": "en",
        "elapsed_ms": int((time.perf_counter() - started) * 1000),
        "storage": "memory-only",
    }
