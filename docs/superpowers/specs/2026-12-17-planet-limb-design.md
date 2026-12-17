# Planet limb — design spec

Date: 2026-12-17
Builds on: the dark PCB theme, the diagonal body gradient and the bottom-left film grain (`body::before` in `src/index.css`).

## Brief

- A dark planet edge across the bottom of the screen, lit from the bottom-left like the page. A soft gas haze churns along the curve and a few specks drift up. Inspired by a black-and-white NASA photo of a plume backlit at a moon's limb.
- Intensity: subtle and calm. Content stays the focus.
- Chosen by Denes from three live mockups: look A ("Limb glow"). B (noise-waved strings) and C (pixel-dithered plume) were not chosen.
- Added by Denes after picking A: 2–4 faint light shafts (pillars) behind the glow, same silk colour, shaped as columns with only a slight narrowing toward the top, random lengths, moving. Mocked up live; Denes's own mockup settings are the defaults (strength 0.7, 4 shafts) and the top is 70% of the base width (the mockup's Top width slider default; Denes can name another number).

Success:

- Matches mockup A at 1280×800, 375×812 and 1920×1080.
- Scroll frame time with the layer on is within noise of off (same 5 × 2 s test used for the grain).
- Shafts: 2–4 faint pillars, visible when looked for and not when glancing; they add no measurable draw time (mockup: A 0.46–0.81 ms, A + shafts 0.46–0.68 ms at 1280×520, DPR 1.5; 0.36–0.45 ms at 375×530).
- Mean draw time under 1.5 ms per frame at 1280×800, measured in-page over 300 frames. Mockup A measured 0.85 ms every frame and 1.1 ms at 30 fps (1280×520, DPR 1.5), with 120 Hz frame pacing unchanged.
- Load: LCP untouched (the layer draws in the mount effect, after first paint). Lighthouse mobile, median of 3 runs, shows no LCP regression beyond run-to-run noise (current median 1.64 s).
- JS grows by at most 3 KB gzipped; no new dependency, request or image.
- Dim text (`#9A9C95`) over the brightest haze keeps contrast of at least 4.5:1 (sample the canvas behind the footer and the contact hint).
- Reduced motion: one still frame, no animation loop. Hidden tab: no drawing (the browser pauses rAF).

## Goals, non-goals, anti-goals

- Goals: the look above; cohesive with grain and gradient; no measurable cost to scroll, load or layout.
- Non-goals: strings or plume jets (B), pixel or dither rendering (C), pointer interaction, colour tint, page-end placement, WebGL, new dependencies, any change to the grain or body gradient.
- Anti-goals: a heavier-feeling page (scroll jank, battery drain), reduced text legibility, a bright or busy corner, layout shift, a new network request.
- Known exception: unlike the motion phase ("idle page, no loop"), this is an ambient background, so its loop runs whenever the tab is visible.

## Approaches (picked: 1)

1. Canvas 2D, fixed layer. Exactly A, no dependency, about 2 KB. Cost: continuous drawing, capped (30 fps, DPR at most 1.5).
2. CSS only (gradients plus a noise image drifting under `transform`). Cheapest, but the haze cannot churn along the curve or wobble per speck, so it is not A.
3. WebGL shader. Truest noise, but adds GL setup, a fallback and battery cost for no visible gain at this softness.

## Design

Files: new `src/components/PlanetLimb.tsx`; new `src/lib/noise.ts` (hash, value noise, 3-octave fbm); one mount line in `src/App.tsx` after `BoardBackground`.

Layer:

- One `<canvas>`: `aria-hidden`, `pointer-events: none`, `position: fixed`, `left/right/bottom: 0`, height `100lvh` (fallback `100vh`), `z-index: -20` so the grain (`body::before`, z-index -1) paints over the haze. Transparent, so the body gradient shows through.
- Sized from CSS units, not `innerHeight`, so mobile URL-bar changes do not resize it. Backing store = CSS size × `min(devicePixelRatio, 1.5)`, resized through `ResizeObserver`.
- The canvas is the whole viewport (`W` × `H`); proportions are relative to it, so the look holds at any size.

Look (parameters from mockup A):

- Planet: circle of radius `1.55·W`, centre x `0.30·W`, top edge `0.20·H` above the canvas bottom. Body fill: opaque vertical gradient `#0c0d0e` to `#030404`.
- Light from the left: `rim(x) = clamp(max(0, n·L) / 0.5, 0, 1)`, `n` the outward normal at the limb point, `L = normalize(-0.953, -0.301)`. Rim line: 1.6 px tall segments every 2 px, `rgba(236,236,230, 0.7·rim²)`.
- Light shafts (the layer behind the haze): count by canvas width: 2 below 480 px, 3 from 480 to 639 px, 4 from 640 px up (my call; Denes picked 4 at about 670 px in the mockup). Base positions as fractions of the width: 2 → .2, .5; 3 → .14, .34, .56; 4 → .12, .28, .45, .62, each drifting ±2.5% of the width (fbm, 0.03 per second).
  - Each shaft: length random per page load, 34–80% of `Hs = min(H, 0.9·W)` (breathes ±10%; `Hs` keeps portrait phones to columns, not thin beams); base width 9–14% of the canvas width (breathes ±10%), narrowing only to 70% of that at the top (a column with a slight taper); leans with the planet's curve (0.9 × the surface normal's x) plus a noise sway of ±0.11 rad (0.05 per second).
  - Look: one pre-rendered 96×256 sprite (silk `rgb(230,230,223)`, soft edge `(1 − u²)²`, alpha fading linearly from 1 at the base to 0 at the top), generated once at start. Per frame each shaft is one rotated, scaled `drawImage`, additive, with alpha `min(0.3, a·strength·max(0.35, rim)·(0.6 + 0.8·n))`, `a` 0.16–0.22 per shaft, `n` = fbm shimmer (0.07 per second). Base sits 6 px under the limb edge so the planet body hides it.
  - Drawn first (lowest) so the haze, planet body, rim and specks paint over it. One `strength` constant (0.7, Denes's mockup pick) is the faintness dial.
- Haze: 30 soft blobs along the limb, from one pre-rendered radial sprite (silk 1.0 at centre, 0.35 at 35%, 0 at edge), drawn additive (`lighter`) before the body so the limb edge stays crisp. Each: radius `(46 + 54·h + 30·n)·k` px (`k = clamp(W / 720, 0.5, 1.6)`; blob drift, lift and speck wobble scale by `k` too), centre drifting with noise (fbm time scale 0.04–0.06 per second), alpha `min(0.22, (0.02 + 0.11·rim)·(0.55 + 0.9·n))`.
- Specks: 90, additive, 0.6–1.8 px squares, each rising along a noise-wobbled path over 16–40 s, alpha `sin(π·p)·0.55·(0.25 + 0.75·rim)`.
- Colour: silk only (`rgb(230,230,223)` and `rgb(236,236,230)`). No gold, no red.

Loop:

- Starts immediately: drawn in the mount effect (after React's first paint) at full opacity, with no idle wait and no fade (Denes asked for it to appear at once; supersedes the earlier idle-start and fade-in).
- `requestAnimationFrame`, drawing at most every 33 ms (30 fps); time comes from the rAF timestamp.
- Under `prefers-reduced-motion: reduce` (`useReducedMotion`): draw one still frame at a fixed time and redraw only on resize.
- Cleanup cancels the frame and disconnects the observer.

## Left to the builder

- Blob and speck seeds; porting mockup A's draw code (with the shafts) into `PlanetLimb.tsx`; the mockup is `planet-shafts-v4.html` in the brainstorm session folder.
- Mobile tuning if the 375 px arc looks too steep (keep the look; adjust radius or top).
- Dropping DPR to 1 if the draw-time gate fails.

## Process

- Stays uncommitted on master; Denes commits manually.

## Refinements made while planning (2026-12-17)

- The canvas covers the whole viewport, not the bottom 65%: every mockup proportion carries over unchanged and 80%-tall shafts fit. Cost is a larger transparent canvas; the draw-time gate still applies.
- Haze and speck sizes scale with width (`k`); shaft length basis is `Hs`. Both keep the approved look at sizes other than the mockup's (about 700 px wide).
