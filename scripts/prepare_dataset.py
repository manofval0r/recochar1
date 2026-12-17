"""Build a clean, scene-separated 4-class YOLO dataset for DocLens / RecoChar1.

Classes:
  0: handwritten_note  (from user's 3 recorded notebook videos; 2 train, 1 val)
  1: printed_page      (rendered from local CSC309 course PDFs with realistic desk framing)
  2: receipt           (open CORD-v2 receipts via Hugging Face datasets-server, with fallback)
  3: formula           (high-contrast math/physics formula strips on paper/desk scenes)
"""
import io
import math
import os
import random
import shutil
import cv2
import fitz  # PyMuPDF
import numpy as np
import requests
from PIL import Image, ImageDraw, ImageFont

random.seed(42)
np.random.seed(42)

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AI_DIR = os.path.dirname(os.path.dirname(BASE))
RAW_IMAGES = os.path.join(BASE, "images")
DATASET_DIR = os.path.join(BASE, "dataset")

CLASSES = ["handwritten_note", "printed_page", "receipt", "formula"]


def ensure_dirs():
    if os.path.exists(DATASET_DIR):
        shutil.rmtree(DATASET_DIR)
    for split in ("train", "val"):
        os.makedirs(os.path.join(DATASET_DIR, split, "images"), exist_ok=True)
        os.makedirs(os.path.join(DATASET_DIR, split, "labels"), exist_ok=True)


def write_sample(split: str, name: str, img_bgr: np.ndarray, boxes: list[tuple[int, float, float, float, float]]):
    img_path = os.path.join(DATASET_DIR, split, "images", f"{name}.jpg")
    lbl_path = os.path.join(DATASET_DIR, split, "labels", f"{name}.txt")
    cv2.imwrite(img_path, img_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
    with open(lbl_path, "w", encoding="utf-8") as f:
        for cls_id, xc, yc, w, h in boxes:
            xc = min(max(xc, 0.01), 0.99)
            yc = min(max(yc, 0.01), 0.99)
            w = min(max(w, 0.02), 0.99)
            h = min(max(h, 0.02), 0.99)
            f.write(f"{cls_id} {xc:.6f} {yc:.6f} {w:.6f} {h:.6f}\n")


def make_desk_bg(w=640, h=640) -> np.ndarray:
    """Create a realistic textured desk/table background."""
    palettes = [
        (38, 42, 48),   # dark slate desk
        (64, 52, 42),   # warm walnut wood
        (95, 86, 76),   # light oak
        (28, 30, 34),   # matte black mat
        (115, 112, 108),  # concrete/stone
    ]
    base_col = np.array(random.choice(palettes), dtype=np.float32)
    bg = np.ones((h, w, 3), dtype=np.float32) * base_col
    noise = np.random.normal(0, 6.5, (h, w, 3)).astype(np.float32)
    # Subtle lighting gradient across desk
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    grad = ((xx / w - 0.5) * random.uniform(-22, 22) + (yy / h - 0.5) * random.uniform(-22, 22))[..., None]
    bg = np.clip(bg + noise + grad, 0, 255).astype(np.uint8)
    return bg


def composite_document(doc_bgr: np.ndarray, cls_id: int, canvas_size=640) -> tuple[np.ndarray, list[tuple[int, float, float, float, float]]]:
    """Place a document onto a textured desk with slight scale/rotation and return exact YOLO bbox."""
    bg = make_desk_bg(canvas_size, canvas_size)
    dh, dw = doc_bgr.shape[:2]
    target_frac = random.uniform(0.58, 0.86) if cls_id != 2 else random.uniform(0.38, 0.68)
    scale = (canvas_size * target_frac) / max(dh, dw)
    nw, nh = max(32, int(dw * scale)), max(32, int(dh * scale))
    resized = cv2.resize(doc_bgr, (nw, nh), interpolation=cv2.INTER_AREA)

    # Subtle paper lighting / warm tint
    tint = np.array([random.uniform(0.92, 1.04), random.uniform(0.94, 1.03), random.uniform(0.95, 1.05)], dtype=np.float32)
    resized = np.clip(resized.astype(np.float32) * tint, 0, 255).astype(np.uint8)

    angle = random.uniform(-8.0, 8.0)
    M = cv2.getRotationMatrix2D((nw / 2, nh / 2), angle, 1.0)
    cos_a, sin_a = abs(M[0, 0]), abs(M[0, 1])
    bw = int(nh * sin_a + nw * cos_a)
    bh = int(nh * cos_a + nw * sin_a)
    M[0, 2] += bw / 2 - nw / 2
    M[1, 2] += bh / 2 - nh / 2

    warped = cv2.warpAffine(resized, M, (bw, bh), borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0))
    mask = cv2.warpAffine(np.ones((nh, nw), dtype=np.uint8) * 255, M, (bw, bh), borderMode=cv2.BORDER_CONSTANT, borderValue=0)

    if bw >= canvas_size - 8 or bh >= canvas_size - 8:
        shrink = (canvas_size - 16) / max(bw, bh)
        bw, bh = int(bw * shrink), int(bh * shrink)
        warped = cv2.resize(warped, (bw, bh))
        mask = cv2.resize(mask, (bw, bh))

    x0 = random.randint(4, max(4, canvas_size - bw - 4))
    y0 = random.randint(4, max(4, canvas_size - bh - 4))

    roi = bg[y0 : y0 + bh, x0 : x0 + bw]
    m3 = (mask > 127)[..., None]
    roi[:] = np.where(m3, warped, roi)

    ys, xs = np.where(mask > 127)
    x1, x2 = x0 + int(xs.min()), x0 + int(xs.max())
    y1, y2 = y0 + int(ys.min()), y0 + int(ys.max())
    xc = ((x1 + x2) / 2) / canvas_size
    yc = ((y1 + y2) / 2) / canvas_size
    w_norm = (x2 - x1) / canvas_size
    h_norm = (y2 - y1) / canvas_size
    return bg, [(cls_id, xc, yc, w_norm, h_norm)]


def add_handwritten_notes():
    """Class 0: User's 3 real notebook videos (strict scene split: 2 train, 1 val)."""
    counts = {"train": 0, "val": 0}
    if not os.path.isdir(RAW_IMAGES):
        return counts
    for fname in sorted(os.listdir(RAW_IMAGES)):
        if not fname.lower().endswith((".jpg", ".png")):
            continue
        img = cv2.imread(os.path.join(RAW_IMAGES, fname))
        if img is None:
            continue
        # Keep notebook 2 ("9.28.49_AM_(1)") strictly in validation
        split = "val" if "(1)" in fname else "train"
        stem = os.path.splitext(fname)[0]
        # Full-page handwritten note box (slight margin inward)
        boxes = [(0, 0.50, 0.50, 0.90, 0.90)]
        write_sample(split, f"hw_{stem}", img, boxes)
        counts[split] += 1

        # Also add a desk-composited version of half the frames so YOLO handles zoomed-out camera views too
        if counts[split] % 2 == 0:
            comp, cboxes = composite_document(img, cls_id=0)
            write_sample(split, f"hw_desk_{stem}", comp, cboxes)
            counts[split] += 1
    return counts


def add_printed_pages():
    """Class 1: Render pages from local CSC309 PDFs onto realistic desk backgrounds."""
    counts = {"train": 0, "val": 0}
    pdf_candidates = [
        os.path.join(AI_DIR, "CSC309_Foundations_of_AI.pdf"),
        os.path.join(AI_DIR, "CSC309_Course_Outline.pdf"),
        os.path.join(AI_DIR, "assessments", "Yakubu Clothing Analytics.pdf"),
    ]
    pages = []
    for pdf_path in pdf_candidates:
        if not os.path.isfile(pdf_path):
            continue
        doc = fitz.open(pdf_path)
        for i in range(min(len(doc), 35)):
            pix = doc[i].get_pixmap(dpi=110)
            arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
            bgr = cv2.cvtColor(arr, cv2.COLOR_RGB2BGR) if pix.n == 3 else cv2.cvtColor(arr, cv2.COLOR_RGBA2BGR)
            pages.append((os.path.basename(pdf_path), i, bgr))
        doc.close()

    random.shuffle(pages)
    split_idx = max(1, int(len(pages) * 0.8))
    for idx, (src, pno, bgr) in enumerate(pages):
        split = "train" if idx < split_idx else "val"
        # Create 2 camera-like variations per page
        for v in range(2):
            comp, boxes = composite_document(bgr, cls_id=1)
            write_sample(split, f"print_{idx:03d}_v{v}", comp, boxes)
            counts[split] += 1
    return counts


def fetch_cord_receipts(limit=60) -> list[np.ndarray]:
    """Fetch open receipt images from Hugging Face naver-clova-ix/cord-v2."""
    imgs = []
    try:
        url = f"https://datasets-server.huggingface.co/rows?dataset=naver-clova-ix/cord-v2&config=default&split=train&offset=0&length={limit}"
        resp = requests.get(url, timeout=20)
        resp.raise_for_status()
        rows = resp.json().get("rows", [])
        for row in rows:
            img_info = row.get("row", {}).get("image", {})
            src = img_info.get("src")
            if not src:
                continue
            r = requests.get(src, timeout=15)
            if r.status_code == 200:
                arr = np.frombuffer(r.content, np.uint8)
                bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
                if bgr is not None:
                    imgs.append(bgr)
    except Exception as exc:
        print(f"CORD-v2 fetch warning ({exc}); falling back to synthetic thermal receipts for remainder.")
    return imgs


def generate_synthetic_receipt(seed_idx: int) -> np.ndarray:
    """Fallback realistic thermal POS receipt if HF network is blocked."""
    w, h = 260, random.randint(440, 560)
    paper = Image.new("RGB", (w, h), (random.randint(234, 246), random.randint(234, 244), random.randint(228, 240)))
    draw = ImageDraw.Draw(paper)
    stores = ["CAMPUS MART", "LAGOS FRESH POS", "BOOKSHOP LTD", "METRO PHARMACY", "CAFE EXPRESS"]
    items = [
        ("Notebook A4", 1200),
        ("Ballpoint Pen x2", 400),
        ("Bottled Water", 350),
        ("USB-C Cable", 2500),
        ("Coffee Latte", 1800),
        ("Printing 12pp", 600),
        ("Scientific Calc", 8500),
    ]
    y = 18
    draw.text((55, y), random.choice(stores), fill=(25, 25, 28))
    y += 22
    draw.text((22, y), f"DATE: 2026-12-{random.randint(1,28):02d}  REF #{1000+seed_idx}", fill=(55, 55, 60))
    y += 18
    draw.line([(16, y), (w - 16, y)], fill=(90, 90, 95), width=1)
    y += 14
    total = 0
    for name, price in random.sample(items, k=random.randint(3, 6)):
        total += price
        draw.text((18, y), f"{name:<18} N{price:>5}", fill=(30, 30, 34))
        y += 24
    y += 8
    draw.line([(16, y), (w - 16, y)], fill=(90, 90, 95), width=1)
    y += 14
    draw.text((18, y), f"SUBTOTAL          N{total:>5}", fill=(30, 30, 34))
    y += 22
    vat = int(total * 0.075)
    draw.text((18, y), f"VAT (7.5%)        N{vat:>5}", fill=(30, 30, 34))
    y += 24
    draw.text((18, y), f"TOTAL PAID        N{total+vat:>5}", fill=(10, 10, 12))
    y += 34
    draw.text((48, y), "THANK YOU FOR SHOPPING", fill=(70, 70, 75))
    return cv2.cvtColor(np.array(paper), cv2.COLOR_RGB2BGR)


def add_receipts():
    """Class 2: Open CORD-v2 receipts (+ synthetic fallback to ensure >= 60 samples)."""
    counts = {"train": 0, "val": 0}
    receipts = fetch_cord_receipts(limit=60)
    print(f"Fetched {len(receipts)} open CORD-v2 receipts from Hugging Face.")
    while len(receipts) < 60:
        receipts.append(generate_synthetic_receipt(len(receipts)))

    split_idx = int(len(receipts) * 0.8)
    for idx, bgr in enumerate(receipts):
        split = "train" if idx < split_idx else "val"
        comp, boxes = composite_document(bgr, cls_id=2)
        write_sample(split, f"rcpt_{idx:03d}", comp, boxes)
        counts[split] += 1
    return counts


def render_formula_card(formula_lines: list[str], dark_ink=True) -> np.ndarray:
    """Render clean mathematical / physics formula strips resembling textbook & notebook equations."""
    w = random.randint(320, 480)
    h = random.randint(120, 210)
    bg_tone = random.randint(232, 248)
    img = Image.new("RGB", (w, h), (bg_tone, bg_tone - random.randint(0, 6), bg_tone - random.randint(0, 10)))
    draw = ImageDraw.Draw(img)
    # Optional ruled notebook lines
    if random.random() < 0.5:
        for ly in range(28, h, 26):
            draw.line([(0, ly), (w, ly)], fill=(195, 205, 222), width=1)
    try:
        font = ImageFont.truetype("C:/Windows/Fonts/cambria.ttc", random.randint(24, 34))
    except Exception:
        try:
            font = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", random.randint(22, 30))
        except Exception:
            font = ImageFont.load_default()
    ink = (22, 26, 38) if dark_ink else (25, 48, 120)
    y = random.randint(18, 34)
    for line in formula_lines:
        draw.text((random.randint(18, 34), y), line, fill=ink, font=font)
        y += random.randint(36, 48)
    return cv2.cvtColor(np.array(img), cv2.COLOR_RGB2BGR)


def add_formulas():
    """Class 3: Mathematical & physics formulas placed cleanly on desk/paper backgrounds."""
    formula_pool = [
        ["F = G (M * m) / r^2", "G = F * r^2 / (M * m)"],
        ["x = (-b +/- sqrt(b^2 - 4ac)) / 2a"],
        ["E = m * c^2", "p = m * v"],
        ["a^2 + b^2 = c^2", "sin^2(x) + cos^2(x) = 1"],
        ["P(A|B) = P(B|A) * P(A) / P(B)"],
        ["f'(x) = lim (h->0) [f(x+h) - f(x)] / h"],
        ["V = I * R", "P = I^2 * R"],
        ["v = u + a * t", "s = u*t + 1/2 * a * t^2"],
        ["L(y, y^) = -sum y_i * log(y^_i)"],
        ["softmax(z_i) = e^(z_i) / sum(e^(z_j))"],
        ["IoU = Area(B_p n B_gt) / Area(B_p u B_gt)"],
        ["Precision = TP / (TP + FP)", "Recall = TP / (TP + FN)"],
        ["det(A) = a*d - b*c"],
        ["PV = n * R * T"],
        ["KE = 1/2 * m * v^2", "PE = m * g * h"],
        ["d/dx (e^x) = e^x", "int (1/x) dx = ln|x| + C"],
    ]
    counts = {"train": 0, "val": 0}
    for idx in range(70):
        split = "train" if idx < 56 else "val"
        # Use separate formula subsets for train vs val
        pool = formula_pool[:12] if split == "train" else formula_pool[12:]
        lines = random.choice(pool)
        card = render_formula_card(lines, dark_ink=(random.random() < 0.7))
        comp, boxes = composite_document(card, cls_id=3)
        write_sample(split, f"form_{idx:03d}", comp, boxes)
        counts[split] += 1
    return counts


def write_dataset_yaml():
    yaml_path = os.path.join(DATASET_DIR, "data.yaml")
    with open(yaml_path, "w", encoding="utf-8") as f:
        f.write(f"path: {DATASET_DIR.replace(os.sep, '/')}\n")
        f.write("train: train/images\n")
        f.write("val: val/images\n")
        f.write("names:\n")
        for i, name in enumerate(CLASSES):
            f.write(f"  {i}: {name}\n")
    return yaml_path


if __name__ == "__main__":
    ensure_dirs()
    c0 = add_handwritten_notes()
    c1 = add_printed_pages()
    c2 = add_receipts()
    c3 = add_formulas()
    ypath = write_dataset_yaml()
    print("Dataset prepared at:", ypath)
    print("  0 handwritten_note:", c0)
    print("  1 printed_page:    ", c1)
    print("  2 receipt:         ", c2)
    print("  3 formula:         ", c3)
