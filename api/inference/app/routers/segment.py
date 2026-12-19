"""Segmentation and model discovery FastAPI routes."""

from __future__ import annotations

import os
import shutil
import tempfile
import time
from pathlib import Path
from typing import Dict

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import Response

from ..engines.base import EngineUnavailableError, SegmentationEngine
from ..engines.birefnet_engine import BiRefNetEngine
from ..engines.modnet_engine import MODNetEngine
from ..engines.sam2_engine import SAM2Engine
from ..models.registry import is_model_allowed, list_public_models
from ..postprocessing.matte import validate_alpha_mask_png
from ..preprocessing.image_prep import decode_and_save_sanitized_png
from ..security.validation import (
    DEFAULT_MAX_IMAGE_PIXELS,
    DEFAULT_MAX_UPLOAD_BYTES,
    DEFAULT_RATE_LIMIT_PER_MINUTE,
    SlidingWindowRateLimiter,
    ValidationError,
    sanitize_filename,
    validate_upload_bytes,
)

router = APIRouter(prefix="/v1", tags=["inference"])

ENGINES: Dict[str, SegmentationEngine] = {
    "birefnet": BiRefNetEngine(),
    "modnet": MODNetEngine(),
    "sam2": SAM2Engine(),
}

_max_upload_bytes = int(os.getenv("MAX_UPLOAD_BYTES", str(DEFAULT_MAX_UPLOAD_BYTES)))
_max_image_pixels = int(os.getenv("MAX_IMAGE_PIXELS", str(DEFAULT_MAX_IMAGE_PIXELS)))
_rate_limiter = SlidingWindowRateLimiter(
    max_requests=int(os.getenv("RATE_LIMIT_PER_MINUTE", str(DEFAULT_RATE_LIMIT_PER_MINUTE))),
    window_seconds=60,
)


@router.get("/models")
def get_models() -> dict:
    models = list_public_models()
    for item in models:
        engine = ENGINES.get(item["id"])
        if engine:
            avail, reason = engine.is_available()
            item["runtime_ready"] = avail
            item["runtime_status"] = reason
        else:
            item["runtime_ready"] = False
            item["runtime_status"] = "No runtime adapter registered."
    return {"models": models}


@router.post("/segment")
async def segment_image(
    request: Request,
    file: UploadFile = File(...),
    model: str = Form("birefnet"),
) -> Response:
    client_ip = request.client.host if request.client else "unknown"
    if not _rate_limiter.allow(client_ip):
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded. Please wait a minute or continue using on-device processing.",
        )

    allowed, reason = is_model_allowed(model)
    if not allowed:
        raise HTTPException(status_code=403, detail=reason or "Model is not permitted.")

    engine = ENGINES.get(model)
    if engine is None:
        raise HTTPException(status_code=503, detail=f"Model '{model}' has no configured server engine.")

    avail, avail_reason = engine.is_available()
    if not avail:
        raise HTTPException(status_code=503, detail=avail_reason)

    raw_bytes = await file.read(_max_upload_bytes + 1)
    try:
        validate_upload_bytes(raw_bytes, max_bytes=_max_upload_bytes)
    except ValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    safe_name = sanitize_filename(file.filename)
    tmp_dir = tempfile.mkdtemp(prefix="pixelstudio_")
    started_at = time.perf_counter()
    try:
        input_path = Path(tmp_dir) / f"in-{safe_name}.png"
        output_path = Path(tmp_dir) / "mask.png"

        try:
            decode_and_save_sanitized_png(raw_bytes, input_path, max_pixels=_max_image_pixels)
        except ValidationError as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Unable to decode uploaded image.") from exc

        try:
            engine.segment_to_alpha_png(input_path, output_path)
        except EngineUnavailableError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(status_code=500, detail="Inference failed on the server.") from exc

        metrics = validate_alpha_mask_png(output_path)
        if metrics["foreground_ratio"] < 0.002 or metrics["foreground_ratio"] > 0.998:
            raise HTTPException(
                status_code=422,
                detail="Segmentation did not produce a separable foreground mask.",
            )

        out_bytes = output_path.read_bytes()
        elapsed_ms = int((time.perf_counter() - started_at) * 1000)
        return Response(
            content=out_bytes,
            media_type="image/png",
            headers={
                "Cache-Control": "no-store",
                "X-PixelStudio-Model": model,
                "X-PixelStudio-Elapsed-Ms": str(elapsed_ms),
                "X-PixelStudio-FG-Ratio": str(metrics["foreground_ratio"]),
            },
        )
    finally:
        # Guaranteed immediate ephemeral cleanup before returning response
        shutil.rmtree(tmp_dir, ignore_errors=True)
