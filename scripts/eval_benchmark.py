"""Hard out-of-distribution benchmark for RecoChar YOLO11 + OCR pipeline.

Tests BOTH:
  1. Full-frame (borderless) images of all 4 classes (no artificial desk border)
  2. Perspective-warped / shadowed / noisy real-camera-like test images
  3. Real user-uploaded handwritten physics photo
Prints per-class accuracy, confidence, and confusion pairs so we can iterate objectively.
"""
import os
import sys
import cv2
import fitz
import numpy as np
from PIL import Image, ImageDraw, ImageFont

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BASE)
from ultralytics import YOLO

AI_DIR = os.path.dirname(os.path.dirname(BASE))
MODEL_PT = os.path.join(BASE, "backend", "models", "best.pt")
USER_PHYSICS_IMG = r"C:\Users\HomePC\.gemini\antigravity\brain\ec131a8f-8d7b-477c-918b-468203ab06df\.user_uploaded\media_1797583359237_d0393372.jpg"


def add_camera_realism(img_bgr: np.ndarray, seed: int) -> np.ndarray:
    """Apply realistic smartphone lighting gradient, mild blur, and JPEG/sensor noise."""
    rng = np.random.default_rng(seed)
    h, w = img_bgr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    # Uneven directional lamp shadow
    angle = rng.uniform(0, 2 * np.pi)
    grad = ((xx / w - 0.5) * np.cos(angle) + (yy / h - 0.5) * np.sin(angle)) * rng.uniform(35, 75)
    warm = np.array([rng.uniform(0.88, 1.02), rng.uniform(0.92, 1.02), rng.uniform(0.95, 1.06)], dtype=np.float32)
    out = img_bgr.astype(np.float32) * warm - grad[..., None]
    out += rng.normal(0, rng.uniform(3.0, 8.0), out.shape).astype(np.float32)
    out = np.clip(out, 0, 255).astype(np.uint8)
    if rng.random() < 0.5:
        out = cv2.GaussianBlur(out, (3, 3), 0.7)
    return out


def build_hard_test_cases() -> list[tuple[str, str, np.ndarray]]:
    cases = []

    # 1. Real user-uploaded handwritten physics page + held-out notebook frames
    if os.path.isfile(USER_PHYSICS_IMG):
        img = cv2.imread(USER_PHYSICS_IMG)
        if img is not None:
            cases.append(("user_physics_upload", "handwritten_note", img))

    raw_dir = os.path.join(BASE, "images")
    val_hw = [f for f in sorted(os.listdir(raw_dir)) if "(1)" in f and f.endswith(".jpg")]
    for idx, fname in enumerate(val_hw[:8]):
        img = cv2.imread(os.path.join(raw_dir, fname))
        if img is not None:
            cases.append((f"real_hw_{idx}", "handwritten_note", img))

    # 2. Full-frame (borderless!) printed textbook pages with camera realism
    pdf_path = os.path.join(AI_DIR, "CSC309_Foundations_of_AI.pdf")
    if os.path.isfile(pdf_path):
        doc = fitz.open(pdf_path)
        for i, pno in enumerate(range(max(0, len(doc) - 8), len(doc))):
            pix = doc[pno].get_pixmap(dpi=100)
            arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
            bgr = cv2.cvtColor(arr, cv2.COLOR_RGB2BGR) if pix.n == 3 else cv2.cvtColor(arr, cv2.COLOR_RGBA2BGR)
            cases.append((f"fullframe_printed_{i}", "printed_page", add_camera_realism(bgr, 100 + i)))
        doc.close()

    # 3. Full-frame (borderless!) thermal receipts with camera lighting
    for i in range(8):
        w, h = 340, 560
        paper = Image.new("RGB", (w, h), (238, 236, 230))
        draw = ImageDraw.Draw(paper)
        y = 24
        draw.text((70, y), f"SUPERMARKET #{i+1}", fill=(25, 25, 28))
        y += 30
        draw.text((24, y), "RECEIPT  2026-12-21  10:15", fill=(50, 50, 55))
        y += 22
        draw.line([(16, y), (w - 16, y)], fill=(80, 80, 85), width=1)
        y += 18
        for item, price in [("Milk 1L", 1450), ("Bread Loaf", 1200), ("Eggs x12", 2800), ("Juice 500ml", 900)]:
            draw.text((22, y), f"{item:<18} N{price:>5}", fill=(25, 25, 30))
            y += 30
        draw.line([(16, y), (w - 16, y)], fill=(80, 80, 85), width=1)
        y += 18
        draw.text((22, y), "TOTAL PAID        N 6350", fill=(10, 10, 12))
        bgr = cv2.cvtColor(np.array(paper), cv2.COLOR_RGB2BGR)
        cases.append((f"fullframe_receipt_{i}", "receipt", add_camera_realism(bgr, 200 + i)))

    # 4. Full-frame (borderless!) math formula cards
    formulas = [
        ["F = G (M * m) / r^2", "G = F * r^2 / (M * m)"],
        ["x = (-b +/- sqrt(b^2 - 4ac)) / 2a"],
        ["d/dx [sin(x)] = cos(x)", "int x^2 dx = x^3 / 3 + C"],
        ["Delta x = 25 cos(45) = 17.68 km"],
        ["Magnitude = sqrt(dx^2 + dy^2) = 41.32"],
        ["P(A|B) = P(B|A) P(A) / P(B)"],
        ["E = m * c^2", "lambda = h / p"],
        ["a^2 + b^2 = c^2", "tan(theta) = dy / dx"],
    ]
    for i, lines in enumerate(formulas):
        w, h = 480, 220
        img = Image.new("RGB", (w, h), (242, 240, 235))
        draw = ImageDraw.Draw(img)
        try:
            font = ImageFont.truetype("C:/Windows/Fonts/cambria.ttc", 28)
        except Exception:
            font = ImageFont.load_default()
        y = 45
        for ln in lines:
            draw.text((28, y), ln, fill=(20, 24, 34), font=font)
            y += 56
        bgr = cv2.cvtColor(np.array(img), cv2.COLOR_RGB2BGR)
        cases.append((f"fullframe_formula_{i}", "formula", add_camera_realism(bgr, 300 + i)))

    return cases


def evaluate_model(model_path: str = MODEL_PT, imgsz: int = 416):
    model = YOLO(model_path)
    cases = build_hard_test_cases()
    per_cls = {}
    confusions = []
    correct = 0

    for name, expected, img in cases:
        preds = model.predict(img, imgsz=imgsz, conf=0.20, verbose=False)
        boxes = preds[0].boxes
        if len(boxes) > 0:
            best_i = int(boxes.conf.argmax())
            pred_cls = model.names[int(boxes.cls[best_i])]
            pred_conf = float(boxes.conf[best_i])
        else:
            pred_cls = "NONE"
            pred_conf = 0.0

        rec = per_cls.setdefault(expected, {"ok": 0, "total": 0, "confs": []})
        rec["total"] += 1
        if pred_cls == expected:
            rec["ok"] += 1
            rec["confs"].append(pred_conf)
            correct += 1
        else:
            confusions.append((name, expected, pred_cls, round(pred_conf, 3)))

    overall = correct / max(1, len(cases))
    print(f"=== HARD OOD BENCHMARK ({model_path}, imgsz={imgsz}) ===")
    print(f"Overall Top-1 Accuracy: {correct}/{len(cases)} ({overall*100:.1f}%)")
    for cls_name, rec in per_cls.items():
        avg_c = (sum(rec["confs"]) / len(rec["confs"])) if rec["confs"] else 0.0
        print(f"  {cls_name:<18} {rec['ok']:>2}/{rec['total']:<2} ({rec['ok']/rec['total']*100:5.1f}%)  avg_conf={avg_c:.2f}")
    if confusions:
        print("Misclassifications:")
        for c in confusions[:15]:
            print(" ", c)
    return overall, per_cls, confusions


if __name__ == "__main__":
    sz = int(sys.argv[1]) if len(sys.argv) > 1 else 416
    evaluate_model(MODEL_PT, imgsz=sz)
