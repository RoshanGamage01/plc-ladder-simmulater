import { useLayoutEffect, useMemo, useRef } from "react";

const COLORS = ["#4a9eff", "#00e676", "#ffab00", "#e040fb"];

function sampleType(addr) {
  const u = String(addr || "").toUpperCase();
  if (/^MW\d+$/.test(u)) return "word";
  return "bit";
}

export function SignalTrendChart({ tags = [], samples = {}, height = 88 }) {
  const canvasRef = useRef(null);

  const series = useMemo(() => {
    const list = (tags || []).filter(Boolean).slice(0, 4);
    return list.map((t, i) => ({
      tag: t,
      color: COLORS[i % COLORS.length],
      points: samples[t] || [],
      kind: sampleType(t),
    }));
  }, [tags, samples]);

  const w = 280;

  useLayoutEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = w * dpr;
    c.height = height * dpr;
    c.style.width = `${w}px`;
    c.style.height = `${height}px`;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, height);
    ctx.fillStyle = "var(--studio-trend-bg, rgba(0,0,0,0.2))";
    ctx.fillRect(0, 0, w, height);
    ctx.strokeStyle = "var(--studio-trend-grid, rgba(255,255,255,0.06))";
    for (let i = 0; i <= 4; i++) {
      const y = (height * i) / 4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    series.forEach(({ color, points, kind }) => {
      if (points.length < 2) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = kind === "bit" ? 1.5 : 1.25;
      ctx.beginPath();
      let minV = Infinity;
      let maxV = -Infinity;
      points.forEach((v) => {
        minV = Math.min(minV, v);
        maxV = Math.max(maxV, v);
      });
      if (kind === "bit") {
        minV = 0;
        maxV = 1;
      } else {
        if (minV === maxV) {
          minV -= 1;
          maxV += 1;
        }
      }
      const pad = 6;
      points.forEach((v, i) => {
        const x = pad + ((w - pad * 2) * i) / (points.length - 1);
        const t = (v - minV) / (maxV - minV || 1);
        const y = pad + (height - pad * 2) * (1 - t);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
  }, [series, height, w]);

  return (
    <div className="studio-trend">
      <div className="studio-trend__head">
        <span className="studio-trend__title">Signal trend</span>
        <span className="studio-trend__hint">Last ~100 scans</span>
      </div>
      <canvas ref={canvasRef} className="studio-trend__canvas" aria-hidden />
      <div className="studio-trend__legend">
        {series.map((s) => (
          <span key={s.tag} className="studio-trend__leg-item" style={{ color: s.color }}>
            {s.tag}
          </span>
        ))}
      </div>
    </div>
  );
}
