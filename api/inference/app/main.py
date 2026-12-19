"""PixelStudio Optional FastAPI GPU Inference Service entrypoint."""

from __future__ import annotations

import os
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .routers.segment import router as segment_router
from .routers.ocr import router as ocr_router
from .security.validation import parse_allowed_origins

app = FastAPI(
    title="PixelStudio Optional GPU Inference API",
    version="1.0.0",
    docs_url="/docs" if os.getenv("ENABLE_DOCS", "false").lower() == "true" else None,
    redoc_url=None,
)

allowed_origins = parse_allowed_origins(os.getenv("ALLOWED_ORIGINS"))
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
    expose_headers=[
        "X-PixelStudio-Model",
        "X-PixelStudio-Elapsed-Ms",
        "X-PixelStudio-FG-Ratio",
    ],
)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = response.headers.get("Cache-Control", "no-store")
    return response


@app.get("/health")
def health_check() -> JSONResponse:
    return JSONResponse(
        {
            "status": "ok",
            "service": "pixelstudio-inference",
            "permanent_storage": False,
        }
    )


app.include_router(segment_router)
app.include_router(ocr_router)
