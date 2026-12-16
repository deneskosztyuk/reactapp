import { useEffect, useRef } from "react";
import useReducedMotion from "../lib/useReducedMotion";

const FADE = "linear-gradient(#000 40%, transparent)";
const GAP = 16;
const RADIUS = 120;
const PUSH = 10;

export default function BoardBackground() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let mx = -999;
    let my = -999;
    let frame = 0;

    const draw = () => {
      frame = 0;
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      for (let y = GAP / 2; y < h; y += GAP) {
        for (let x = GAP / 2; x < w; x += GAP) {
          const dx = x - mx;
          const dy = y - my;
          const dist = Math.hypot(dx, dy);
          const f = dist < RADIUS ? (1 - dist / RADIUS) ** 2 : 0;
          const k = dist > 0 ? (f * PUSH) / dist : 0;
          ctx.fillStyle = `rgb(${58 + 96 * f},${61 + 95 * f},${63 + 86 * f})`;
          ctx.beginPath();
          ctx.arc(x + dx * k, y + dy * k, 1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(draw);
    };

    const move = (e: PointerEvent) => {
      const reach = canvas.clientHeight + RADIUS;
      if (e.pageY > reach && my > reach) return;
      mx = e.pageX;
      my = e.pageY;
      schedule();
    };

    const observer = new ResizeObserver(schedule);
    observer.observe(canvas);

    const interactive =
      !reducedMotion && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (interactive) window.addEventListener("pointermove", move, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
    };
  }, [reducedMotion]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 h-[28rem] w-full"
      style={{ zIndex: -1, maskImage: FADE, WebkitMaskImage: FADE }}
    />
  );
}
