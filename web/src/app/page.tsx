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
            <path d="M2 7V2H7" stroke="#eef0ec" strokeWidth="2" />
            <path d="M13 2H18V7" stroke="#eef0ec" strokeWidth="2" />
            <path d="M18 13V18H13" stroke="#d8dec9" strokeWidth="2" />
            <path d="M7 18H2V13" stroke="#eef0ec" strokeWidth="2" />
            <rect x="7" y="7" width="6" height="6" fill="#d8dec9" />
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
          {/* Subtle Chalkboard Math Atmosphere */}
          <svg
            className="chalk-backdrop"
            viewBox="0 0 1440 360"
            preserveAspectRatio="xMidYMin slice"
            fill="none"
            aria-hidden="true"
          >
            <path d="M840 60 L880 18 L920 60 Z" stroke="#eef0ec" strokeWidth="1.2" />
            <path d="M880 18 V60" stroke="#99a8a4" strokeWidth="1" strokeDasharray="3 3" />
            <path d="M1010 110 C1050 30, 1110 30, 1150 110 S1230 190, 1280 70" stroke="#eef0ec" strokeWidth="1.3" />
            <path d="M990 110 H1290" stroke="#99a8a4" strokeWidth="1" />
            <polygon points="730,150 755,135 780,150 780,178 755,193 730,178" stroke="#d8dec9" strokeWidth="1.2" />
            <circle cx="755" cy="164" r="14" stroke="#99a8a4" strokeWidth="1" strokeDasharray="4 3" />
            <text x="640" y="92" fill="#eef0ec" fontSize="18">∫ f(x) dx</text>
            <text x="950" y="210" fill="#d8dec9" fontSize="16">Δx = v₀t + ½at²</text>
            <text x="1220" y="220" fill="#eef0ec" fontSize="16">tan⁻¹(Δy / Δx)</text>
          </svg>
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

            {/* 2D Chalkboard Math & Optical Geometry Schematic */}
            <svg
              className="hero-formula-art"
              data-animate=""
              data-delay="2"
              viewBox="0 0 340 150"
              fill="none"
              aria-hidden="true"
            >
              {/* Coordinate axes & cubic curve */}
              <path d="M20 124 H136" stroke="#99a8a4" strokeWidth="1" />
              <path d="M32 22 V132" stroke="#99a8a4" strokeWidth="1" />
              <path d="M32 106 C52 34, 86 34, 102 82 S124 114, 134 46" stroke="#eef0ec" strokeWidth="1.6" />
              <circle cx="72" cy="54" r="3" fill="#d8dec9" />
              <path d="M72 54 V124" stroke="#99a8a4" strokeWidth="1" strokeDasharray="3 3" />

              {/* Geometric cone & triangle sketch */}
              <polygon points="178,34 156,82 200,82" stroke="#eef0ec" strokeWidth="1.2" opacity="0.72" />
              <ellipse cx="178" cy="82" rx="22" ry="6" stroke="#d8dec9" strokeWidth="1.2" opacity="0.85" />
              <path d="M178 34 V82" stroke="#99a8a4" strokeWidth="1" strokeDasharray="2 3" />

              {/* Chalkboard formulas */}
              <text x="220" y="42" fill="#eef0ec" fontSize="15">
                F = G Mm / r²
              </text>
              <text x="220" y="70" fill="#d8dec9" fontSize="14">
                E = mc² · ∑ xᵢ
              </text>
              <text x="220" y="96" fill="#99a8a4" fontSize="13">
                R = c / 2 · H₂O
              </text>

              {/* Reticle bracket framing */}
              <path d="M12 24V12H24" stroke="#d8dec9" strokeWidth="1.8" />
              <path d="M328 126V138H316" stroke="#d8dec9" strokeWidth="1.8" />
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
