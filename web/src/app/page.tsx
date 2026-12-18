import React from "react";
import MotionObserver from "@/components/MotionObserver";
import ScannerWorkspace from "@/components/ScannerWorkspace";
import OutputIndexSection from "@/components/OutputIndexSection";
import PipelineStrip from "@/components/PipelineStrip";
import MetricsEdgeSection from "@/components/MetricsEdgeSection";
import TileFooter from "@/components/TileFooter";

export default function HomePage() {
  return (
    <>
      <MotionObserver />
      <header className="site-nav">
        <a href="#" className="wordmark">
          <svg
            className="wordmark-mark"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
          >
            <path d="M2 7V2H7" stroke="#f2f2f2" strokeWidth="2" />
            <path d="M13 2H18V7" stroke="#f2f2f2" strokeWidth="2" />
            <path d="M18 13V18H13" stroke="#a08672" strokeWidth="2" />
            <path d="M7 18H2V13" stroke="#f2f2f2" strokeWidth="2" />
            <rect x="7" y="7" width="6" height="6" fill="#a08672" />
          </svg>
          RecoChar
        </a>

        <nav className="nav-links" aria-label="Primary navigation">
          <a href="#scanner">Scanner</a>
          <a href="#outputs">Outputs</a>
          <a href="#pipeline">Pipeline</a>
          <a href="#metrics">Metrics</a>
          <a href="/slides">Slides</a>
        </nav>

        <a href="#scanner" className="nav-cta">
          Open Scanner
        </a>
      </header>

      <main>
        <section className="hero-section wrap">
          <div className="hero-top">
            <div>
              <h1 className="hero-headline" data-animate="">
                Read pages, math,
                <br />
                and codes live.
              </h1>
              <p className="hero-sub" data-animate="" data-delay="1">
                A custom-trained YOLO11 vision engine that detects handwritten notes, formulas, printed pages, receipts, and QR codes — returning clean Markdown, tables, and LaTeX.
              </p>
            </div>

            {/* Minimal 2D mathematical & optical geometry schematic */}
            <svg
              className="hero-formula-art"
              data-animate=""
              data-delay="2"
              viewBox="0 0 280 120"
              fill="none"
              aria-hidden="true"
            >
              <rect x="8" y="14" width="108" height="86" stroke="#363636" strokeWidth="1" />
              <path d="M8 30V14H24" stroke="#a08672" strokeWidth="2" />
              <path d="M116 84V100H100" stroke="#a08672" strokeWidth="2" />
              <path d="M24 58 C42 26, 74 88, 98 40" stroke="#f2f2f2" strokeWidth="1.5" />
              <path d="M126 57 H162" stroke="#8f8f8f" strokeWidth="1" strokeDasharray="3 3" />
              <polygon points="162,53 170,57 162,61" fill="#a08672" />
              <text x="180" y="48" fill="#f2f2f2" fontSize="15">
                F = G Mm / r²
              </text>
              <text x="180" y="72" fill="#8f8f8f" fontSize="12">
                IoU · mAP@50
              </text>
              <rect x="180" y="84" width="76" height="10" fill="#1c1c1c" />
              <rect x="180" y="84" width="58" height="10" fill="#a08672" />
            </svg>
          </div>

          <ScannerWorkspace />
        </section>

        <OutputIndexSection />
        <PipelineStrip />
        <MetricsEdgeSection />
      </main>

      <TileFooter />
    </>
  );
}
