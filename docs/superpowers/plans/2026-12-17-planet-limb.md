# Planet Limb Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A fixed canvas behind the page: a dark planet limb lit from the bottom-left, with noise-driven haze, drifting specks and 2–4 faint column-shaped light shafts.

**Architecture:** Pure helpers and the draw code live in `src/lib/` (`noise.ts`, `planet.ts`), so they can be checked in Node and in the browser without a test runner. `src/components/PlanetLimb.tsx` only owns the canvas lifecycle (sizing, idle start, 30 fps loop, reduced motion, fade-in). Canvas 2D only; no dependency.

**Tech Stack:** React 19, TypeScript (strict), Vite 5, Tailwind 3.4, Canvas 2D. Checks run in Node 24 (runs `.ts` directly) and in the preview pane.

**Spec:** `docs/superpowers/specs/2026-12-17-planet-limb-design.md`. Reference draw code: `planet-shafts-v4.html` in `C:/Users/Denes/AppData/Local/Temp/claude/s/628367932618/scratchpad/.superpowers/brainstorm/1817-1797488245/content/` (`drawA`, `puff`, `body`, `rimLine`).

Shell vars used below: `S=C:/Users/Denes/AppData/Local/Temp/claude/s/628367932618/scratchpad` and `CK=$S/planet-check` (check scripts, outside the repo; create the folder first).

## Global Constraints

- No new dependency, request or image. JS grows by at most 3 KB gzipped (baseline `pnpm run build`: index JS 70.65 kB gzip).
- Everything stays uncommitted on master: never commit, branch or open a PR (Denes commits by hand). No AI credits in code or comments.
- Layer: `<canvas>` fixed, bottom-left, `w-full`, height `100lvh` (fallback `100vh`), `pointer-events: none`, `aria-hidden`, `z-index: -20` (the grain `body::before` is -1 and stays above it).
- Colours: silk only, `rgb(230,230,223)` and `rgb(236,236,230)`; planet body gradient `#0c0d0e` to `#030404`.
- Loop: frames closer than 30 ms apart are skipped (about 30 fps); first frame after first paint (`requestIdleCallback`, timeout 1500 ms; `setTimeout` 200 ms fallback); under reduced motion draw one still frame (`t = 20`) and run no loop; backing store = CSS size × `min(devicePixelRatio, 1.5)`.
- Gates: mean draw time under 1.5 ms at 1280×800; scroll frame time within noise of layer-off; Lighthouse mobile LCP no worse than run-to-run noise; dim text `#9A9C95` keeps contrast of at least 4.5:1 over the brightest haze behind the footer and the contact hint.

Decisions made while planning (the spec is refined to match): the canvas is the whole viewport (`W` × `H`); planet top edge `0.20·H` above the bottom, `R = 1.55·W`, centre x `0.30·W`; haze radius, drift, lift and speck wobble scale by `k = clamp(W / 720, 0.5, 1.6)`; shaft length basis `Hs = min(H, 0.9·W)`.

## Review Focus

1. Canvas measures 0×0 (hidden ancestor, first resize callback): no draw, no NaN, no throw. Pinned by Task 3.
2. Long uptime (`t` of days of seconds): `noise` and `fbm` stay finite and within 0..1. Pinned by Task 1.
3. Rotating a phone (375 to 700 px wide) swaps 2 shafts for 4 on the same instance without throwing, and each count keeps its lengths. Pinned by Tasks 2 and 3.
4. A 320 px wide screen: 2 shafts and no horizontal page overflow from the fixed canvas. Pinned by Task 4.
5. Reduced motion toggled while the page is open: loop stops, one still frame is drawn, flipping back restarts the loop. Pinned by Task 4 (code check plus a user-side check; the pane cannot emulate it).

---

### Task 1: Noise helpers

**Files:**
- Create: `src/lib/noise.ts`
- Check (outside the repo): `$CK/register.mjs`, `$CK/noise.check.ts`

**Interfaces:**
- Produces: `hash(n: number): number` (deterministic, `0 <= r < 1`), `noise(x: number, y: number): number` (value noise, 0..1, continuous), `fbm(x: number, y: number): number` (3 octaves, 0..1).

- [ ] **Step 1: Write the resolver hook `$CK/register.mjs`** (lets Node resolve the project's extensionless imports):

```js
import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, nextResolve) {
    try { return nextResolve(specifier, context); }
    catch (e) { if (/^\.\.?\//.test(specifier)) return nextResolve(specifier + ".ts", context); throw e; }
  },
});
```

- [ ] **Step 2: Write `$CK/noise.check.ts`:**

```ts
import assert from "node:assert/strict";
import { hash, noise, fbm } from "file:///C:/Projects/webportfolio/reactapp/src/lib/noise.ts";
assert.equal(hash(3.7), hash(3.7));
for (let i = 0; i < 2000; i++) { const h = hash(i * 0.37); assert.ok(h >= 0 && h < 1); }
assert.equal(noise(4, 7), hash(4 + 7 * 57));                       // lattice points equal the lattice hash
for (let i = 0; i < 500; i++) { const x = i * 0.173, y = i * 0.291; assert.ok(Math.abs(noise(x + 0.001, y) - noise(x, y)) < 0.01); }
for (const base of [0, 1e3, 2e4]) {                                // 2e4 is days of uptime at the planet's time scales
  let min = 1, max = 0;
  for (let i = 0; i < 5000; i++) { const v = fbm(base + i * 0.13, base * 0.5 + i * 0.07); assert.ok(Number.isFinite(v) && v >= 0 && v <= 1); min = Math.min(min, v); max = Math.max(max, v); }
  assert.ok(max - min > 0.4, "fbm has spread");
}
console.log("noise ok");
```

- [ ] **Step 3: Run it and see it fail:** `node --import file:///$CK/register.mjs $CK/noise.check.ts`. Expected: `ERR_MODULE_NOT_FOUND` for `noise.ts`.

- [ ] **Step 4: Create `src/lib/noise.ts`** (exact constants, they define the approved look):

```ts
export function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function noise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const h = (i: number, j: number) => hash(i + j * 57);
  const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x: number, y: number): number {
  return (noise(x, y) * 0.5 + noise(x * 2.03 + 7.1, y * 2.03 + 3.3) * 0.25 + noise(x * 4.1 + 1.7, y * 4.1 + 9.2) * 0.125) / 0.875;
}
```

- [ ] **Step 5: Run the check again.** Expected: `noise ok`.

---

### Task 2: Planet geometry, rim light and shaft helpers (pure)

**Files:**
- Create: `src/lib/planet.ts` (pure exports only; nothing touches `document` at module scope)
- Check: `$CK/planet.check.ts`

**Interfaces:**
- Produces:
  - `interface Geo { R: number; cx: number; cy: number; y: (x: number) => number }` and `geo(W: number, H: number): Geo`
  - `rim(g: Geo, x: number): number` (0..1)
  - `type ShaftCount = 2 | 3 | 4`, `shaftCount(width: number): ShaftCount`
  - `interface Shaft { u: number; L: number; w: number; a: number }`, `shaftConfig(count: ShaftCount, rand: () => number): Shaft[]`
  - `shaftAlpha(x: number, y: number, w: number, h: number, top: number): number` (0..1)
  - constants `SHAFT_TOP = 0.7`, `SHAFT_STRENGTH = 0.7`, `SPRITE_W = 96`, `SPRITE_H = 256`

- [ ] **Step 1: Write `$CK/planet.check.ts`:**

```ts
import assert from "node:assert/strict";
import { geo, rim, shaftCount, shaftConfig, shaftAlpha } from "file:///C:/Projects/webportfolio/reactapp/src/lib/planet.ts";

const g = geo(1000, 800);                                           // arc top is 0.20·H above the bottom, at x = 0.30·W
assert.ok(Math.abs(g.y(300) - 640) < 1e-6);
assert.ok(Math.abs(g.y(150) - g.y(450)) < 1e-6);                    // symmetric about cx
assert.ok(g.y(0) > g.y(300) && g.y(1000) > g.y(300));
for (let x = 0; x <= 1000; x += 5) { const r = rim(g, x); assert.ok(r >= 0 && r <= 1); }
assert.ok(rim(g, 0) > rim(g, 300) && rim(g, 300) > rim(g, 700) && rim(g, 1000) === 0);   // lit from the left

assert.deepEqual([375, 479, 480, 639, 640, 1920].map(shaftCount), [2, 2, 3, 3, 4, 4]);
for (const n of [2, 3, 4] as const) {                               // every count has a config (phone rotation swaps counts)
  const lo = shaftConfig(n, () => 0), hi = shaftConfig(n, () => 1 - 1e-9);
  assert.equal(lo.length, n);
  assert.deepEqual(lo.map((s) => s.u), hi.map((s) => s.u));
  for (const s of lo) assert.deepEqual([s.L, s.w, s.a], [0.34, 0.09, 0.16]);
  for (const s of hi) assert.ok(Math.abs(s.L - 0.8) < 1e-6 && Math.abs(s.w - 0.14) < 1e-6 && Math.abs(s.a - 0.22) < 1e-6);
}
assert.deepEqual(shaftConfig(3, () => 0).map((s) => s.u), [0.14, 0.34, 0.56]);
assert.deepEqual(shaftConfig(4, () => 0).map((s) => s.u), [0.12, 0.28, 0.45, 0.62]);
assert.deepEqual(shaftConfig(2, () => 0).map((s) => s.u), [0.2, 0.5]);

const W = 96, H = 256;                                              // sprite: 0 on the top row, ~1 at the bottom centre, symmetric, 70% wide at the top
for (let x = 0; x < W; x++) assert.equal(shaftAlpha(x, 0, W, H, 0.7), 0);
assert.ok(shaftAlpha(47, H - 1, W, H, 0.7) > 0.99);
for (let y = 1; y < H; y++) { assert.ok(shaftAlpha(47, y, W, H, 0.7) > shaftAlpha(47, y - 1, W, H, 0.7)); assert.equal(shaftAlpha(10, y, W, H, 0.7), shaftAlpha(W - 1 - 10, y, W, H, 0.7)); }
assert.equal(shaftAlpha(9, 64, W, H, 0.7), 0);                      // outside the tapered edge at k = 0.25 (half-width 37.2)
assert.ok(shaftAlpha(12, 64, W, H, 0.7) > 0);
console.log("planet helpers ok");
```

- [ ] **Step 2: Run it and see it fail:** `node --import file:///$CK/register.mjs $CK/planet.check.ts`. Expected: module not found for `planet.ts`.

- [ ] **Step 3: Create `src/lib/planet.ts`** with the interfaces above. Exact formulas:

```ts
export function geo(W: number, H: number): Geo {
  const R = W * 1.55, cx = W * 0.3, cy = H - H * 0.2 + R;
  return { R, cx, cy, y: (x) => cy - Math.sqrt(Math.max(0, R * R - (x - cx) * (x - cx))) };
}
const LD = (() => { const l = Math.hypot(0.953, 0.301); return [-0.953 / l, -0.301 / l]; })();
export function rim(g: Geo, x: number): number {
  const y = g.y(x), d = ((x - g.cx) / g.R) * LD[0] + ((y - g.cy) / g.R) * LD[1];
  return Math.min(1, Math.max(0, d) / 0.5);
}
export function shaftAlpha(x: number, y: number, w: number, h: number, top: number): number {
  const k = y / (h - 1), half = (w / 2) * (top + (1 - top) * k), u = Math.abs(x - (w - 1) / 2) / half;
  return u >= 1 ? 0 : (1 - u * u) ** 2 * k;
}
```

`shaftCount`: `width < 480 ? 2 : width < 640 ? 3 : 4`. `shaftConfig`: positions `{2: [.2,.5], 3: [.14,.34,.56], 4: [.12,.28,.45,.62]}`; per shaft `L = .34 + .46·rand()`, `w = .09 + .05·rand()`, `a = .16 + .06·rand()`.

- [ ] **Step 4: Run the check again.** Expected: `planet helpers ok`. Also re-run `noise.check.ts`.

---

### Task 3: Draw code (`createPlanet`)

**Files:**
- Modify: `src/lib/planet.ts` (add the DOM-dependent part)
- Check: the preview pane, `await import('/src/lib/planet.ts')`

**Interfaces:**
- Consumes: `hash`, `fbm` (Task 1); everything exported by Task 2.
- Produces: `interface Planet { draw(ctx: CanvasRenderingContext2D, W: number, H: number, t: number): void }` and `createPlanet(options?: { rand?: () => number; strength?: number }): Planet`. `rand` defaults to `Math.random` (shaft lengths, widths and alphas drawn once per count and cached); `strength` defaults to `SHAFT_STRENGTH`, and `0` skips the shafts. `draw` expects the dpr transform already on `ctx`, `t` in seconds, clears the canvas first, and returns immediately when `W <= 0 || H <= 0`.

- [ ] **Step 1: Start the dev server** (`preview_start` name `vite-dev`) and write the check as one `javascript_tool` call:

```js
const { createPlanet } = await import('/src/lib/planet.ts');
const fails = [], ok = (c, m) => { if (!c) fails.push(m); };
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d'); };
const sum = (ctx, x, y, w, h) => { const d = ctx.getImageData(x, y, w, h).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i]; return s; };
const frame = (opts) => { const ctx = cv(1280, 800); createPlanet({ rand: () => 0.5, ...opts }).draw(ctx, 1280, 800, 5); return ctx; };
const a = frame({}), b = frame({ strength: 0 });
ok(sum(a, 0, 0, 1280, 1) === 0, 'nothing drawn on the top row');
const px = a.getImageData(384, 798, 1, 1).data; ok(px[3] === 255 && px[0] < 20 && px[1] < 20, 'planet body is opaque and dark');
ok(sum(a, 338, 240, 40, 200) > sum(b, 338, 240, 40, 200) * 1.05, 'shafts add light in their column');
const p = createPlanet(), c3 = cv(375, 812), c4 = cv(700, 500);   // one instance across the 2 -> 4 shaft breakpoint, then zero size
try { p.draw(c3, 375, 812, 6); p.draw(c4, 700, 500, 6); p.draw(c3, 0, 0, 7); } catch (e) { fails.push('draw threw: ' + e.message); }
fails
```

- [ ] **Step 2: Run it and see it fail.** Expected: `createPlanet is not a function`.

- [ ] **Step 3: Implement `createPlanet`** by porting `drawA` from the reference mockup, keeping its draw order (clear, shafts additive, haze additive, planet body, rim line, specks additive) and every constant, with these changes:
  1. `W`, `H` are the canvas size (whole viewport); shaft length is `Hs · S.L · (0.9 + 0.2·fbm(...))` with `Hs = Math.min(H, 0.9 * W)`.
  2. `k = Math.min(1.6, Math.max(0.5, W / 720))` multiplies the haze blob radius, blob x-drift (70), the `fbm * 30` blob lift and the speck x-wobble (60).
  3. Shafts: `shaftCount(W)` and a `Map<ShaftCount, Shaft[]>` cache of `shaftConfig(count, rand)`; alpha `Math.min(0.3, S.a * strength * Math.max(0.35, rim) * (0.6 + 0.8 * fbm(...)))`; skip the loop when `strength <= 0`.
  4. Sprites are built once inside `createPlanet`: `puff` (128×128 radial gradient, silk at stops 0 / 0.35 / 1 with alpha 1 / 0.35 / 0) and `shaft` (`SPRITE_W × SPRITE_H`, `ImageData` colour 230,230,223 with alpha `Math.round(255 * shaftAlpha(x, y, SPRITE_W, SPRITE_H, SHAFT_TOP))`).
  5. No DOM reads in `draw`; time comes only from `t`.

- [ ] **Step 4: Re-run the Step 1 check.** Expected: `[]`.

---

### Task 4: `PlanetLimb` component and mount

**Files:**
- Create: `src/components/PlanetLimb.tsx`
- Modify: `src/App.tsx` (import it; render `<PlanetLimb />` directly after `<BoardBackground />`)

**Interfaces:**
- Consumes: `createPlanet` (Task 3); `useReducedMotion` default export `() => boolean` from `src/lib/useReducedMotion.ts`.
- Produces: `export default function PlanetLimb(): JSX.Element` (no props).

- [ ] **Step 1: Run this check in the pane and see it fail** (`canvas exists`):

```js
const fails = [], ok = (v, m) => { if (!v) fails.push(m); };
const c = document.querySelector('canvas[data-planet]'); ok(c, 'canvas exists');
if (c) {
  const s = getComputedStyle(c), r = c.getBoundingClientRect();
  ok(s.position === 'fixed' && s.zIndex === '-20' && s.pointerEvents === 'none' && c.getAttribute('aria-hidden') === 'true', 'layer styles');
  ok(Math.abs(r.bottom - innerHeight) < 1 && Math.abs(r.height - innerHeight) < 1, 'covers the viewport');
  const sig = () => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let t = 0; for (let i = 3; i < d.length; i += 41) t += d[i]; return t; };
  await new Promise((r) => setTimeout(r, 2500)); ok(getComputedStyle(c).opacity === '1', 'faded in after the idle start');
  const s1 = sig(); await new Promise((r) => setTimeout(r, 3000)); ok(sig() !== s1 && s1 > 0, 'drawn and moving');
  ok(document.documentElement.scrollWidth === innerWidth, 'no horizontal overflow');
}
fails
```

- [ ] **Step 2: Create `PlanetLimb.tsx`.** Markup: `<canvas ref data-planet aria-hidden="true" style={{ height: "100lvh" }} className="pointer-events-none fixed bottom-0 left-0 -z-20 h-screen w-full opacity-0 …" />`, plus `transition-opacity duration-[800ms]` unless reduced motion. Constants `MAX_DPR = 1.5`, `FRAME_MS = 30`, `STILL_T = 20`. Effect with deps `[reducedMotion]`:

```tsx
const planet = createPlanet();
let width = 0, height = 0, frame = 0, last = 0, started = false;
const paint = () => planet.draw(ctx, width, height, reducedMotion ? STILL_T : performance.now() / 1000);
const fit = () => {
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  width = canvas.clientWidth; height = canvas.clientHeight;
  canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
};
const tick = (now: number) => {
  frame = requestAnimationFrame(tick);
  if (now - last < FRAME_MS) return;
  last = now; planet.draw(ctx, width, height, now / 1000);
};
const start = () => { started = true; fit(); paint(); if (!reducedMotion) frame = requestAnimationFrame(tick); canvas.style.opacity = "1"; };
const observer = new ResizeObserver(() => { if (started) { fit(); paint(); } });
observer.observe(canvas);
const hasIdle = "requestIdleCallback" in window;
const handle = hasIdle ? window.requestIdleCallback(start, { timeout: 1500 }) : window.setTimeout(start, 200);
return () => { if (hasIdle) window.cancelIdleCallback(handle); else window.clearTimeout(handle); cancelAnimationFrame(frame); observer.disconnect(); };
```

(Guard `ctx`/`canvas` null at the top of the effect, as `BoardBackground.tsx` does.)

- [ ] **Step 3: Run `pnpm run typecheck`.** Expected: no errors. Run `pnpm run build`. Expected: success and the index JS gzip within 3 KB of 70.65 kB.

- [ ] **Step 4: Re-run the Step 1 check at 1280×800, then with the viewport at 320×640.** Expected: `[]` both times; at 320 wide `shaftCount` gives 2 (look at the screenshot).

- [ ] **Step 5: Frame cap** (pane visible): count draws for 2 s. Expected 50–66.

```js
const c = document.querySelector('canvas[data-planet]'); let n = 0; const orig = CanvasRenderingContext2D.prototype.clearRect;
CanvasRenderingContext2D.prototype.clearRect = function (...a) { if (this.canvas === c) n++; return orig.apply(this, a); };
await new Promise((r) => setTimeout(r, 2000)); CanvasRenderingContext2D.prototype.clearRect = orig; n
```

- [ ] **Step 6: Reduced-motion code check:** read the effect and confirm that with `reducedMotion` true no `requestAnimationFrame` is ever registered (`start` and the resize path only call `paint`), and that flipping the value re-runs the effect (cleanup cancels the frame, the new run restarts the loop). The live flip is a user-side check.

---

### Task 5: Verify against the spec

**Files:** none (temporary: `.claude/launch.json` gets a `vite-preview` entry for Step 4 and is restored afterwards).

- [ ] **Step 1: Look.** Screenshots at 1280×800, 375×812 and 1920×1080 (pane `resize_window`). Expected: planet edge lit from the left, haze, specks, 4 / 2 / 4 faint columns, nothing cut off at the top, same look as the mockup. Show them to Denes.
- [ ] **Step 2: Draw time** (pane visible; skip and say so if the pane is hidden). Expected `meanMs` under 1.5 at 1280×800:

```js
const orig = window.requestAnimationFrame, ms = [];
window.requestAnimationFrame = (cb) => orig((t) => { const a = performance.now(); cb(t); const d = performance.now() - a; if (d > 0.2) ms.push(d); });
await new Promise((r) => setTimeout(r, 6000)); window.requestAnimationFrame = orig;
({ draws: ms.length, meanMs: +(ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(2) })
```

- [ ] **Step 3: Scroll cost.** Same 5 × 2 s scroll test as for the grain, alternating the layer on and off (`canvas.style.display = 'none'` for off). Expected: p95 frame interval equal within noise.
- [ ] **Step 4: Load.** Build twice and run Lighthouse mobile 3× each against `vite preview` on port 4173 (temporary `vite-preview` launch entry): once with `<PlanetLimb />` commented out of `App.tsx`, once with it. Summaries with `node $S/sum.js` (the script in the scratchpad). Expected: median LCP no worse than run-to-run noise (about ±0.3 s). Restore `App.tsx` and `.claude/launch.json` afterwards.
- [ ] **Step 5: Contrast** (page scrolled to the bottom: `window.scrollTo({ top: 1e6, behavior: 'instant' })`). Expected: both values at least 4.5.

```js
const c = document.querySelector('canvas[data-planet]'), x = c.getContext('2d'), dpr = c.width / c.clientWidth;
const lin = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const text = L(154, 156, 149), base = [32, 35, 36];                    // #9A9C95 over the brightest page background #202324
[...document.querySelectorAll('footer, #contact > p:last-of-type')].map((el) => { const r = el.getBoundingClientRect(); let min = 99;
  for (let i = 0; i <= 20; i++) for (let j = 0; j <= 4; j++) { const [R, G, B, A] = x.getImageData(Math.round((r.left + r.width * i / 20) * dpr), Math.round((r.top + r.height * j / 4) * dpr), 1, 1).data, a = A / 255;
    min = Math.min(min, (text + 0.05) / (L(R * a + base[0] * (1 - a), G * a + base[1] * (1 - a), B * a + base[2] * (1 - a)) + 0.05)); }
  return +min.toFixed(2); })
```

- [ ] **Step 6: Wrap up.** Stop the dev and preview servers, confirm `git status` shows only the intended changes (`src/index.css` grain, `src/lib/noise.ts`, `src/lib/planet.ts`, `src/components/PlanetLimb.tsx`, `src/App.tsx`, the spec and this plan), and report what was not measured (reduced-motion flip, real phones, any step skipped because the pane was hidden).
