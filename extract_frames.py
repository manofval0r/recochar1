"""Extract sharp, evenly spaced frames from all videos in ./videos/."""
import os
import cv2

BASE = os.path.dirname(os.path.abspath(__file__))
VIDEOS_DIR = os.path.join(BASE, "videos")
OUT_DIR = os.path.join(BASE, "images")
VIDEO_EXTS = (".mp4", ".mov", ".avi", ".mkv")

INTERVAL_SEC = 1.5  # Save ~1 frame every 1.5s (gives ~2 frames per 4s page hold)
MIN_SHARPNESS = 150.0  # Tuned from 360x640@60fps video analysis (p25=196..455)

os.makedirs(VIDEOS_DIR, exist_ok=True)
os.makedirs(OUT_DIR, exist_ok=True)

videos = sorted(f for f in os.listdir(VIDEOS_DIR) if f.lower().endswith(VIDEO_EXTS))
if not videos:
    print(f"No videos found in {VIDEOS_DIR}")
    raise SystemExit(0)

for filename in videos:
    tag = os.path.splitext(filename)[0].replace(" ", "_")
    cap = cv2.VideoCapture(os.path.join(VIDEOS_DIR, filename))
    if not cap.isOpened():
        print(f"Could not open {filename}")
        continue

    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    stride = max(1, int(round(fps * INTERVAL_SEC)))
    idx = saved = skipped_blur = 0

    while True:
        ok, frame = cap.read()
        if not ok:
            break
        if idx % stride == 0:
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            sharpness = cv2.Laplacian(gray, cv2.CV_64F).var()
            if sharpness >= MIN_SHARPNESS:
                out_path = os.path.join(OUT_DIR, f"{tag}_{idx:06d}.jpg")
                cv2.imwrite(out_path, frame)
                saved += 1
            else:
                skipped_blur += 1
        idx += 1

    cap.release()
    print(f"{filename} ({fps:.1f} fps, stride={stride}): read {idx}, saved {saved}, skipped_blur {skipped_blur}")
