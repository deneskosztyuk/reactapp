import { useEffect, useRef } from "react";
import useReducedMotion from "../lib/useReducedMotion";
import { createPlanet, type Planet } from "../lib/planet";

const MAX_DPR = 1.5;
const MAX_BACKING_W = 1920; // the haze is soft; more backing pixels on wide or dense screens cost memory for no visible gain
const FRAME_MS = 30;
const STILL_T = 20;
const EASE = 0.08;

export default function PlanetLimb() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const planetRef = useRef<Planet | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    // Kept across reduced-motion flips so the shaft lengths stay put.
    const planet = planetRef.current ?? (planetRef.current = createPlanet());
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;
    let px = 0;
    let py = 0;
    let targetX = 0;
    let targetY = 0;

    const paint = () => planet.draw(ctx, width, height, reducedMotion ? STILL_T : performance.now() / 1000);

    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR, MAX_BACKING_W / Math.max(1, canvas.clientWidth));
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < FRAME_MS) return;
      last = now;
      px += (targetX - px) * EASE;
      py += (targetY - py) * EASE;
      planet.draw(ctx, width, height, now / 1000, px, py);
    };

    fit();
    paint();
    if (!reducedMotion) frame = requestAnimationFrame(tick);

    const observer = new ResizeObserver(() => {
      fit();
      paint();
    });
    observer.observe(canvas);

    const move = (e: PointerEvent) => {
      targetX = (e.clientX / window.innerWidth) * 2 - 1;
      targetY = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const interactive = !reducedMotion && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (interactive) window.addEventListener("pointermove", move, { passive: true });

    return () => {
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [reducedMotion]);

  return (
    <canvas
      ref={ref}
      data-planet
      aria-hidden="true"
      className="pointer-events-none fixed bottom-0 left-0 -z-20 h-screen w-full"
      style={{ height: "100lvh" }}
    />
  );
}
