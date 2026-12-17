import { hash, fbm } from "./noise";

export const SHAFT_TOP = 0.7;
export const SHAFT_STRENGTH = 0.7;
export const SPRITE_W = 96;
export const SPRITE_H = 256;

export interface Geo {
  R: number;
  cx: number;
  cy: number;
  y: (x: number) => number;
}

export function geo(W: number, H: number): Geo {
  const R = W * 1.55, cx = W * 0.3, cy = H - H * 0.2 + R;
  return { R, cx, cy, y: (x) => cy - Math.sqrt(Math.max(0, R * R - (x - cx) * (x - cx))) };
}

const LD = (() => {
  const l = Math.hypot(0.953, 0.301);
  return [-0.953 / l, -0.301 / l];
})();

export function rim(g: Geo, x: number): number {
  const y = g.y(x), d = ((x - g.cx) / g.R) * LD[0] + ((y - g.cy) / g.R) * LD[1];
  return Math.min(1, Math.max(0, d) / 0.5);
}

export type ShaftCount = 2 | 3 | 4;

export function shaftCount(width: number): ShaftCount {
  return width < 480 ? 2 : width < 640 ? 3 : 4;
}

export interface Shaft {
  u: number;
  L: number;
  w: number;
  a: number;
}

const SHAFT_U: Record<ShaftCount, number[]> = {
  2: [0.2, 0.5],
  3: [0.14, 0.34, 0.56],
  4: [0.12, 0.28, 0.45, 0.62],
};

export function shaftConfig(count: ShaftCount, rand: () => number): Shaft[] {
  return SHAFT_U[count].map((u) => ({ u, L: 0.34 + 0.46 * rand(), w: 0.09 + 0.05 * rand(), a: 0.16 + 0.06 * rand() }));
}

export function shaftAlpha(x: number, y: number, w: number, h: number, top: number): number {
  const k = y / (h - 1), half = (w / 2) * (top + (1 - top) * k), u = Math.abs(x - (w - 1) / 2) / half;
  return u >= 1 ? 0 : (1 - u * u) ** 2 * k;
}

export interface Planet {
  /** px, py: pointer position from -1 to 1 (0 = centre); shifts the specks for a parallax. */
  draw(ctx: CanvasRenderingContext2D, W: number, H: number, t: number, px?: number, py?: number): void;
}

export function createPlanet(options: { rand?: () => number; strength?: number } = {}): Planet {
  const rand = options.rand ?? Math.random;
  const strength = options.strength ?? SHAFT_STRENGTH;

  const puff = document.createElement("canvas");
  puff.width = puff.height = 128;
  const pctx = puff.getContext("2d");
  if (pctx) {
    const gr = pctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(230,230,223,1)");
    gr.addColorStop(0.35, "rgba(230,230,223,0.35)");
    gr.addColorStop(1, "rgba(230,230,223,0)");
    pctx.fillStyle = gr;
    pctx.fillRect(0, 0, 128, 128);
  }

  const shaftSprite = document.createElement("canvas");
  shaftSprite.width = SPRITE_W;
  shaftSprite.height = SPRITE_H;
  const sctx = shaftSprite.getContext("2d");
  if (sctx) {
    const img = sctx.createImageData(SPRITE_W, SPRITE_H);
    for (let y = 0; y < SPRITE_H; y++) {
      for (let x = 0; x < SPRITE_W; x++) {
        const o = (y * SPRITE_W + x) * 4;
        img.data[o] = 230;
        img.data[o + 1] = 230;
        img.data[o + 2] = 223;
        img.data[o + 3] = Math.round(255 * shaftAlpha(x, y, SPRITE_W, SPRITE_H, SHAFT_TOP));
      }
    }
    sctx.putImageData(img, 0, 0);
  }

  // Shaft lengths are random per page load; each count keeps its own set so a rotation back and forth is stable.
  const configs = new Map<ShaftCount, Shaft[]>();

  return {
    draw(ctx, W, H, t, px = 0, py = 0) {
      if (W <= 0 || H <= 0) return;
      const g = geo(W, H), k = Math.min(1.6, Math.max(0.5, W / 720));
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";

      if (strength > 0) {
        const count = shaftCount(W);
        let cfg = configs.get(count);
        if (!cfg) {
          cfg = shaftConfig(count, rand);
          configs.set(count, cfg);
        }
        const Hs = Math.min(H, 0.9 * W);
        cfg.forEach((S, i) => {
          const bx = W * (S.u + (fbm(i * 3.1 + t * 0.03, 1.7) - 0.5) * 0.05), by = g.y(bx) + 6;
          const lean = ((bx - g.cx) / g.R) * 0.9 + (fbm(i * 5.3 + t * 0.05, 4.2) - 0.5) * 0.22;
          const len = Hs * S.L * (0.9 + 0.2 * fbm(i * 2.7 + t * 0.045, 9.1));
          const wid = W * S.w * (0.9 + 0.2 * fbm(i * 7.7 + t * 0.04, 2.9));
          const I = Math.max(0.35, rim(g, bx));
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(lean);
          ctx.globalAlpha = Math.min(0.3, S.a * strength * I * (0.6 + 0.8 * fbm(i * 1.9 + t * 0.07, 5.5)));
          ctx.drawImage(shaftSprite, -wid / 2, -len, wid, len);
          ctx.restore();
        });
      }

      const N = 30;
      for (let i = 0; i < N; i++) {
        const bx = ((i + 0.5) / N) * W * 0.98 + (hash(i * 3.1) - 0.5) * 20, I = rim(g, bx), by = g.y(bx);
        const n = fbm(i * 0.41 + t * 0.06, 7.3 + t * 0.04), r = (46 + 54 * hash(i * 5.7) + n * 30) * k;
        const px = bx + (n - 0.5) * 70 * k, py = by - r * 0.28 - fbm(i * 0.29, t * 0.05 + 3.3) * 30 * k;
        ctx.globalAlpha = Math.min(0.22, (0.02 + 0.11 * I) * (0.55 + 0.9 * n));
        ctx.drawImage(puff, px - r, py - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";

      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, g.y(0));
      for (let x = 0; x <= W; x += 4) ctx.lineTo(x, g.y(x));
      ctx.lineTo(W, g.y(W));
      ctx.lineTo(W, H);
      ctx.closePath();
      const body = ctx.createLinearGradient(0, H * 0.78, 0, H);
      body.addColorStop(0, "#0c0d0e");
      body.addColorStop(1, "#030404");
      ctx.fillStyle = body;
      ctx.fill();

      for (let x = 0; x < W; x += 2) {
        const I = rim(g, x);
        if (I < 0.03) continue;
        ctx.fillStyle = `rgba(236,236,230,${0.7 * I * I})`;
        ctx.fillRect(x, g.y(x) - 1, 2.2, 1.6);
      }

      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 90; i++) {
        const bx = hash(i * 9.1) * W, by = g.y(bx);
        if (by > H) continue;
        const I = rim(g, bx), p = (hash(i * 4.7) + t * (0.025 + 0.035 * hash(i * 2.3))) % 1, hgt = H * 0.45 * (0.4 + 0.6 * hash(i * 1.9));
        const depth = 0.3 + 0.7 * hash(i * 8.7); // nearer specks move further against the pointer
        const x = bx + (fbm(p * 3 + i, t * 0.15) - 0.5) * 60 * p * k - px * depth * 24 * k, y = by - p * hgt - py * depth * 14 * k;
        const a = Math.sin(p * Math.PI) * 0.55 * (0.25 + 0.75 * I), r = 0.6 + 1.2 * hash(i * 6.3);
        ctx.fillStyle = `rgba(236,236,230,${a})`;
        ctx.fillRect(x - r / 2, y - r / 2, r, r);
      }
      ctx.globalCompositeOperation = "source-over";
    },
  };
}
