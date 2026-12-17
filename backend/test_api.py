"""Automated tests for RecoChar1 / DocLens FastAPI backend."""
import os
import cv2
import numpy as np
from fastapi.testclient import TestClient

from backend.main import app

client = TestClient(app)
BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def test_health_and_metrics():
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    m = client.get("/api/metrics")
    assert m.status_code == 200
    assert "overall" in m.json()


def test_analyze_real_handwritten_frame():
    img_dir = os.path.join(BASE, "images")
    sample = next(f for f in sorted(os.listdir(img_dir)) if f.endswith(".jpg"))
    with open(os.path.join(img_dir, sample), "rb") as f:
        r = client.post("/api/analyze", files={"file": (sample, f, "image/jpeg")})
    assert r.status_code == 200
    body = r.json()
    assert "detections" in body
    assert "markdown" in body
    assert body["sharpness"] > 0
    assert len(body["detections"]) >= 1


def test_analyze_rejects_bad_bytes():
    r = client.post("/api/analyze", files={"file": ("bad.jpg", b"not-an-image", "image/jpeg")})
    assert r.status_code == 400
