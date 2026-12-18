"use client";

import React, { useMemo, useState } from "react";
import { LineChart } from "lucide-react";

export interface GraphSpec {
  id: string;
  ruleLabel: string;
  xLabel: string;
  yLabel: string;
  xMin: number;
  xMax: number;
  fn: (x: number) => number;
}

/**
 * Predefined rules deciding which extracted formulas qualify as graph-ready.
 */
export function matchGraphableFormula(formula: string): GraphSpec | null {
  const s = formula.toLowerCase();

  if (/(r\^2|\/r2|mm\s*\/\s*r|inverse|1\/x\^2)/.test(s)) {
    return {
      id: "inverse-square",
      ruleLabel: "Inverse-Square Law  F(r) ∝ 1 / r²",
      xLabel: "r",
      yLabel: "F(r)",
      xMin: 0.6,
      xMax: 4.5,
      fn: (r) => 1 / (r * r),
    };
  }

  if (/(\\sin|\\cos|\bsin\b|\bcos\b|\btan\b)/.test(s)) {
    const isCos = /(\bcos\b|\\cos)/.test(s);
    return {
      id: "trig",
      ruleLabel: isCos ? "Trigonometric  y = cos(x)" : "Trigonometric  y = sin(x)",
      xLabel: "θ (rad)",
      yLabel: isCos ? "cos(θ)" : "sin(θ)",
      xMin: -Math.PI * 2,
      xMax: Math.PI * 2,
      fn: (x) => (isCos ? Math.cos(x) : Math.sin(x)),
    };
  }

  if (/(x\^2|t\^2|v\^2|sqrt|quadratic|1\/2\s*\*?\s*a|ke\s*=)/.test(s)) {
    return {
      id: "quadratic",
      ruleLabel: "Quadratic / Parabolic  y = x²",
      xLabel: "x",
      yLabel: "y",
      xMin: -3,
      xMax: 3,
      fn: (x) => x * x,
    };
  }

  if (/(e\^|exp|softmax|\blog\b|\bln\b)/.test(s)) {
    const isLog = /(\blog\b|\bln\b)/.test(s);
    return {
      id: "exp-log",
      ruleLabel: isLog ? "Logarithmic  y = ln(x)" : "Exponential  y = eˣ",
      xLabel: "x",
      yLabel: "y",
      xMin: isLog ? 0.2 : -2,
      xMax: isLog ? 6 : 2.4,
      fn: (x) => (isLog ? Math.log(x) : Math.exp(x)),
    };
  }

  if (/(f\s*=\s*m|v\s*=\s*i|v\s*=\s*u\s*\+|e\s*=\s*m|y\s*=\s*[0-9a-z]*x)/.test(s)) {
    return {
      id: "linear",
      ruleLabel: "Linear Relation  y = k·x",
      xLabel: "x",
      yLabel: "y",
      xMin: 0,
      xMax: 6,
      fn: (x) => 1.5 * x,
    };
  }

  return null;
}

interface Props {
  spec: GraphSpec;
}

export default function FormulaGraphCard({ spec }: Props) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const W = 380;
  const H = 164;
  const PAD = 26;

  const { points, polyline, yMin, yMax } = useMemo(() => {
    const N = 64;
    const raw: { x: number; y: number }[] = [];
    for (let i = 0; i <= N; i++) {
      const x = spec.xMin + ((spec.xMax - spec.xMin) * i) / N;
      const y = spec.fn(x);
      if (Number.isFinite(y)) raw.push({ x, y });
    }
    const ys = raw.map((p) => p.y);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanY = Math.max(1e-6, maxY - minY);

    const mapped = raw.map((p) => {
      const sx = PAD + ((p.x - spec.xMin) / (spec.xMax - spec.xMin)) * (W - PAD * 2);
      const sy = H - PAD - ((p.y - minY) / spanY) * (H - PAD * 2);
      return { ...p, sx, sy };
    });

    const line = mapped.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(" ");
    return { points: mapped, polyline: line, yMin: minY, yMax: maxY };
  }, [spec]);

  const active = hoverIdx !== null ? points[hoverIdx] : points[Math.floor(points.length * 0.6)];

  return (
    <div
      style={{
        marginTop: "10px",
        background: "#0d1312",
        borderRadius: "var(--r-sm)",
        padding: "12px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontSize: "0.75rem",
          color: "var(--muted)",
          marginBottom: "8px",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "var(--accent)" }}>
          <LineChart size={13} />
          {spec.ruleLabel}
        </span>
        {active && (
          <span>
            ({active.x.toFixed(2)}, {active.y.toFixed(2)})
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: "100%", height: "auto", display: "block", cursor: "crosshair" }}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = (e.clientX - rect.left) / rect.width;
          const idx = Math.min(points.length - 1, Math.max(0, Math.round(relX * (points.length - 1))));
          setHoverIdx(idx);
        }}
        onMouseLeave={() => setHoverIdx(null)}
        aria-label={`2D graph of ${spec.ruleLabel}`}
      >
        {/* Subtle chalk axes */}
        <line x1={PAD} y1={H - PAD} x2={W - PAD} y2={H - PAD} stroke="#445450" strokeWidth="1" />
        <line x1={PAD} y1={PAD} x2={PAD} y2={H - PAD} stroke="#445450" strokeWidth="1" />

        {/* Axis labels */}
        <text x={W - PAD} y={H - 8} fill="#99a8a4" fontSize="10" textAnchor="end">
          {spec.xLabel} [{spec.xMin.toFixed(1)}, {spec.xMax.toFixed(1)}]
        </text>
        <text x={PAD + 4} y={PAD - 8} fill="#99a8a4" fontSize="10">
          {spec.yLabel} [{yMin.toFixed(1)}, {yMax.toFixed(1)}]
        </text>

        {/* Chalk curve */}
        <polyline fill="none" stroke="#d8dec9" strokeWidth="2" points={polyline} />

        {/* Interactive crosshair */}
        {active && (
          <>
            <line
              x1={active.sx}
              y1={PAD}
              x2={active.sx}
              y2={H - PAD}
              stroke="#99a8a4"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle cx={active.sx} cy={active.sy} r="4" fill="#eef0ec" />
          </>
        )}
      </svg>
    </div>
  );
}
