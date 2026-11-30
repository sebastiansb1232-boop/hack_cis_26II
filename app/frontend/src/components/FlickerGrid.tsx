import { useEffect, useRef } from "react";

interface FlickerGridProps {
  squareSize?: number;
  gridGap?: number;
  color?: string;
  maxOpacity?: number;
  flickerChance?: number;
}

export function FlickerGrid({
  squareSize = 4,
  gridGap = 6,
  color = "56, 189, 248",
  maxOpacity = 0.28,
  flickerChance = 0.16,
}: FlickerGridProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let cols = 0;
    let rows = 0;
    let squares = new Float32Array(0);
    let rafId = 0;
    let lastTime = 0;

    const step = squareSize + gridGap;

    const paint = (w: number, h: number) => {
      ctx.clearRect(0, 0, w, h);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const alpha = squares[r * cols + c];
          if (alpha <= 0.01) continue;
          ctx.fillStyle = `rgba(${color}, ${alpha.toFixed(3)})`;
          ctx.fillRect(c * step, r * step, squareSize, squareSize);
        }
      }
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cols = Math.ceil(w / step);
      rows = Math.ceil(h / step);
      squares = new Float32Array(cols * rows);
      for (let i = 0; i < squares.length; i++) {
        squares[i] = Math.random() * maxOpacity;
      }
      paint(w, h);
    };

    const draw = (time: number) => {
      const parent = canvas.parentElement;
      if (!parent) return;

      if (time - lastTime > 90) {
        lastTime = time;
        for (let i = 0; i < squares.length; i++) {
          if (Math.random() < flickerChance) {
            squares[i] = Math.random() * maxOpacity;
          }
        }
        paint(parent.clientWidth, parent.clientHeight);
      }

      rafId = window.requestAnimationFrame(draw);
    };

    resize();
    if (!reducedMotion) {
      rafId = window.requestAnimationFrame(draw);
    }

    const observer = new ResizeObserver(resize);
    if (canvas.parentElement) observer.observe(canvas.parentElement);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [squareSize, gridGap, color, maxOpacity, flickerChance]);

  return <canvas ref={canvasRef} className="landing-flicker-grid" aria-hidden="true" />;
}
