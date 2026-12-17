"""FastAPI service for DocLens / RecoChar1."""
from __future__ import annotations

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from backend.extractor import analyze_image, get_yolo, load_metrics

app = FastAPI(title="RecoChar API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "model_loaded": get_yolo() is not None,
    }


@app.get("/api/metrics")
def metrics():
    return load_metrics()


@app.post("/api/analyze")
async def analyze(
    file: UploadFile = File(...),
    conf: float = Form(0.25),
    auto_crop: bool = Form(True),
    enhance_ink: bool = Form(False),
    x_gemini_key: str | None = Header(default=None),
):
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty file upload.")
    arr = np.frombuffer(raw, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(status_code=400, detail="Unsupported or corrupted image file.")
    return analyze_image(
        img,
        conf=conf,
        auto_crop=auto_crop,
        enhance_ink=enhance_ink,
        gemini_key=x_gemini_key,
    )
