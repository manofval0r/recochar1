"""Build v2 domain-hardened 4-class YOLO dataset for RecoChar.

Fixes all v1 failure modes identified by eval_benchmark.py:
  - Both FULL-FRAME (borderless) and DESK-COMPOSITED views for every class
  - Realistic smartphone lighting gradients, shadows, sensor noise, and mild blur
  - Distinct visual signatures:
      0: handwritten_note  (user's 3 real notebook videos; 2 train, 1 val strictly separated)
      1: printed_page      (local CSC309 PDFs — dense multi-paragraph/header printed pages)
      2: receipt           (thermal POS receipts with monospace columns, dashed rules, barcode)
      3: formula           (clean high-contrast math equations without notebook ruled lines)
"""
import os
import random
import shutil
import cv2
import pymupdf
import numpy as np
from PIL import Image, ImageDraw, ImageFont

random.seed(101)
np.random.seed(101)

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
    cv2.imwrite(img_path, img_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
    with open(lbl_path, "w", encoding="utf-8") as f:
        for cls_id, xc, yc, w, h in boxes:
            xc = min(max(xc, 0.01), 0.99)
            yc = min(max(yc, 0.01), 0.99)
            w = min(max(w, 0.02), 0.99)
            h = min(max(h, 0.02), 0.99)
            f.write(f"{cls_id} {xc:.6f} {yc:.6f} {w:.6f} {h:.6f}\n")


def apply_camera_realism(img_bgr: np.ndarray) -> np.ndarray:
    """Simulate real smartphone lighting, shadows, warm/cool white balance, and lens blur."""
    h, w = img_bgr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    angle = random.uniform(0, 6.283)
    strength = random.uniform(22, 68)
    grad = ((xx / w - 0.5) * np.cos(angle) + (yy / h - 0.5) * np.sin(angle)) * strength
    wb = np.array([random.uniform(0.86, 1.05), random.uniform(0.90, 1.04), random.uniform(0.92, 1.08)], dtype=np.float32)
    out = img_bgr.astype(np.float32) * wb - grad[..., None]
    out += np.random.normal(0, random.uniform(2.5, 7.5), out.shape).astype(np.float32)
    out = np.clip(out, 0, 255).astype(np.uint8)
    if random.random() < 0.35:
        out = cv2.GaussianBlur(out, (3, 3), random.uniform(0.4, 0.9))
    return out


def make_desk_bg(w=640, h=640) -> np.ndarray:
    palettes = [
        (34, 38, 42),
        (68, 54, 42),
        (104, 92, 80),
        (24, 28, 28),
        (125, 120, 114),
        (165, 160, 152),
    ]
    base_col = np.array(random.choice(palettes), dtype=np.float32)
    bg = np.ones((h, w, 3), dtype=np.float32) * base_col
    noise = np.random.normal(0, 7.0, (h, w, 3)).astype(np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    grad = ((xx / w - 0.5) * random.uniform(-28, 28) + (yy / h - 0.5) * random.uniform(-28, 28))[..., None]
    return np.clip(bg + noise + grad, 0, 255).astype(np.uint8)


def composite_document(doc_bgr: np.ndarray, cls_id: int, canvas_size=640) -> tuple[np.ndarray, list[tuple[int, float, float, float, float]]]:
    bg = make_desk_bg(canvas_size, canvas_size)
    doc_bgr = apply_camera_realism(doc_bgr)
    dh, dw = doc_bgr.shape[:2]
    target_frac = random.uniform(0.56, 0.88) if cls_id != 2 else random.uniform(0.42, 0.78)
    scale = (canvas_size * target_frac) / max(dh, dw)
    nw, nh = max(40, int(dw * scale)), max(40, int(dh * scale))
    resized = cv2.resize(doc_bgr, (nw, nh), interpolation=cv2.INTER_AREA)

    angle = random.uniform(-10.0, 10.0)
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
    roi[:] = np.where((mask > 127)[..., None], warped, roi)

    ys, xs = np.where(mask > 127)
    x1, x2 = x0 + int(xs.min()), x0 + int(xs.max())
    y1, y2 = y0 + int(ys.min()), y0 + int(ys.max())
    return bg, [(cls_id, ((x1 + x2) / 2) / canvas_size, ((y1 + y2) / 2) / canvas_size, (x2 - x1) / canvas_size, (y2 - y1) / canvas_size)]


def fullframe_document(doc_bgr: np.ndarray, cls_id: int) -> tuple[np.ndarray, list[tuple[int, float, float, float, float]]]:
    """Borderless full-frame phone capture with realistic lighting & slight crop jitter."""
    h, w = doc_bgr.shape[:2]
    mx = int(w * random.uniform(0.0, 0.06))
    my = int(h * random.uniform(0.0, 0.06))
    cropped = doc_bgr[my : h - my if my else h, mx : w - mx if mx else w]
    realistic = apply_camera_realism(cropped)
    return realistic, [(cls_id, 0.50, 0.50, 0.94, 0.94)]


def add_handwritten_notes():
    counts = {"train": 0, "val": 0}
    if not os.path.isdir(RAW_IMAGES):
        return counts
    for fname in sorted(os.listdir(RAW_IMAGES)):
        if not fname.lower().endswith((".jpg", ".png")):
            continue
        img = cv2.imread(os.path.join(RAW_IMAGES, fname))
        if img is None:
            continue
        split = "val" if "(1)" in fname else "train"
        stem = os.path.splitext(fname)[0]
        # 1. Raw real full-frame
        write_sample(split, f"hw_{stem}", img, [(0, 0.50, 0.50, 0.92, 0.92)])
        counts[split] += 1
        # 2. Desk-composited view (50% of frames)
        if counts[split] % 2 == 0:
            comp, cboxes = composite_document(img, cls_id=0)
            write_sample(split, f"hw_desk_{stem}", comp, cboxes)
            counts[split] += 1
        # 3. Lighting-shifted full-frame (train only)
        if split == "train" and counts[split] % 3 == 0:
            lit, lboxes = fullframe_document(img, cls_id=0)
            write_sample(split, f"hw_lit_{stem}", lit, lboxes)
            counts[split] += 1
    return counts


def add_printed_pages():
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
        doc = pymupdf.open(pdf_path)
        for i in range(min(len(doc), 36)):
            pix = doc[i].get_pixmap(dpi=110)
            arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
            bgr = cv2.cvtColor(arr, cv2.COLOR_RGB2BGR) if pix.n == 3 else cv2.cvtColor(arr, cv2.COLOR_RGBA2BGR)
            pages.append(bgr)
        doc.close()

    random.shuffle(pages)
    split_idx = max(1, int(len(pages) * 0.8))
    for idx, bgr in enumerate(pages):
        split = "train" if idx < split_idx else "val"
        # Full-frame version
        ff, fboxes = fullframe_document(bgr, cls_id=1)
        write_sample(split, f"print_ff_{idx:03d}", ff, fboxes)
        counts[split] += 1
        # Desk-composited version
        comp, cboxes = composite_document(bgr, cls_id=1)
        write_sample(split, f"print_desk_{idx:03d}", comp, cboxes)
        counts[split] += 1
    return counts


def generate_realistic_receipt(seed_idx: int) -> np.ndarray:
    """Thermal POS receipt with distinct narrow layout, monospace columns, dashed rules, and barcode."""
    w = random.randint(250, 340)
    h = random.randint(460, 620)
    tone = random.randint(232, 248)
    paper = Image.new("RGB", (w, h), (tone, tone - random.randint(0, 4), tone - random.randint(2, 8)))
    draw = ImageDraw.Draw(paper)
    try:
        font_hdr = ImageFont.truetype("C:/Windows/Fonts/consolab.ttf", random.randint(15, 19))
        font_txt = ImageFont.truetype("C:/Windows/Fonts/consola.ttf", random.randint(12, 15))
    except Exception:
        font_hdr = ImageFont.load_default()
        font_txt = ImageFont.load_default()

    stores = ["CAMPUS MART LTD", "LAGOS FRESH POS", "BOOKSHOP EXPRESS", "METRO PHARMACY", "CHICKEN REPUBLIC", "SPAR MARKET"]
    items = [
        ("Notebook A4", 1200),
        ("Ballpoint Pen x2", 400),
        ("Bottled Water", 350),
        ("USB-C Cable", 2500),
        ("Coffee Latte", 1800),
        ("Printing 12pp", 600),
        ("Scientific Calc", 8500),
        ("Bread Loaf", 1250),
        ("Milk 1L", 1450),
        ("Snack Pack", 750),
    ]
    ink = (random.randint(18, 42), random.randint(18, 42), random.randint(20, 46))
    y = 20
    hdr = random.choice(stores)
    draw.text((max(18, (w - len(hdr) * 9) // 2), y), hdr, fill=ink, font=font_hdr)
    y += 26
    draw.text((18, y), f"TEL: 080-{random.randint(1000,9999)}-{random.randint(1000,9999)}", fill=ink, font=font_txt)
    y += 18
    draw.text((18, y), f"DATE: 2026-12-{random.randint(1,28):02d}  TXN #{1000+seed_idx}", fill=ink, font=font_txt)
    y += 20
    dash = "-" * max(20, (w - 36) // 8)
    draw.text((18, y), dash, fill=ink, font=font_txt)
    y += 18

    total = 0
    for name, price in random.sample(items, k=random.randint(4, 7)):
        total += price
        draw.text((18, y), f"{name:<17} N{price:>6.2f}", fill=ink, font=font_txt)
        y += 22

    draw.text((18, y), dash, fill=ink, font=font_txt)
    y += 18
    vat = round(total * 0.075, 2)
    draw.text((18, y), f"SUBTOTAL          N{total:>6.2f}", fill=ink, font=font_txt)
    y += 20
    draw.text((18, y), f"VAT (7.5%)        N{vat:>6.2f}", fill=ink, font=font_txt)
    y += 22
    draw.text((18, y), f"TOTAL PAID        N{total+vat:>6.2f}", fill=ink, font=font_hdr)
    y += 30
    draw.text((18, y), dash, fill=ink, font=font_txt)
    y += 20

    # Authentic receipt barcode strip at bottom
    bx = 28
    while bx < w - 28 and y + 36 < h:
        bw = random.choice([1, 2, 3])
        if random.random() < 0.6:
            draw.rectangle([bx, y, bx + bw, y + 34], fill=ink)
        bx += bw + random.choice([1, 2])
    return cv2.cvtColor(np.array(paper), cv2.COLOR_RGB2BGR)


def add_receipts():
    counts = {"train": 0, "val": 0}
    for idx in range(75):
        split = "train" if idx < 60 else "val"
        rcpt = generate_realistic_receipt(idx)
        # Include BOTH full-frame and desk-composited receipts!
        ff, fboxes = fullframe_document(rcpt, cls_id=2)
        write_sample(split, f"rcpt_ff_{idx:03d}", ff, fboxes)
        counts[split] += 1

        comp, cboxes = composite_document(rcpt, cls_id=2)
        write_sample(split, f"rcpt_desk_{idx:03d}", comp, cboxes)
        counts[split] += 1
    return counts


def render_formula_card(formula_lines: list[str]) -> np.ndarray:
    """Clean high-contrast math formula strip (NO ruled notebook lines to avoid hw confusion)."""
    w = random.randint(360, 520)
    h = random.randint(140, 230)
    bg_tone = random.randint(234, 250)
    img = Image.new("RGB", (w, h), (bg_tone, bg_tone - random.randint(0, 4), bg_tone - random.randint(0, 8)))
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("C:/Windows/Fonts/cambria.ttc", random.randint(24, 34))
    except Exception:
        font = ImageFont.load_default()
    ink = (random.randint(15, 35), random.randint(18, 38), random.randint(24, 48))
    y = random.randint(26, 44)
    for line in formula_lines:
        draw.text((random.randint(22, 42), y), line, fill=ink, font=font)
        y += random.randint(44, 58)
    return cv2.cvtColor(np.array(img), cv2.COLOR_RGB2BGR)


def add_formulas():
    train_pool = [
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
    ]
    val_pool = [
        ["det(A) = a*d - b*c", "A^-1 = adj(A) / det(A)"],
        ["PV = n * R * T", "W = P * Delta V"],
        ["KE = 1/2 * m * v^2", "PE = m * g * h"],
        ["d/dx (e^x) = e^x", "int (1/x) dx = ln|x| + C"],
    ]
    counts = {"train": 0, "val": 0}
    for idx in range(70):
        split = "train" if idx < 56 else "val"
        lines = random.choice(train_pool if split == "train" else val_pool)
        card = render_formula_card(lines)
        # Both full-frame AND desk-composited formulas!
        ff, fboxes = fullframe_document(card, cls_id=3)
        write_sample(split, f"form_ff_{idx:03d}", ff, fboxes)
        counts[split] += 1

        comp, cboxes = composite_document(card, cls_id=3)
        write_sample(split, f"form_desk_{idx:03d}", comp, cboxes)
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
    print("v2 Dataset prepared at:", ypath)
    print("  0 handwritten_note:", c0)
    print("  1 printed_page:    ", c1)
    print("  2 receipt:         ", c2)
    print("  3 formula:         ", c3)
