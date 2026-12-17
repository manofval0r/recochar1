"use client";

import React, { useEffect, useState } from "react";

const REPO_URL = "https://github.com/manofval0r/recochar1";

export default function TileFooter() {
  const [clock, setClock] = useState<string>("--:--");

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setClock(
        now.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        })
      );
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <footer className="tile-footer" aria-label="Site footer">
      <div className="footer-row-top">
        <div className="f-tile f-tile-statement" data-animate="">
          <p style={{ margin: 0, fontSize: "1.375rem", lineHeight: 1.25, letterSpacing: "-0.02em", maxWidth: "24ch" }}>
            Custom-trained computer vision for notes, formulas, receipts, and QR codes.
          </p>
          <svg
            viewBox="0 0 240 44"
            width="240"
            height="44"
            fill="none"
            aria-hidden="true"
            style={{ opacity: 0.55 }}
          >
            <path d="M2 34 H238" stroke="#8f8f8f" strokeWidth="1" />
            <path d="M18 34 C44 6, 78 6, 104 34 S164 62, 198 14" stroke="#a08672" strokeWidth="1.5" />
            <circle cx="104" cy="34" r="3" fill="#f2f2f2" />
            <circle cx="198" cy="14" r="3" fill="#a08672" />
          </svg>
        </div>

        <nav className="f-tile f-tile-nav" aria-label="Footer navigation">
          <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "0.9375rem" }}>
            <a href="#scanner">Optical Scanner</a>
            <a href="#outputs">Output Formats</a>
            <a href="#pipeline">Pipeline</a>
            <a href="#metrics">Model Metrics</a>
          </div>
          <span style={{ fontSize: "0.8125rem", color: "var(--muted)" }}>CSC309 · Computer Vision</span>
        </nav>

        <div className="f-tile f-tile-time">
          <span style={{ fontSize: "0.8125rem", color: "var(--muted)" }}>Local System</span>
          <div>
            <div style={{ fontSize: "1.375rem", fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>
              {clock}
            </div>
            <div style={{ fontSize: "0.8125rem", color: "var(--muted)", marginTop: "4px" }}>
              YOLO11n · OpenCV · RapidOCR
            </div>
          </div>
        </div>

        <div className="f-tile f-tile-repo">
          <span style={{ fontSize: "0.8125rem", color: "var(--muted)" }}>Source Repository</span>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            style={{ fontSize: "1.0625rem", fontWeight: 500, wordBreak: "break-word" }}
          >
            manofval0r/recochar1
          </a>
        </div>
      </div>

      <div className="footer-row-bottom">
        <div className="f-tile f-tile-wordmark" data-animate="">
          <p className="f-wordmark-giant">RECOCHAR</p>
        </div>

        <a
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="f-tile f-tile-accent"
          data-animate=""
          data-delay="1"
        >
          <span style={{ fontSize: "1.75rem", fontWeight: 500, letterSpacing: "-0.03em", lineHeight: 1.1 }}>
            By Valor
          </span>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
            <span style={{ fontSize: "0.875rem", fontWeight: 500 }}>GitHub · recochar1</span>
            <svg viewBox="0 0 36 36" width="36" height="36" fill="none" aria-hidden="true">
              <path d="M8 28 L28 8" stroke="#111111" strokeWidth="3.5" strokeLinecap="square" />
              <path d="M12 8 H28 V24" stroke="#111111" strokeWidth="3.5" strokeLinecap="square" />
            </svg>
          </div>
        </a>
      </div>
    </footer>
  );
}
