"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ExternalLink, Maximize2 } from "lucide-react";

const REPO_URL = "https://github.com/manofval0r/recochar1";

interface SlideItem {
  id: string;
  title: string;
  subtitle: string;
  body: React.ReactNode;
}

const SLIDES: SlideItem[] = [
  {
    id: "title",
    title: "RecoChar",
    subtitle: "Custom-trained optical recognition for notes, formulas, printed pages, receipts, and QR codes.",
    body: (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px", marginTop: "32px" }}>
        <div style={{ background: "var(--surface)", padding: "20px", borderRadius: "var(--r-sm)" }}>
          <div style={{ fontSize: "0.8125rem", color: "var(--muted)" }}>Course</div>
          <div style={{ fontSize: "1.125rem", fontWeight: 500, marginTop: "6px" }}>CSC309 · Artificial Intelligence</div>
        </div>
        <div style={{ background: "var(--surface)", padding: "20px", borderRadius: "var(--r-sm)" }}>
          <div style={{ fontSize: "0.8125rem", color: "var(--muted)" }}>Core Model</div>
          <div style={{ fontSize: "1.125rem", fontWeight: 500, marginTop: "6px" }}>Fine-tuned YOLO11n + ONNX</div>
        </div>
        <div style={{ background: "var(--surface)", padding: "20px", borderRadius: "var(--r-sm)" }}>
          <div style={{ fontSize: "0.8125rem", color: "var(--muted)" }}>Author</div>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" style={{ fontSize: "1.125rem", fontWeight: 500, marginTop: "6px", display: "inline-flex", alignItems: "center", gap: "6px", color: "var(--accent)" }}>
            By Valor <ExternalLink size={14} />
          </a>
        </div>
      </div>
    ),
  },
  {
    id: "architecture",
    title: "Two-stage vision pipeline.",
    subtitle: "Stage 1 is our own trained YOLO11 detector; Stage 2 routes each cropped region to deterministic tools and structured formatters.",
    body: (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "12px", marginTop: "28px" }}>
        {[
          { head: "Capture & Cues", text: "Live camera reticle with focus sharpness, glare/low-light alerts, auto-capture, and 90° rotate." },
          { head: "Stage 1: YOLO11n", text: "Detects handwritten_note, printed_page, receipt, and formula; auto-crops out background clutter." },
          { head: "Stage 2: OCR + QR", text: "OpenCV QRCodeDetector decodes QR codes deterministically; RapidOCR + CLAHE Ink Boost reads text offline." },
          { head: "Structured Output", text: "Renders KaTeX LaTeX formulas, GitHub-Flavored Markdown tables, receipt sums, and JSON." },
        ].map((item) => (
          <div key={item.head} style={{ background: "var(--surface)", padding: "20px", borderRadius: "var(--r-sm)" }}>
            <div style={{ fontWeight: 500, fontSize: "1.0625rem", marginBottom: "8px" }}>{item.head}</div>
            <p style={{ margin: 0, fontSize: "0.9375rem", color: "#c6c6c6", lineHeight: 1.5 }}>{item.text}</p>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: "dataset",
    title: "626 domain-hardened images.",
    subtitle: "Both full-frame and desk-composited views with realistic camera shadows and blur, strictly separated by notebook and source.",
    body: (
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 0.9fr)", gap: "20px", marginTop: "24px", alignItems: "start" }}>
        <div style={{ background: "var(--surface)", padding: "20px", borderRadius: "var(--r-sm)" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9375rem", fontVariantNumeric: "tabular-nums" }}>
            <thead>
              <tr style={{ color: "var(--muted)", textAlign: "left" }}>
                <th style={{ padding: "8px 6px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>Class</th>
                <th style={{ padding: "8px 6px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>Train</th>
                <th style={{ padding: "8px 6px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>Val</th>
                <th style={{ padding: "8px 6px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>Source</th>
              </tr>
            </thead>
            <tbody>
              <tr><td style={{ padding: "10px 6px" }}>handwritten_note</td><td>151</td><td>57</td><td style={{ color: "var(--muted)" }}>3 recorded videos</td></tr>
              <tr><td style={{ padding: "10px 6px" }}>printed_page</td><td>102</td><td>26</td><td style={{ color: "var(--muted)" }}>CSC309 course PDFs</td></tr>
              <tr><td style={{ padding: "10px 6px" }}>receipt</td><td>120</td><td>30</td><td style={{ color: "var(--muted)" }}>Full + desk POS strips</td></tr>
              <tr><td style={{ padding: "10px 6px" }}>formula</td><td>112</td><td>28</td><td style={{ color: "var(--muted)" }}>Math &amp; physics sets</td></tr>
            </tbody>
          </table>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px" }}>
          <img src="/samples/physics_note.jpg" alt="Physics notes sample" style={{ width: "100%", aspectRatio: "3/4", objectFit: "cover", borderRadius: "4px" }} />
          <img src="/samples/lecture_note.jpg" alt="Lecture notes sample" style={{ width: "100%", aspectRatio: "3/4", objectFit: "cover", borderRadius: "4px" }} />
          <img src="/samples/spiral_note.jpg" alt="Spiral notebook sample" style={{ width: "100%", aspectRatio: "3/4", objectFit: "cover", borderRadius: "4px" }} />
        </div>
      </div>
    ),
  },
  {
    id: "metrics",
    title: "96.8% precision, 91.4% mAP50-95.",
    subtitle: "93.9% accuracy on hard out-of-distribution borderless test photos (+27.2% over v1 baseline), 40ms CPU inference.",
    body: (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "16px", marginTop: "20px" }}>
        <figure style={{ margin: 0, background: "var(--surface)", padding: "14px", borderRadius: "var(--r-sm)" }}>
          <img src="/metrics/confusion_matrix_normalized.svg" alt="Normalized confusion matrix" style={{ width: "100%", maxHeight: "300px", objectFit: "contain", background: "#f2f2f2", borderRadius: "2px" }} />
          <figcaption style={{ fontSize: "0.8125rem", color: "var(--muted)", marginTop: "8px" }}>Normalized Confusion Matrix</figcaption>
        </figure>
        <figure style={{ margin: 0, background: "var(--surface)", padding: "14px", borderRadius: "var(--r-sm)" }}>
          <img src="/metrics/results.svg" alt="Training curves" style={{ width: "100%", maxHeight: "300px", objectFit: "contain", background: "#f2f2f2", borderRadius: "2px" }} />
          <figcaption style={{ fontSize: "0.8125rem", color: "var(--muted)", marginTop: "8px" }}>12-Epoch Training &amp; Validation Curves</figcaption>
        </figure>
      </div>
    ),
  },
  {
    id: "demo",
    title: "Live demonstration.",
    subtitle: "Everything runs locally offline (FastAPI + YOLO11n + OpenCV + RapidOCR) with optional Gemini Vision enhancement.",
    body: (
      <div style={{ marginTop: "32px", display: "flex", flexWrap: "wrap", gap: "14px", alignItems: "center" }}>
        <Link href="/#scanner" className="btn-primary" style={{ padding: "14px 24px", fontSize: "1rem" }}>
          Launch Live Scanner <ArrowRight size={17} />
        </Link>
        <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="btn-ghost" style={{ padding: "12px 18px", fontSize: "0.9375rem" }}>
          View Source · By Valor <ExternalLink size={15} />
        </a>
      </div>
    ),
  },
];

export default function SlidesPage() {
  const [index, setIndex] = useState(0);

  const prev = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);
  const next = useCallback(() => setIndex((i) => Math.min(SLIDES.length - 1, i + 1)), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  };

  const slide = SLIDES[index];

  return (
    <div style={{ minHeight: "100svh", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "var(--bg)" }}>
      <header className="site-nav" style={{ width: "100%" }}>
        <Link href="/" className="wordmark">
          RecoChar · Deck
        </Link>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <button type="button" className="btn-ghost" onClick={toggleFullscreen} title="Toggle fullscreen">
            <Maximize2 size={14} />
            Fullscreen
          </button>
          <Link href="/" className="nav-cta">
            Back to App
          </Link>
        </div>
      </header>

      <main className="wrap" style={{ width: "100%", flex: 1, display: "flex", alignItems: "center", paddingBlock: "24px" }}>
        <article style={{ width: "100%", maxWidth: "1080px" }}>
          <h1
            style={{
              fontSize: "clamp(2.25rem, 5vw, 4.5rem)",
              fontWeight: 500,
              letterSpacing: "-0.045em",
              lineHeight: 0.96,
              margin: "0 0 18px",
              maxWidth: "18ch",
            }}
          >
            {slide.title}
          </h1>
          <p style={{ fontSize: "var(--step-lead)", color: "#dcdcdc", maxWidth: "56ch", margin: 0, lineHeight: 1.4 }}>
            {slide.subtitle}
          </p>
          {slide.body}
        </article>
      </main>

      <footer
        className="wrap"
        style={{
          width: "100%",
          paddingBlock: "20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
          {SLIDES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              aria-label={`Go to slide ${i + 1}`}
              onClick={() => setIndex(i)}
              style={{
                width: i === index ? "28px" : "10px",
                height: "6px",
                borderRadius: "2px",
                border: 0,
                background: i === index ? "var(--accent)" : "var(--surface-3)",
                cursor: "pointer",
                transition: "width 180ms var(--ease-out), background-color 150ms",
              }}
            />
          ))}
          <span style={{ marginLeft: "10px", fontSize: "0.8125rem", color: "var(--muted)", fontVariantNumeric: "tabular-nums" }}>
            {index + 1} / {SLIDES.length}
          </span>
        </div>

        <div style={{ display: "flex", gap: "8px" }}>
          <button type="button" className="btn-ghost" onClick={prev} disabled={index === 0}>
            <ArrowLeft size={15} />
            Prev
          </button>
          <button type="button" className="btn-primary" onClick={next} disabled={index === SLIDES.length - 1}>
            Next
            <ArrowRight size={15} />
          </button>
        </div>
      </footer>
    </div>
  );
}
