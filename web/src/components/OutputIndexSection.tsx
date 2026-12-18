"use client";

import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import FormulaGraphCard, { matchGraphableFormula } from "@/components/FormulaGraphCard";

interface SheetSpec {
  id: string;
  label: string;
  narrow?: boolean;
  meta: string;
  markdown: string;
}

const SHEETS: SheetSpec[] = [
  {
    id: "formula",
    label: "Math formula",
    meta: "Class: formula · 96% · LaTeX + Dimensional Analysis",
    markdown: `### Gravitational Constant Derivation

$$
F = G \\frac{M \\cdot m}{r^2} \\implies G = \\frac{F \\cdot r^2}{M \\cdot m}
$$

| Quantity | Symbol | SI Unit |
| --- | :---: | --- |
| Force | $F$ | $\\text{kg}\\cdot\\text{m}/\\text{s}^2$ |
| Mass | $M, m$ | $\\text{kg}$ |
| Distance | $r$ | $\\text{m}$ |
| Constant | $G$ | $\\text{m}^3 / (\\text{kg}\\cdot\\text{s}^2)$ |`,
  },
  {
    id: "handwritten",
    label: "Handwritten note",
    meta: "Class: handwritten_note · 94% · Ruled notebook transcription",
    markdown: `### Adversarial Artificial Intelligence

Manipulates AI & ML technology to conduct attacks more efficiently. Adversarial AI falls under both offensive and defensive security scopes.

- **Supply chain attack:** Targets systems, applications, hardware, or software to create a vulnerability where malware can be deployed.
- **Cryptographic attack:** Affects secure forms of communication between sender and intended recipient.`,
  },
  {
    id: "printed",
    label: "Printed textbook",
    meta: "Class: printed_page · 95% · Structured Markdown & Table",
    markdown: `### CSC309 — Foundations of AI

| Paradigm | Input Signal | Primary Output |
| --- | --- | --- |
| Supervised | Labeled frames | Bounding boxes & classes |
| Unsupervised | Unlabeled corpus | Latent clusters |
| Multimodal | Crop + Prompt | Markdown, LaTeX & Tables |

> Diagram cue detected: 2-stage detector-to-extractor pipeline.`,
  },
  {
    id: "receipt",
    label: "Store receipt",
    narrow: true,
    meta: "Class: receipt · 92% · Line-item parser",
    markdown: `### CAMPUS MART POS
Date: 2026-12-17 · Ref #1042

| Item | Amount |
| --- | ---: |
| Notebook A4 | 1,200.00 |
| Ballpoint Pen x2 | 400.00 |
| Scientific Calc | 8,500.00 |
| VAT (7.5%) | 757.50 |
| **Total Paid** | **10,857.50** |`,
  },
  {
    id: "qr",
    label: "QR code",
    narrow: true,
    meta: "Detector: OpenCV QRCodeDetector · 100% deterministic",
    markdown: `### Decoded Payload

\`https://github.com/manofval0r/recochar1\`

| Property | Value |
| --- | --- |
| Format | QR Model 2 |
| Type | HTTPS URL |
| Latency | 4.2 ms |`,
  },
];

export default function OutputIndexSection() {
  const [activeId, setActiveId] = useState<string>(SHEETS[0].id);
  const current = SHEETS.find((s) => s.id === activeId) || SHEETS[0];
  const sampleGraph = current.id === "formula" ? matchGraphableFormula("F = G Mm / r^2") : null;

  return (
    <section id="outputs" className="index-section wrap" aria-label="Structured output formats">
      <div className="index-grid">
        <div className="index-list" role="tablist" aria-label="Output examples" data-animate="">
          {SHEETS.map((sheet) => (
            <button
              key={sheet.id}
              type="button"
              role="tab"
              aria-selected={sheet.id === activeId}
              className="index-btn"
              data-active={sheet.id === activeId}
              onClick={() => setActiveId(sheet.id)}
            >
              {sheet.label}
            </button>
          ))}
        </div>

        <div className="index-stage" data-animate="" data-delay="1">
          <div className="live-sheet" data-ui="true" data-narrow={Boolean(current.narrow)}>
            <div
              style={{
                fontSize: "0.8125rem",
                color: "var(--muted)",
                marginBottom: "20px",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {current.meta}
            </div>
            <div className="output-body" style={{ maxHeight: "none" }}>
              <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]}>
                {current.markdown}
              </ReactMarkdown>
              {sampleGraph && <FormulaGraphCard spec={sampleGraph} />}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
