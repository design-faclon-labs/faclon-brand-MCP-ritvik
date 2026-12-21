import { useEffect, useRef } from "react";
import { siteTheme } from "../brand";

const hexToRgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/**
 * Hexagon-cell halftone field in the two brand accents, drifting slowly.
 * Fills the bottom-right of its box on a diagonal, like the hero art in the reference.
 */
export function Halftone({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const a = hexToRgb(siteTheme.accent);
    const b = hexToRgb(siteTheme["accent-2"]);
    const bg = hexToRgb(siteTheme.paper);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, raf = 0, last = 0;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const R = 4.2; // hex radius (px)
    const dx = R * Math.sqrt(3) + 1.1, dy = R * 1.5 + 1.1;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = r.width; h = r.height;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const hex = (x: number, y: number, r: number) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i + Math.PI / 6;
        const px = x + r * Math.cos(ang), py = y + r * Math.sin(ang);
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    };
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      const s = t / 9000;
      for (let row = 0, y = 0; y < h + R; row++, y += dy) {
        for (let x = (row % 2) * (dx / 2); x < w + R; x += dx) {
          const u = x / w, v = y / h;
          // diagonal mask with a soft, noisy edge
          const edge = u * 1.0 + v * 0.62 - 0.98 + 0.025 * Math.sin(v * 9 + s * 2) + 0.02 * Math.sin(u * 13 - s);
          if (edge < 0) continue;
          const m = Math.min(1, edge * 9);
          // two-colour field
          const f =
            Math.sin(u * 5.2 + s * 1.3) * 0.6 + Math.cos(v * 6.1 - s) * 0.5 +
            Math.sin((u + v) * 8.3 + s * 0.7) * 0.35 + Math.cos((u - v) * 11 - s * 1.6) * 0.25 + 0.45 + (u - 0.6) * 1.2;
          const c = f > 0 ? a : b;
          const k = Math.min(0.92, Math.abs(f) * 0.75 + 0.18) * m;
          if (k < 0.06) continue;
          const mix = (i: number) => Math.round(bg[i] + (c[i] - bg[i]) * k);
          ctx.fillStyle = `rgb(${mix(0)},${mix(1)},${mix(2)})`;
          hex(x, y, R);
        }
      }
    };
    const loop = (t: number) => {
      if (t - last > 50) { draw(t); last = t; }
      raf = requestAnimationFrame(loop);
    };
    const ro = new ResizeObserver(() => { resize(); draw(performance.now()); });
    ro.observe(canvas);
    resize();
    if (reduce) draw(0); else raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden />;
}
