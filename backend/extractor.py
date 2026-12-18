"""DocLens / RecoChar1 inference engine: YOLO11 + OpenCV QR + RapidOCR + Structured Formatters."""
from __future__ import annotations

import base64
import json
import os
import re
import time
from typing import Any

import cv2
import numpy as np
import requests

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL_PT = os.path.join(BASE, "backend", "models", "best.pt")
METRICS_JSON = os.path.join(BASE, "backend", "models", "metrics.json")

_yolo_model = None
_ocr_engine = None
_qr_detector = cv2.QRCodeDetector()


def get_yolo():
    global _yolo_model
    if _yolo_model is None and os.path.isfile(MODEL_PT):
        from ultralytics import YOLO
        _yolo_model = YOLO(MODEL_PT)
    return _yolo_model


def get_ocr():
    global _ocr_engine
    if _ocr_engine is None:
        from rapidocr_onnxruntime import RapidOCR
        _ocr_engine = RapidOCR()
    return _ocr_engine


def compute_sharpness(img_bgr: np.ndarray) -> float:
    gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
    return round(float(cv2.Laplacian(gray, cv2.CV_64F).var()), 1)


def detect_qr_codes(img_bgr: np.ndarray) -> list[dict[str, Any]]:
    h, w = img_bgr.shape[:2]
    results = []
    try:
        ok, decoded_info, points, _ = _qr_detector.detectAndDecodeMulti(img_bgr)
        if ok and decoded_info:
            for idx, text in enumerate(decoded_info):
                if not text:
                    continue
                pts = points[idx] if points is not None and idx < len(points) else None
                box = None
                if pts is not None:
                    xs, ys = pts[:, 0], pts[:, 1]
                    box = [
                        round(float(xs.min()) / w, 4),
                        round(float(ys.min()) / h, 4),
                        round(float(xs.max()) / w, 4),
                        round(float(ys.max()) / h, 4),
                    ]
                results.append({
                    "data": text,
                    "is_url": bool(re.match(r"^https?://", text.strip(), re.I)),
                    "bbox": box,
                })
    except Exception:
        text, pts, _ = _qr_detector.detectAndDecode(img_bgr)
        if text:
            box = None
            if pts is not None and len(pts) > 0:
                p = pts.reshape(-1, 2)
                box = [
                    round(float(p[:, 0].min()) / w, 4),
                    round(float(p[:, 1].min()) / h, 4),
                    round(float(p[:, 0].max()) / w, 4),
                    round(float(p[:, 1].max()) / h, 4),
                ]
            results.append({
                "data": text,
                "is_url": bool(re.match(r"^https?://", text.strip(), re.I)),
                "bbox": box,
            })
    return results


def detect_diagram_presence(img_bgr: np.ndarray) -> bool:
    """Lightweight heuristic: checks for large closed geometric boxes/arrows."""
    gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray, 60, 160)
    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    h, w = img_bgr.shape[:2]
    area_img = h * w
    large_shapes = 0
    for cnt in contours:
        area = cv2.contourArea(cnt)
        if 0.015 * area_img < area < 0.45 * area_img:
            peri = cv2.arcLength(cnt, True)
            approx = cv2.approxPolyDP(cnt, 0.04 * peri, True)
            if 3 <= len(approx) <= 8:
                large_shapes += 1
    return large_shapes >= 2


def preprocess_for_ocr(img_bgr: np.ndarray, enhance_ink: bool = False) -> np.ndarray:
    """Upscale low-res frames and normalize uneven lighting before OCR."""
    h, w = img_bgr.shape[:2]
    work = img_bgr
    if max(h, w) < 1100:
        scale = 1100.0 / max(h, w)
        work = cv2.resize(work, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_CUBIC)
    if enhance_ink:
        work = enhance_scan_ink(work)
    else:
        # Gentle background illumination normalization to lift dim notebook shadows
        gray = cv2.cvtColor(work, cv2.COLOR_BGR2GRAY)
        bg = cv2.GaussianBlur(gray, (0, 0), 31)
        norm = cv2.divide(gray, np.maximum(bg, 1), scale=245)
        work = cv2.cvtColor(norm, cv2.COLOR_GRAY2BGR)
    return work


def clean_ocr_text(text: str) -> str:
    """Strip stray CJK glyphs/full-width punctuation hallucinated on cursive English."""
    # Replace common full-width punctuation with ASCII equivalents
    trans = str.maketrans("（），。：；！？【】·、", "(),.:;!?[]. ")
    s = text.translate(trans)
    # Remove stray CJK unified ideographs
    s = re.sub(r"[\u4e00-\u9fff\u3400-\u4dbf]+", "", s)
    s = re.sub(r"\s{2,}", " ", s).strip()
    return s


def run_ocr(img_bgr: np.ndarray, min_conf: float = 0.45) -> list[dict[str, Any]]:
    ocr = get_ocr()
    res, _ = ocr(img_bgr)
    items = []
    if not res:
        return items
    for entry in res:
        box, text, score = entry
        conf = float(score)
        cleaned = clean_ocr_text(text)
        if not cleaned or conf < min_conf:
            continue
        xs = [p[0] for p in box]
        ys = [p[1] for p in box]
        items.append({
            "text": cleaned,
            "confidence": round(conf, 3),
            "x": float(min(xs)),
            "y": float(min(ys)),
            "x2": float(max(xs)),
            "y2": float(max(ys)),
            "yc": float((min(ys) + max(ys)) / 2.0),
        })
    items.sort(key=lambda it: (round(it["yc"] / 24.0), it["x"]))
    return items


def group_into_rows(ocr_items: list[dict[str, Any]], y_tol: float = 24.0) -> list[list[dict[str, Any]]]:
    if not ocr_items:
        return []
    rows: list[list[dict[str, Any]]] = []
    for item in sorted(ocr_items, key=lambda i: i["yc"]):
        placed = False
        for row in rows:
            avg_y = sum(r["yc"] for r in row) / len(row)
            if abs(item["yc"] - avg_y) <= y_tol:
                row.append(item)
                placed = True
                break
        if not placed:
            rows.append([item])
    for row in rows:
        row.sort(key=lambda r: r["x"])
    return rows


def extract_formulas(lines: list[str]) -> list[str]:
    formulas = []
    math_re = re.compile(r"(=|->|sqrt|\^|\\frac|\b(?:sin|cos|tan|log|lim|sum|int)\b|\+/-)")
    for line in lines:
        if len(line) < 4 or not math_re.search(line):
            continue
        # Reject lines that are mostly punctuation/noise
        alnum = sum(ch.isalnum() for ch in line)
        if alnum / max(1, len(line)) < 0.45:
            continue
        tex = (
            line.replace("->", r"\rightarrow ")
            .replace("+/-", r"\pm ")
            .replace("*", r"\cdot ")
        )
        tex = re.sub(r"sqrt\(([^)]+)\)", r"\\sqrt{\1}", tex)
        tex = re.sub(r"\b(sin|cos|tan|log)\b", r"\\\1", tex)
        if tex not in formulas:
            formulas.append(tex)
    return formulas


def build_markdown_table(rows: list[list[dict[str, Any]]], img_width: int) -> str | None:
    """Only emit a Markdown table when >= 3 multi-column rows share vertically aligned columns."""
    multi_col = [r for r in rows if 2 <= len(r) <= 6]
    if len(multi_col) < 3:
        return None
    # Check that second-column x-positions align within 9% of image width
    col2_xs = [r[1]["x"] for r in multi_col]
    spread = (max(col2_xs) - min(col2_xs)) / max(1, img_width)
    if spread > 0.09:
        return None
    col_count = max(len(r) for r in multi_col)
    md_lines = []
    header = [c["text"] for c in multi_col[0]] + [""] * (col_count - len(multi_col[0]))
    md_lines.append("| " + " | ".join(header) + " |")
    md_lines.append("| " + " | ".join(["---"] * col_count) + " |")
    for r in multi_col[1:]:
        vals = [c["text"] for c in r] + [""] * (col_count - len(r))
        md_lines.append("| " + " | ".join(vals) + " |")
    return "\n".join(md_lines)


def parse_receipt_items(lines: list[str]) -> dict[str, Any]:
    items = []
    total_detected = None
    price_re = re.compile(r"(.+?)\s+(?:N|NGN|\$|£|€)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*$")
    for line in lines:
        m = price_re.search(line)
        if not m:
            continue
        label = m.group(1).strip(" .:-")
        val = float(m.group(2).replace(",", ""))
        if re.search(r"\b(total|grand|amount due|paid)\b", label, re.I):
            total_detected = val
        elif not re.search(r"\b(date|ref|tel|phone|vat|tax|sub)\b", label, re.I):
            items.append({"item": label, "amount": val})
    computed = round(sum(i["amount"] for i in items), 2)
    return {
        "items": items,
        "computed_sum": computed,
        "detected_total": total_detected,
    }


def optional_gemini_refine(img_bgr: np.ndarray, primary_class: str, api_key: str | None) -> str | None:
    key = api_key or os.environ.get("GEMINI_API_KEY")
    if not key:
        return None
    try:
        ok, buf = cv2.imencode(".jpg", img_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
        if not ok:
            return None
        b64 = base64.b64encode(buf.tobytes()).decode("ascii")
        prompt = (
            f"The custom YOLO vision model classified this image as '{primary_class}'. "
            "Transcribe the content cleanly into GitHub-Flavored Markdown. "
            "Use Markdown tables for any tabular data, $$LaTeX$$ for mathematical formulas, "
            "and a brief Mermaid diagram block or structured bullet outline if a diagram is visible. "
            "Return only the formatted Markdown."
        )
        for model_name in ("gemini-2.5-flash", "gemini-2.0-flash"):
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={key}"
            payload = {
                "contents": [{
                    "parts": [
                        {"text": prompt},
                        {"inline_data": {"mime_type": "image/jpeg", "data": b64}},
                    ]
                }]
            }
            r = requests.post(url, json=payload, timeout=22)
            if r.status_code == 200:
                data = r.json()
                return data["candidates"][0]["content"]["parts"][0]["text"]
    except Exception:
        return None
    return None


def enhance_scan_ink(img_bgr: np.ndarray) -> np.ndarray:
    """Gentle CLAHE luminance boost + unsharp mask so faint handwriting pops for OCR."""
    lab = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2LAB)
    l_ch, a_ch, b_ch = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.2, tileGridSize=(8, 8))
    l_eq = clahe.apply(l_ch)
    merged = cv2.cvtColor(cv2.merge([l_eq, a_ch, b_ch]), cv2.COLOR_LAB2BGR)
    blur = cv2.GaussianBlur(merged, (0, 0), 1.2)
    return cv2.addWeighted(merged, 1.35, blur, -0.35, 0)


def encode_preview_data_url(img_bgr: np.ndarray, max_dim: int = 720) -> str | None:
    h, w = img_bgr.shape[:2]
    if max(h, w) > max_dim:
        scale = max_dim / max(h, w)
        img_bgr = cv2.resize(img_bgr, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".jpg", img_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 84])
    if not ok:
        return None
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")


def analyze_image(
    img_bgr: np.ndarray,
    conf: float = 0.25,
    auto_crop: bool = True,
    enhance_ink: bool = False,
    gemini_key: str | None = None,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    h, w = img_bgr.shape[:2]
    sharpness = compute_sharpness(img_bgr)

    # 1. Stage 1: Custom-trained YOLO11 detection
    detections = []
    yolo = get_yolo()
    if yolo is not None:
        preds = yolo.predict(img_bgr, imgsz=416, conf=conf, verbose=False)
        for p in preds:
            for box in p.boxes:
                cls_id = int(box.cls[0])
                score = round(float(box.conf[0]), 4)
                x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].tolist()]
                detections.append({
                    "class_id": cls_id,
                    "class_name": yolo.names[cls_id],
                    "confidence": score,
                    "bbox": [
                        round(x1 / w, 4),
                        round(y1 / h, 4),
                        round(x2 / w, 4),
                        round(y2 / h, 4),
                    ],
                })
    detections.sort(key=lambda d: d["confidence"], reverse=True)

    # 2. Stage 2a: OpenCV QR Code detection & decoding
    qr_codes = detect_qr_codes(img_bgr)
    for qr in qr_codes:
        if qr.get("bbox"):
            detections.append({
                "class_id": 99,
                "class_name": "qr_code",
                "confidence": 1.0,
                "bbox": qr["bbox"],
            })

    # 3. Stage 2b: Auto-crop using Stage 1 YOLO box + optional ink enhancement before RapidOCR
    crop = img_bgr
    primary_class = detections[0]["class_name"] if detections else "document"
    cropped = False
    if auto_crop and detections and detections[0]["class_name"] != "qr_code":
        bx1, by1, bx2, by2 = detections[0]["bbox"]
        px1, py1 = max(0, int(bx1 * w)), max(0, int(by1 * h))
        px2, py2 = min(w, int(bx2 * w)), min(h, int(by2 * h))
        if (px2 - px1) > 40 and (py2 - py1) > 40:
            crop = img_bgr[py1:py2, px1:px2]
            cropped = True

    ocr_input = preprocess_for_ocr(crop, enhance_ink=enhance_ink)
    cropped_preview = encode_preview_data_url(ocr_input) if (cropped or enhance_ink) else None

    ocr_h, ocr_w = ocr_input.shape[:2]
    crop_x1, crop_y1, crop_x2, crop_y2 = 0.0, 0.0, 1.0, 1.0
    if cropped and detections and detections[0]["class_name"] != "qr_code":
        crop_x1, crop_y1, crop_x2, crop_y2 = detections[0]["bbox"]

    ocr_items = run_ocr(ocr_input)
    rows = group_into_rows(ocr_items)
    lines = [" ".join(c["text"] for c in r) for r in rows]
    ocr_lines = []
    for r in rows:
        rx1 = min(c["x"] for c in r) / max(1, ocr_w)
        ry1 = min(c["y"] for c in r) / max(1, ocr_h)
        rx2 = max(c["x2"] for c in r) / max(1, ocr_w)
        ry2 = max(c["y2"] for c in r) / max(1, ocr_h)
        # Map crop-relative box back to full-image normalized coordinates
        fx1 = round(crop_x1 + rx1 * (crop_x2 - crop_x1), 4)
        fy1 = round(crop_y1 + ry1 * (crop_y2 - crop_y1), 4)
        fx2 = round(crop_x1 + rx2 * (crop_x2 - crop_x1), 4)
        fy2 = round(crop_y1 + ry2 * (crop_y2 - crop_y1), 4)
        ocr_lines.append({
            "text": " ".join(c["text"] for c in r),
            "confidence": round(sum(c["confidence"] for c in r) / max(1, len(r)), 3),
            "bbox": [fx1, fy1, fx2, fy2],
        })
    avg_ocr_conf = round(
        sum(l["confidence"] for l in ocr_lines) / max(1, len(ocr_lines)), 3
    ) if ocr_lines else 0.0
    plain_text = "\n".join(lines)

    formulas = extract_formulas(lines)
    md_table = build_markdown_table(rows, ocr_input.shape[1])
    receipt_data = parse_receipt_items(lines) if primary_class == "receipt" else None
    has_diagram = detect_diagram_presence(crop)

    # Assemble clean Markdown representation
    md_parts = []
    if qr_codes:
        md_parts.append("### Decoded QR Codes\n" + "\n".join(f"- `{q['data']}`" for q in qr_codes))
    if formulas:
        md_parts.append("### Detected Formulas (LaTeX)\n" + "\n".join(f"$$\n{f}\n$$" for f in formulas))
    if receipt_data and receipt_data["items"]:
        rcpt_rows = ["| Item | Amount |", "| --- | ---: |"]
        for it in receipt_data["items"]:
            rcpt_rows.append(f"| {it['item']} | {it['amount']:,.2f} |")
        total_val = receipt_data["detected_total"] or receipt_data["computed_sum"]
        rcpt_rows.append(f"| **Total** | **{total_val:,.2f}** |")
        md_parts.append("### Receipt Breakdown\n" + "\n".join(rcpt_rows))
    elif md_table:
        md_parts.append("### Structured Table\n" + md_table)
    if plain_text:
        md_parts.append("### Extracted Text\n" + plain_text)
    if has_diagram:
        md_parts.append("> *Visual diagram/geometric structure detected in frame.*")

    markdown_output = "\n\n".join(md_parts) if md_parts else "_No readable text or code detected. Try holding the page steady under brighter light._"

    # Optional Gemini Vision enhancement when API key is configured
    ai_markdown = optional_gemini_refine(crop, primary_class, gemini_key)
    if ai_markdown:
        markdown_output = ai_markdown

    latency_ms = round((time.perf_counter() - t0) * 1000, 1)
    return {
        "primary_class": primary_class,
        "detections": detections,
        "qr_codes": qr_codes,
        "plain_text": plain_text,
        "markdown": markdown_output,
        "formulas": formulas,
        "ocr_lines": ocr_lines,
        "avg_ocr_confidence": avg_ocr_conf,
        "has_table": bool(md_table),
        "has_diagram": has_diagram,
        "receipt": receipt_data,
        "sharpness": sharpness,
        "cropped_preview": cropped_preview,
        "ai_enhanced": bool(ai_markdown),
        "latency_ms": latency_ms,
        "image_size": {"width": w, "height": h},
    }


def load_metrics() -> dict[str, Any]:
    if os.path.isfile(METRICS_JSON):
        with open(METRICS_JSON, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"status": "not_trained"}
