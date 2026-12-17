import React from "react";

const STAGES = [
  {
    heading: "How a frame resolves",
    clause: "First it checks focus.",
    cardTitle: "Frame #0180",
    lines: ["640 × 480 · 60 fps", "Sharpness 412.4", "Reticle locked"],
    badge: "Ready",
  },
  {
    heading: null,
    clause: "Then YOLO11 locates regions.",
    cardTitle: "handwritten_note",
    lines: ["Box [0.05, 0.04, 0.94, 0.95]", "Confidence 0.94", "4 trained classes"],
    badge: "YOLO11n",
  },
  {
    heading: null,
    clause: "Then OCR and QR parse it.",
    cardTitle: "RapidOCR + OpenCV",
    lines: ["14 text rows grouped", "2 equations detected", "0 QR codes"],
    badge: "Offline",
  },
  {
    heading: null,
    clause: "Finally it renders clean math.",
    cardTitle: "Output Sheet",
    lines: ["LaTeX $$F = G Mm/r²$$", "GFM table columns", "Export .md / JSON"],
    badge: "Done",
  },
];

const SPECIMENS = [
  "/samples/physics_note.jpg",
  "/samples/lecture_note.jpg",
  "/samples/spiral_note.jpg",
];

export default function PipelineStrip() {
  return (
    <section id="pipeline" className="fields-section" aria-label="Recognition pipeline">
      {STAGES.map((stage, idx) => (
        <div key={idx} className="field-col" data-animate="" data-delay={String(idx)}>
          <div>
            {stage.heading ? (
              <h2 className="field-heading">{stage.heading}</h2>
            ) : (
              <div style={{ height: "28px" }} aria-hidden="true" />
            )}
          </div>

          {idx < 3 && (
            <img
              src={SPECIMENS[idx]}
              alt={`Captured notebook dataset specimen ${idx + 1}`}
              width={280}
              height={132}
              style={{
                width: "100%",
                maxWidth: "280px",
                height: "132px",
                objectFit: "cover",
                borderRadius: "4px",
                margin: "20px auto 0",
                display: "block",
              }}
            />
          )}

          <div className="field-card" data-ui="true">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "14px",
                gap: "8px",
              }}
            >
              <span style={{ fontWeight: 500, fontSize: "0.9375rem" }}>{stage.cardTitle}</span>
              <span
                style={{
                  fontSize: "0.75rem",
                  padding: "3px 8px",
                  borderRadius: "3px",
                  background: idx === 3 ? "var(--accent)" : "var(--surface)",
                  color: idx === 3 ? "var(--accent-ink)" : "var(--muted)",
                  fontWeight: 500,
                }}
              >
                {stage.badge}
              </span>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                fontSize: "0.8125rem",
                color: "var(--muted)",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {stage.lines.map((line) => (
                <div key={line}>{line}</div>
              ))}
            </div>
          </div>

          <p className="field-clause">{stage.clause}</p>
        </div>
      ))}
    </section>
  );
}
