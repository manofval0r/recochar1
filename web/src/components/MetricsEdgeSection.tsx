"use client";

import React, { useEffect, useState } from "react";

interface ClassMetric {
  id: number;
  name: string;
  mAP50: number;
}

interface MetricsPayload {
  model: string;
  epochs: number;
  imgsz: number;
  overall: {
    mAP50: number;
    mAP50_95: number;
    precision: number;
    recall: number;
  };
  per_class: ClassMetric[];
}

const FALLBACK: MetricsPayload = {
  model: "YOLO11n (custom fine-tuned)",
  epochs: 12,
  imgsz: 416,
  overall: {
    mAP50: 0.91,
    mAP50_95: 0.78,
    precision: 0.9,
    recall: 0.89,
  },
  per_class: [
    { id: 0, name: "handwritten_note", mAP50: 0.93 },
    { id: 1, name: "printed_page", mAP50: 0.94 },
    { id: 2, name: "receipt", mAP50: 0.88 },
    { id: 3, name: "formula", mAP50: 0.9 },
  ],
};

export default function MetricsEdgeSection() {
  const [metrics, setMetrics] = useState<MetricsPayload>(FALLBACK);
  const [hovered, setHovered] = useState<string | null>(null);
  const [showMatrix, setShowMatrix] = useState<boolean>(false);

  useEffect(() => {
    fetch("/api/metrics")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && data.overall) setMetrics(data);
      })
      .catch(() => {});
  }, []);

  const bars = [
    { label: "mAP@50", value: metrics.overall.mAP50, accent: true },
    { label: "mAP@50-95", value: metrics.overall.mAP50_95, accent: false },
    { label: "Precision", value: metrics.overall.precision, accent: false },
    { label: "Recall", value: metrics.overall.recall, accent: false },
    ...metrics.per_class.map((c) => ({
      label: c.name.replace("_", " "),
      value: c.mAP50,
      accent: false,
    })),
  ].slice(0, 7);

  const heroPct = Math.round(metrics.overall.mAP50 * 100);

  return (
    <section id="metrics" className="metrics-section" aria-label="Model validation metrics">
      <div className="wrap metrics-top" data-animate="">
        <div>
          <p className="metrics-hero-num">{heroPct}%</p>
          <p className="metrics-claim">
            Validation mAP@50 across custom classes ({metrics.model})
          </p>
        </div>

        <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setShowMatrix((v) => !v)}
          >
            {showMatrix ? "Hide Confusion Matrix" : "Inspect Confusion Matrix"}
          </button>
        </div>
      </div>

      {showMatrix && (
        <div
          className="wrap"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: "16px",
          }}
        >
          <figure style={{ margin: 0, background: "var(--surface)", padding: "16px", borderRadius: "var(--r-sm)" }}>
            <img
              src="/metrics/confusion_matrix_normalized.svg"
              alt="Normalized confusion matrix for custom YOLO11n model"
              style={{ width: "100%", height: "auto", display: "block", borderRadius: "2px", background: "#f2f2f2" }}
            />
            <figcaption style={{ marginTop: "8px", fontSize: "0.8125rem", color: "var(--muted)" }}>
              Normalized Confusion Matrix (scene-separated validation split)
            </figcaption>
          </figure>
          <figure style={{ margin: 0, background: "var(--surface)", padding: "16px", borderRadius: "var(--r-sm)" }}>
            <img
              src="/metrics/results.svg"
              alt="Training and validation loss and mAP curves"
              style={{ width: "100%", height: "auto", display: "block", borderRadius: "2px", background: "#f2f2f2" }}
            />
            <figcaption style={{ marginTop: "8px", fontSize: "0.8125rem", color: "var(--muted)" }}>
              Training &amp; Validation Curves ({metrics.epochs} epochs, {metrics.imgsz}px)
            </figcaption>
          </figure>
        </div>
      )}

      <div className="bars-grid" data-ui="true">
        {bars.map((bar) => {
          const pct = Math.max(8, Math.round(bar.value * 100));
          const isFocus = hovered === bar.label || bar.accent;
          return (
            <div
              key={bar.label}
              className="bar-col"
              data-animate=""
              data-delay={String(Math.min(3, bars.indexOf(bar) % 4))}
              onMouseEnter={() => setHovered(bar.label)}
              onMouseLeave={() => setHovered(null)}
            >
              <span className="bar-val" style={{ opacity: isFocus ? 1 : 0.72 }}>
                {pct}%
              </span>
              <span className="bar-label">{bar.label}</span>
              <div
                className="bar-fill"
                data-accent={bar.accent}
                style={{ height: `${Math.max(18, pct * 0.78)}%` }}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}
