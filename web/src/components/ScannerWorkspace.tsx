"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import {
  Camera,
  Upload,
  RefreshCw,
  Copy,
  Check,
  Download,
  Flashlight,
  ScanLine,
  Sparkles,
  ExternalLink,
  SlidersHorizontal,
  Crop,
  Contrast,
  RotateCw,
  KeyRound,
  ChevronDown,
  ChevronUp,
  LineChart,
} from "lucide-react";
import FormulaGraphCard, { matchGraphableFormula } from "@/components/FormulaGraphCard";

interface Detection {
  class_id: number;
  class_name: string;
  confidence: number;
  bbox: [number, number, number, number];
}

interface QrResult {
  data: string;
  is_url: boolean;
  bbox: [number, number, number, number] | null;
}

interface OcrLine {
  text: string;
  confidence: number;
  bbox?: [number, number, number, number];
}

interface ScanHistoryItem {
  id: string;
  previewUrl: string;
  result: AnalysisResult;
}

interface AnalysisResult {
  primary_class: string;
  detections: Detection[];
  qr_codes: QrResult[];
  plain_text: string;
  markdown: string;
  formulas: string[];
  ocr_lines?: OcrLine[];
  avg_ocr_confidence?: number;
  has_table: boolean;
  has_diagram: boolean;
  sharpness: number;
  cropped_preview?: string | null;
  ai_enhanced: boolean;
  latency_ms: number;
  image_size: { width: number; height: number };
}

type InputMode = "upload" | "camera";
type OutputTab = "rendered" | "markdown" | "plain" | "json";

const SAMPLES = [
  { label: "Physics Notes", src: "/samples/physics_note.jpg" },
  { label: "Lecture Notes", src: "/samples/lecture_note.jpg" },
  { label: "Spiral Notes", src: "/samples/spiral_note.jpg" },
];

export default function ScannerWorkspace() {
  const [mode, setMode] = useState<InputMode>("upload");
  const [tab, setTab] = useState<OutputTab>("rendered");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [lastBlob, setLastBlob] = useState<Blob | null>(null);
  const [conf, setConf] = useState<number>(0.25);
  const [autoCrop, setAutoCrop] = useState<boolean>(true);
  const [enhanceInk, setEnhanceInk] = useState<boolean>(false);
  const [showCropped, setShowCropped] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [copiedFormulaIdx, setCopiedFormulaIdx] = useState<number | null>(null);
  const [openGraphIdx, setOpenGraphIdx] = useState<number | null>(null);
  const [showConfidence, setShowConfidence] = useState<boolean>(true);
  const [showKeyDrawer, setShowKeyDrawer] = useState<boolean>(false);
  const [showOcrBoxes, setShowOcrBoxes] = useState<boolean>(true);
  const [hoveredLineIdx, setHoveredLineIdx] = useState<number | null>(null);
  const [history, setHistory] = useState<ScanHistoryItem[]>([]);
  const [activeScanId, setActiveScanId] = useState<string | null>(null);
  const [geminiKey, setGeminiKey] = useState<string>("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("recochar_gemini_key");
      if (saved) setGeminiKey(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  // Camera state & cues
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [autoCapture, setAutoCapture] = useState<boolean>(false);
  const [liveSharpness, setLiveSharpness] = useState<number>(0);
  const [lightCue, setLightCue] = useState<"ok" | "dark" | "glare">("ok");
  const [steadyTicks, setSteadyTicks] = useState<number>(0);
  const [frozen, setFrozen] = useState<boolean>(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const analyzeBlob = useCallback(
    async (
      blob: Blob,
      threshold = conf,
      cropFlag = autoCrop,
      inkFlag = enhanceInk,
      previewOverride?: string
    ) => {
      setLoading(true);
      setError(null);
      setHoveredLineIdx(null);
      try {
        const fd = new FormData();
        fd.append("file", blob, "capture.jpg");
        fd.append("conf", String(threshold));
        fd.append("auto_crop", String(cropFlag));
        fd.append("enhance_ink", String(inkFlag));
        const headers: Record<string, string> = {};
        if (geminiKey.trim()) headers["x-gemini-key"] = geminiKey.trim();
        const res = await fetch("/api/analyze", { method: "POST", body: fd, headers });
        if (!res.ok) {
          const msg = await res.text();
          throw new Error(msg || `Server returned ${res.status}`);
        }
        const data: AnalysisResult = await res.json();
        setResult(data);
        if (!data.cropped_preview) setShowCropped(false);
        const thumbUrl = previewOverride || previewUrl;
        if (thumbUrl) {
          const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          setActiveScanId(id);
          setHistory((prev) => [{ id, previewUrl: thumbUrl, result: data }, ...prev].slice(0, 6));
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not reach inference backend.");
      } finally {
        setLoading(false);
      }
    },
    [conf, autoCrop, enhanceInk, geminiKey, previewUrl]
  );

  const startCamera = useCallback(
    async (facing: "environment" | "user" = facingMode) => {
      stopCamera();
      setError(null);
      setFrozen(false);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const track = stream.getVideoTracks()[0];
        const caps = track.getCapabilities ? (track.getCapabilities() as Record<string, unknown>) : {};
        setTorchSupported(Boolean(caps && "torch" in caps));
        setCameraActive(true);
      } catch {
        setError("Camera access was blocked or no webcam was found. Use Upload or a Sample preset instead.");
      }
    },
    [facingMode, stopCamera]
  );

  useEffect(() => {
    if (mode === "camera") {
      startCamera(facingMode);
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [mode, facingMode, startCamera, stopCamera]);

  const captureFromCamera = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        setPreviewUrl(url);
        setLastBlob(blob);
        setFrozen(true);
        analyzeBlob(blob);
      },
      "image/jpeg",
      0.92
    );
  }, [analyzeBlob]);

  // Live focus/sharpness cue + optional auto-capture when frame stays sharp
  useEffect(() => {
    if (mode !== "camera" || !cameraActive || frozen) return;
    const probe = document.createElement("canvas");
    probe.width = 160;
    probe.height = 120;
    const ctx = probe.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;
      ctx.drawImage(video, 0, 0, 160, 120);
      const { data } = ctx.getImageData(0, 0, 160, 120);
      let edgeSum = 0;
      let lumaSum = 0;
      let brightPixels = 0;
      let count = 0;
      for (let y = 1; y < 119; y += 2) {
        for (let x = 1; x < 159; x += 2) {
          const i = (y * 160 + x) * 4;
          const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
          const lumR = data[i + 4] * 0.299 + data[i + 5] * 0.587 + data[i + 6] * 0.114;
          const lumD = data[i + 640] * 0.299 + data[i + 641] * 0.587 + data[i + 642] * 0.114;
          edgeSum += Math.abs(lum - lumR) + Math.abs(lum - lumD);
          lumaSum += lum;
          if (lum > 245) brightPixels++;
          count++;
        }
      }
      const score = Math.round((edgeSum / Math.max(1, count)) * 10);
      const meanLuma = lumaSum / Math.max(1, count);
      const brightPct = (brightPixels / Math.max(1, count)) * 100;
      setLiveSharpness(score);
      setLightCue(meanLuma < 52 ? "dark" : brightPct > 14 ? "glare" : "ok");
      if (autoCapture && !loading && score >= 85 && meanLuma >= 52) {
        setSteadyTicks((prev) => {
          if (prev + 1 >= 4) {
            if (typeof navigator !== "undefined" && "vibrate" in navigator) {
              navigator.vibrate(20);
            }
            captureFromCamera();
            return 0;
          }
          return prev + 1;
        });
      } else {
        setSteadyTicks(0);
      }
    }, 300);

    return () => window.clearInterval(timer);
  }, [mode, cameraActive, frozen, autoCapture, loading, captureFromCamera]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      // Ignore if device refuses torch constraint
    }
  };

  const handleFile = (file: File) => {
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setLastBlob(file);
    analyzeBlob(file, conf, autoCrop, enhanceInk, url);
  };

  const loadSample = async (src: string) => {
    setMode("upload");
    setFrozen(false);
    setPreviewUrl(src);
    const res = await fetch(src);
    const blob = await res.blob();
    setLastBlob(blob);
    analyzeBlob(blob, conf, autoCrop, enhanceInk, src);
  };

  const copyOutput = async () => {
    if (!result) return;
    const text =
      tab === "plain"
        ? result.plain_text
        : tab === "json"
          ? JSON.stringify(result, null, 2)
          : result.markdown;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const downloadMarkdown = () => {
    if (!result) return;
    const blob = new Blob([result.markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `recochar-${result.primary_class}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const rotateCurrentImage = async () => {
    if (!previewUrl) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = previewUrl;
    await new Promise((resolve) => {
      img.onload = resolve;
    });
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalHeight;
    canvas.height = img.naturalWidth;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        setPreviewUrl(url);
        setLastBlob(blob);
        setShowCropped(false);
        analyzeBlob(blob);
      },
      "image/jpeg",
      0.92
    );
  };

  const isSharp = liveSharpness >= 85 && lightCue === "ok";
  const hudStatus =
    lightCue === "dark"
      ? "Low light · try Torch"
      : lightCue === "glare"
        ? "Glare · tilt slightly"
        : liveSharpness >= 85
          ? "Sharp · Ready"
          : "Hold steady";

  return (
    <div id="scanner" className="scanner-shell" data-ui="true">
      {/* Left: Optical Capture & Bounding-Box Stage */}
      <div className="scanner-pane">
        <div className="toolbar">
          <div className="seg-group" role="tablist" aria-label="Input source">
            <button
              type="button"
              className="seg-btn"
              data-active={mode === "upload"}
              onClick={() => setMode("upload")}
            >
              <Upload size={15} />
              Upload
            </button>
            <button
              type="button"
              className="seg-btn"
              data-active={mode === "camera"}
              onClick={() => setMode("camera")}
            >
              <Camera size={15} />
              Live Camera
            </button>
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {mode === "camera" && (
              <>
                <button
                  type="button"
                  className="btn-ghost"
                  data-active={autoCapture}
                  onClick={() => setAutoCapture((v) => !v)}
                  title="Automatically capture when image is steady and sharp"
                >
                  <Sparkles size={14} />
                  Auto {autoCapture ? "On" : "Off"}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setFacingMode((f) => (f === "environment" ? "user" : "environment"))}
                  title="Switch front or rear camera"
                >
                  <RefreshCw size={14} />
                  Flip
                </button>
                {torchSupported && (
                  <button
                    type="button"
                    className="btn-ghost"
                    data-active={torchOn}
                    onClick={toggleTorch}
                    title="Toggle camera flash"
                  >
                    <Flashlight size={14} />
                    Torch
                  </button>
                )}
              </>
            )}
            {mode === "upload" && (
              <>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={14} />
                  Choose Image
                </button>
                {previewUrl && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={rotateCurrentImage}
                    disabled={loading}
                    title="Rotate image 90 degrees clockwise"
                  >
                    <RotateCw size={14} />
                    Rotate
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              className="btn-ghost"
              data-active={autoCrop}
              onClick={() => {
                const next = !autoCrop;
                setAutoCrop(next);
                if (lastBlob) analyzeBlob(lastBlob, conf, next, enhanceInk);
              }}
              title="Auto-crop detected YOLO region before OCR"
            >
              <Crop size={14} />
              Auto-Crop
            </button>
            <button
              type="button"
              className="btn-ghost"
              data-active={enhanceInk}
              onClick={() => {
                const next = !enhanceInk;
                setEnhanceInk(next);
                if (lastBlob) analyzeBlob(lastBlob, conf, autoCrop, next);
              }}
              title="Boost handwriting and ink contrast before OCR"
            >
              <Contrast size={14} />
              Ink Boost
            </button>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
        />

        {/* Optical Stage */}
        <div
          className="stage-frame"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) {
              setMode("upload");
              handleFile(f);
            }
          }}
        >
          {mode === "camera" && !frozen ? (
            <>
              <video ref={videoRef} className="stage-media" playsInline muted />
              {/* Optical Framing Reticle */}
              <div className="stage-overlay" aria-hidden="true">
                <span className="reticle-corner reticle-tl" data-ready={isSharp} />
                <span className="reticle-corner reticle-tr" data-ready={isSharp} />
                <span className="reticle-corner reticle-bl" data-ready={isSharp} />
                <span className="reticle-corner reticle-br" data-ready={isSharp} />
              </div>
              <div className="camera-hud-top">
                <span className="hud-chip">
                  <span className="hud-dot" data-state={isSharp ? "ready" : "idle"} />
                  {hudStatus}
                </span>
                <span className="hud-chip">
                  Focus {liveSharpness}
                  {autoCapture && steadyTicks > 0 ? ` · ${steadyTicks}/4` : ""}
                </span>
              </div>
            </>
          ) : previewUrl ? (
            <>
              <img
                src={showCropped && result?.cropped_preview ? result.cropped_preview : previewUrl}
                alt="Captured document preview"
                className="stage-media"
              />
              {loading && (
                <div className="stage-overlay" aria-hidden="true">
                  <div className="scan-beam" />
                </div>
              )}
              {!showCropped && result && (
                <div className="stage-overlay" aria-label="Model bounding boxes and text regions">
                  {result.detections.map((det, idx) => {
                    const [x1, y1, x2, y2] = det.bbox;
                    const isPrimary = idx === 0;
                    return (
                      <div
                        key={`${det.class_name}-${idx}`}
                        className="yolo-box"
                        data-primary={isPrimary}
                        style={{
                          left: `${x1 * 100}%`,
                          top: `${y1 * 100}%`,
                          width: `${(x2 - x1) * 100}%`,
                          height: `${(y2 - y1) * 100}%`,
                        }}
                      >
                        <span className="yolo-corner yc-tl" />
                        <span className="yolo-corner yc-tr" />
                        <span className="yolo-corner yc-bl" />
                        <span className="yolo-corner yc-br" />
                        <span
                          style={{
                            position: "absolute",
                            top: "-22px",
                            left: "-2px",
                            background: isPrimary ? "#d8dec9" : "#121918",
                            color: isPrimary ? "#121918" : "#eef0ec",
                            fontSize: "12px",
                            fontWeight: 500,
                            padding: "2px 7px",
                            borderRadius: "2px",
                            whiteSpace: "nowrap",
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {det.class_name} {(det.confidence * 100).toFixed(0)}%
                        </span>
                      </div>
                    );
                  })}

                  {showOcrBoxes &&
                    result.ocr_lines?.map((line, i) => {
                      if (!line.bbox) return null;
                      const [x1, y1, x2, y2] = line.bbox;
                      return (
                        <div
                          key={`ocr-${i}`}
                          className="ocr-box"
                          data-highlighted={hoveredLineIdx === i}
                          title={`${line.text} (${Math.round(line.confidence * 100)}%)`}
                          onMouseEnter={() => setHoveredLineIdx(i)}
                          onMouseLeave={() => setHoveredLineIdx(null)}
                          style={{
                            left: `${x1 * 100}%`,
                            top: `${y1 * 100}%`,
                            width: `${Math.max(1, (x2 - x1) * 100)}%`,
                            height: `${Math.max(1.5, (y2 - y1) * 100)}%`,
                          }}
                        />
                      );
                    })}
                </div>
              )}

              {result && (
                <div className="canvas-dock">
                  <div className="seg-group" style={{ background: "rgba(18, 25, 24, 0.9)" }}>
                    <button
                      type="button"
                      className="seg-btn"
                      data-active={!showCropped}
                      onClick={() => setShowCropped(false)}
                      style={{ padding: "5px 10px", fontSize: "0.75rem" }}
                    >
                      YOLO Boxes
                    </button>
                    {result.ocr_lines && result.ocr_lines.length > 0 && !showCropped && (
                      <button
                        type="button"
                        className="seg-btn"
                        data-active={showOcrBoxes}
                        onClick={() => setShowOcrBoxes((v) => !v)}
                        style={{ padding: "5px 10px", fontSize: "0.75rem" }}
                      >
                        Text Regions
                      </button>
                    )}
                    {result.cropped_preview && (
                      <button
                        type="button"
                        className="seg-btn"
                        data-active={showCropped}
                        onClick={() => setShowCropped(true)}
                        style={{ padding: "5px 10px", fontSize: "0.75rem" }}
                      >
                        Auto-Crop
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <button
              type="button"
              className="dropzone-empty"
              onClick={() => fileInputRef.current?.click()}
            >
              <ScanLine size={28} strokeWidth={1.5} />
              <span style={{ color: "var(--ink)", fontWeight: 500 }}>
                Drop a note, textbook page, receipt, formula, or QR code
              </span>
              <span style={{ fontSize: "0.875rem" }}>
                Or switch to Live Camera, or test one of the real sample frames below
              </span>
            </button>
          )}
        </div>

        {/* Bottom Controls: Shutter / Retake + Confidence */}
        <div className="toolbar">
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
            {mode === "camera" && !frozen && (
              <button
                type="button"
                className="btn-primary"
                onClick={captureFromCamera}
                disabled={!cameraActive || loading}
              >
                <Camera size={16} />
                Capture &amp; Scan
              </button>
            )}
            {mode === "camera" && frozen && (
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setFrozen(false);
                  setPreviewUrl(null);
                }}
              >
                <RefreshCw size={15} />
                Resume Live Feed
              </button>
            )}
          </div>

          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "0.8125rem",
              color: "#c6c6c6",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            <SlidersHorizontal size={14} />
            Conf {conf.toFixed(2)}
            <input
              type="range"
              min="0.15"
              max="0.85"
              step="0.05"
              value={conf}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setConf(v);
                if (lastBlob) analyzeBlob(lastBlob, v);
              }}
              style={{ width: "76px", accentColor: "var(--accent)" }}
            />
          </label>
        </div>

        {/* Session Scan History Filmstrip */}
        {history.length > 0 && (
          <div className="history-strip" aria-label="Recent scans">
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                className="history-chip"
                data-active={item.id === activeScanId}
                onClick={() => {
                  setActiveScanId(item.id);
                  setPreviewUrl(item.previewUrl);
                  setResult(item.result);
                  setShowCropped(false);
                }}
              >
                <img
                  src={item.previewUrl}
                  alt={item.result.primary_class}
                  width={26}
                  height={32}
                  style={{ width: "26px", height: "32px", objectFit: "cover", borderRadius: "2px" }}
                />
                <span style={{ fontSize: "0.75rem", fontWeight: 500 }}>{item.result.primary_class}</span>
              </button>
            ))}
          </div>
        )}

        {/* Real Project Specimen Thumbnails */}
        <div className="sample-strip" aria-label="Sample dataset frames">
          {SAMPLES.map((s) => (
            <button
              key={s.src}
              type="button"
              className="sample-thumb-btn"
              onClick={() => loadSample(s.src)}
              disabled={loading}
            >
              <img src={s.src} alt={`${s.label} dataset frame`} width={36} height={48} className="sample-thumb-img" />
              <span style={{ fontSize: "0.8125rem", fontWeight: 500, color: "var(--ink)" }}>{s.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Right: Structured Output Sheet */}
      <div className="output-pane">
        <div className="toolbar">
          <div className="seg-group" role="tablist" aria-label="Output format">
            {(["rendered", "markdown", "plain", "json"] as OutputTab[]).map((t) => (
              <button
                key={t}
                type="button"
                className="seg-btn"
                data-active={tab === t}
                onClick={() => setTab(t)}
              >
                {t === "rendered" ? "Rendered" : t === "markdown" ? "Markdown" : t === "plain" ? "Text" : "JSON"}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn-ghost"
              data-active={Boolean(geminiKey.trim())}
              onClick={() => setShowKeyDrawer((v) => !v)}
              title="Optional Gemini Vision API key for cursive handwriting & complex math"
            >
              <KeyRound size={14} />
              {geminiKey.trim() ? "AI Vision On" : "AI Boost"}
            </button>
            <button type="button" className="btn-ghost" onClick={copyOutput} disabled={!result}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? "Copied" : "Copy"}
            </button>
            <button type="button" className="btn-ghost" onClick={downloadMarkdown} disabled={!result}>
              <Download size={14} />
              .md
            </button>
          </div>
        </div>

        {showKeyDrawer && (
          <div className="ai-key-drawer">
            <input
              type="password"
              className="ai-key-input"
              placeholder="Paste free Gemini API key (saved locally in browser only)"
              value={geminiKey}
              onChange={(e) => {
                const v = e.target.value;
                setGeminiKey(v);
                try {
                  if (v.trim()) window.localStorage.setItem("recochar_gemini_key", v.trim());
                  else window.localStorage.removeItem("recochar_gemini_key");
                } catch {
                  // ignore
                }
              }}
            />
            <button
              type="button"
              className="btn-primary"
              style={{ minHeight: "34px", padding: "6px 12px" }}
              onClick={() => {
                setShowKeyDrawer(false);
                if (lastBlob) analyzeBlob(lastBlob);
              }}
            >
              Apply &amp; Re-scan
            </button>
          </div>
        )}

        {error && (
          <div
            style={{
              background: "rgba(196, 116, 110, 0.14)",
              color: "#f2c6c3",
              padding: "12px 14px",
              borderRadius: "var(--r-sm)",
              fontSize: "0.875rem",
            }}
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="skeleton-stack" aria-busy="true" aria-label="Analyzing document">
            <div style={{ display: "flex", gap: "8px" }}>
              <div className="skel-line" style={{ width: "120px", height: "24px" }} />
              <div className="skel-line" style={{ width: "86px", height: "24px" }} />
            </div>
            <div className="skel-line" style={{ width: "72%" }} />
            <div className="skel-line" style={{ width: "94%" }} />
            <div className="skel-block" />
            <div className="skel-line" style={{ width: "60%" }} />
            <div className="skel-line" style={{ width: "84%" }} />
          </div>
        ) : result ? (
          <>
            <div className="output-meta-row">
              <span className="det-tag det-tag-primary">{result.primary_class}</span>
              <span className="det-tag">{result.ai_enhanced ? "Gemini Vision" : "Local RapidOCR"}</span>
              <span className="det-tag">{result.detections.length} box{result.detections.length === 1 ? "" : "es"}</span>
              <span className="det-tag">{result.latency_ms} ms</span>
              {typeof result.avg_ocr_confidence === "number" && result.avg_ocr_confidence > 0 && (
                <span className="det-tag">OCR {Math.round(result.avg_ocr_confidence * 100)}%</span>
              )}
              {result.formulas.length > 0 && <span className="det-tag">{result.formulas.length} formula</span>}
              {result.has_table && <span className="det-tag">Table</span>}
              {result.has_diagram && <span className="det-tag">Diagram</span>}
            </div>

            {!result.ai_enhanced &&
              result.primary_class === "handwritten_note" &&
              (result.avg_ocr_confidence ?? 1) < 0.85 && (
                <div
                  style={{
                    background: "var(--surface)",
                    padding: "10px 12px",
                    borderRadius: "var(--r-sm)",
                    fontSize: "0.8125rem",
                    color: "#c8d2ce",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "10px",
                    flexWrap: "wrap",
                  }}
                >
                  <span>
                    Offline OCR struggles on cursive math. Toggle Ink Boost or add a free Gemini Vision key for near-perfect LaTeX.
                  </span>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ minHeight: "30px", padding: "4px 10px" }}
                    onClick={() => setShowKeyDrawer(true)}
                  >
                    <KeyRound size={13} />
                    Enable AI Boost
                  </button>
                </div>
              )}

            {result.qr_codes.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                {result.qr_codes.map((qr, i) => (
                  <div
                    key={i}
                    style={{
                      background: "var(--surface)",
                      padding: "10px 12px",
                      borderRadius: "var(--r-sm)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "12px",
                      fontSize: "0.875rem",
                    }}
                  >
                    <code style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{qr.data}</code>
                    {qr.is_url && (
                      <a
                        href={qr.data}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-ghost"
                        style={{ flexShrink: 0 }}
                      >
                        Open <ExternalLink size={13} />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="output-body">
              {tab === "rendered" && (
                <div className="rendered-stack">
                  {!result.ai_enhanced && result.formulas.length > 0 && (
                    <div className="rendered-card">
                      <div className="rendered-card-head">
                        <span>Detected Formulas (LaTeX)</span>
                        <span>{result.formulas.length} expression{result.formulas.length === 1 ? "" : "s"}</span>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                        {result.formulas.map((f, idx) => {
                          const graphSpec = matchGraphableFormula(f);
                          const isGraphOpen = openGraphIdx === idx;
                          return (
                            <div key={idx} style={{ background: "var(--bg)", borderRadius: "var(--r-sm)", padding: "12px 14px" }}>
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
                                <div style={{ overflowX: "auto" }}>
                                  <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                                    {`$$\n${f}\n$$`}
                                  </ReactMarkdown>
                                </div>
                                <div style={{ display: "flex", gap: "6px", flexShrink: 0 }}>
                                  {graphSpec && (
                                    <button
                                      type="button"
                                      className="btn-ghost"
                                      data-active={isGraphOpen}
                                      style={{ minHeight: "30px", padding: "4px 10px" }}
                                      onClick={() => setOpenGraphIdx(isGraphOpen ? null : idx)}
                                    >
                                      <LineChart size={13} />
                                      {isGraphOpen ? "Hide Graph" : "Graph"}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="btn-ghost"
                                    style={{ minHeight: "30px", padding: "4px 10px" }}
                                    onClick={async () => {
                                      await navigator.clipboard.writeText(f);
                                      setCopiedFormulaIdx(idx);
                                      window.setTimeout(() => setCopiedFormulaIdx(null), 1500);
                                    }}
                                  >
                                    {copiedFormulaIdx === idx ? <Check size={13} /> : <Copy size={13} />}
                                    {copiedFormulaIdx === idx ? "Copied" : "LaTeX"}
                                  </button>
                                </div>
                              </div>
                              {graphSpec && isGraphOpen && <FormulaGraphCard spec={graphSpec} />}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="rendered-card">
                    <div className="rendered-card-head">
                      <span>{result.ai_enhanced ? "AI-Enhanced Transcription" : "Structured Document"}</span>
                      <span>{result.primary_class}</span>
                    </div>
                    <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                      {result.markdown}
                    </ReactMarkdown>
                  </div>

                  {result.ocr_lines && result.ocr_lines.length > 0 && (
                    <div className="rendered-card">
                      <button
                        type="button"
                        onClick={() => setShowConfidence((v) => !v)}
                        style={{
                          width: "100%",
                          border: 0,
                          background: "transparent",
                          padding: 0,
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          cursor: "pointer",
                          fontSize: "0.8125rem",
                          color: "var(--muted)",
                          fontWeight: 500,
                        }}
                      >
                        <span>Line-by-Line OCR Confidence ({result.ocr_lines.length} rows)</span>
                        {showConfidence ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                      </button>
                      {showConfidence && (
                        <div style={{ marginTop: "10px" }}>
                          {result.ocr_lines.map((line, i) => {
                            const pct = Math.round(line.confidence * 100);
                            return (
                              <div
                                key={i}
                                className="conf-row"
                                data-highlighted={hoveredLineIdx === i}
                                onMouseEnter={() => setHoveredLineIdx(i)}
                                onMouseLeave={() => setHoveredLineIdx(null)}
                              >
                                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                  {line.text}
                                </span>
                                <div className="conf-bar-track">
                                  <div className="conf-bar-fill" style={{ width: `${pct}%` }} />
                                </div>
                                <span style={{ textAlign: "right", color: "var(--muted)" }}>{pct}%</span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              {tab === "markdown" && <pre>{result.markdown}</pre>}
              {tab === "plain" && <pre>{result.plain_text || "No plain text extracted."}</pre>}
              {tab === "json" && <pre>{JSON.stringify(result, null, 2)}</pre>}
            </div>
          </>
        ) : (
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              gap: "10px",
              color: "var(--muted)",
              fontSize: "0.9375rem",
            }}
          >
            <p style={{ margin: 0, color: "var(--ink)", fontWeight: 500 }}>
              Ready for optical recognition
            </p>
            <p style={{ margin: 0, maxWidth: "40ch" }}>
              Select a sample frame, drop a photo, or open the live camera. Stage 1 classifies regions with custom YOLO11n; Stage 2 extracts LaTeX formulas, Markdown tables, receipts, and QR payloads.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
