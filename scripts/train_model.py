"""Train YOLO11n on DocLens 4-class dataset and export weights, ONNX, and metrics."""
import csv
import json
import os
import shutil
import torch
from ultralytics import YOLO

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_YAML = os.path.join(BASE, "dataset", "data.yaml")
MODELS_DIR = os.path.join(BASE, "backend", "models")
WEB_METRICS_DIR = os.path.join(BASE, "web", "public", "metrics")

os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(WEB_METRICS_DIR, exist_ok=True)

device = 0 if torch.cuda.is_available() else "cpu"
print(f"Training device: {device} (CUDA available: {torch.cuda.is_available()})")

model = YOLO("yolo11n.pt")
epochs = 25 if device != "cpu" else 12
batch = 8 if device != "cpu" else 8

results = model.train(
    data=DATA_YAML,
    epochs=epochs,
    imgsz=416,
    batch=batch,
    device=device,
    pretrained=True,
    mosaic=0.8,
    close_mosaic=4,
    degrees=10.0,
    hsv_s=0.5,
    hsv_v=0.35,
    patience=10,
    workers=0,
    project=os.path.join(BASE, "runs"),
    name="doclens_v1",
    exist_ok=True,
)

run_dir = os.path.join(BASE, "runs", "doclens_v1")
best_pt = os.path.join(run_dir, "weights", "best.pt")
dst_pt = os.path.join(MODELS_DIR, "best.pt")
shutil.copy2(best_pt, dst_pt)

# Validate best weights to extract clean per-class AP and overall metrics
best_model = YOLO(dst_pt)
val_res = best_model.val(data=DATA_YAML, imgsz=416, device=device, workers=0)

# Export ONNX for portable inference
onnx_path = best_model.export(format="onnx", imgsz=416, dynamic=False)
dst_onnx = os.path.join(MODELS_DIR, "best.onnx")
if onnx_path and os.path.isfile(str(onnx_path)) and os.path.abspath(str(onnx_path)) != os.path.abspath(dst_onnx):
    shutil.copy2(str(onnx_path), dst_onnx)

# Copy evaluation plots for frontend & lecturer report
for plot_name in ("results.png", "confusion_matrix_normalized.png", "confusion_matrix.png", "PR_curve.png"):
    src = os.path.join(run_dir, plot_name)
    if os.path.isfile(src):
        shutil.copy2(src, os.path.join(WEB_METRICS_DIR, plot_name))

# Parse per-epoch history from results.csv
epoch_history = []
csv_path = os.path.join(run_dir, "results.csv")
if os.path.isfile(csv_path):
    with open(csv_path, "r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            clean = {k.strip(): v.strip() for k, v in row.items()}
            epoch_history.append({
                "epoch": int(float(clean.get("epoch", 0))),
                "mAP50": round(float(clean.get("metrics/mAP50(B)", 0.0)), 4),
                "mAP50_95": round(float(clean.get("metrics/mAP50-95(B)", 0.0)), 4),
                "precision": round(float(clean.get("metrics/precision(B)", 0.0)), 4),
                "recall": round(float(clean.get("metrics/recall(B)", 0.0)), 4),
            })

names = best_model.names
per_class = []
ap50_arr = getattr(val_res.box, "ap50", [])
for idx, cls_name in names.items():
    ap50 = float(ap50_arr[idx]) if idx < len(ap50_arr) else 0.0
    per_class.append({"id": int(idx), "name": cls_name, "mAP50": round(ap50, 4)})

metrics_payload = {
    "model": "YOLO11n (custom fine-tuned)",
    "device": str(device),
    "epochs": epochs,
    "imgsz": 416,
    "overall": {
        "mAP50": round(float(val_res.box.map50), 4),
        "mAP50_95": round(float(val_res.box.map), 4),
        "precision": round(float(val_res.box.mp), 4),
        "recall": round(float(val_res.box.mr), 4),
    },
    "per_class": per_class,
    "history": epoch_history,
}

with open(os.path.join(MODELS_DIR, "metrics.json"), "w", encoding="utf-8") as f:
    json.dump(metrics_payload, f, indent=2)

print("Saved metrics:", json.dumps(metrics_payload["overall"], indent=2))
