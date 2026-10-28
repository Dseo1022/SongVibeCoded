import { memo, useEffect, useRef } from "react";

// people who've asked their system for less motion get a still sky
const reducedMotion =
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const randomBetween = (min, max) => min + Math.random() * (max - min);
const randomItem = (items) => items[Math.floor(Math.random() * items.length)];

// one full turn of the sky
const SPIN_SECONDS = 900;

// extra room around the screen so the turning, shifting sky never shows an edge
const SKY_MARGIN = 120;

// sharper than this costs a lot more to draw for little visible gain
const MAX_PIXEL_RATIO = 2;

// far stars sit still; nearer ones twinkle and shift more with the
// mouse. depth = how many px a layer moves at the edge of the screen
const LAYERS = [
  { count: 300, minSize: 0.4, maxSize: 1.2, depth: 6 },
  { count: 150, minSize: 0.8, maxSize: 2.2, depth: 14, twinkle: true },
  { count: 45, minSize: 1.8, maxSize: 3.6, depth: 30, twinkle: true }
];

// soft clouds of the album's colors, behind the stars
const NEBULAE = [
  { color: 2, top: "18%", left: "14%", width: 950, height: 650, opacity: 0.2, drift: "nebula-drift-a 80s" },
  { color: 3, top: "74%", left: "82%", width: 1050, height: 750, opacity: 0.17, drift: "nebula-drift-b 95s" },
  { color: 1, top: "62%", left: "22%", width: 750, height: 550, opacity: 0.13, drift: "nebula-drift-b 110s" }
];
const NEBULA_DEPTH = 3;

// a bell-shaped fade (roughly a Gaussian), so a cloud has no visible edge
// or rings. [position %, strength %]
const NEBULA_FALLOFF = [
  [0, 100], [10, 92], [20, 74], [30, 54], [40, 36], [50, 22],
  [60, 12], [70, 6], [80, 2.5], [90, 0.8], [100, 0]
];

const nebulaGradient = (color) =>
  `radial-gradient(closest-side, ${NEBULA_FALLOFF.map(
    ([at, strength]) =>
      `color-mix(in srgb, var(--star-${color}) ${strength}%, transparent) ${at}%`
  ).join(", ")})`;

// how much the parallax eases toward the mouse each frame
const PARALLAX_EASE = 0.06;

// a shooting star every few seconds, at random
const SHOOTING_MIN_MS = 3000;
const SHOOTING_MAX_MS = 11000;

// how long the stars take to change to a new album's colors
const COLOR_FADE_MS = 1200;

// twinkle shapes as [time 0-1, brightness, size] keyframes: slow shimmer,
// a quick flash after a long rest, or a double flicker
const TWINKLES = [
  {
    minS: 4,
    maxS: 16,
    // there and back, like the old CSS `alternate`
    keys: [[0, 0.15, 0.8], [0.25, 1, 1.45], [0.5, 0.2, 0.9], [0.75, 1, 1.45], [1, 0.15, 0.8]]
  },
  {
    minS: 4,
    maxS: 12,
    keys: [[0, 0.15, 0.8], [0.8, 0.15, 0.8], [0.86, 1, 1.5], [1, 0.15, 0.8]]
  },
  {
    minS: 5,
    maxS: 14,
    keys: [[0, 0.2, 0.85], [0.7, 0.2, 0.85], [0.74, 0.9, 1.3], [0.78, 0.3, 0.95], [0.83, 1, 1.4], [1, 0.2, 0.85]]
  }
];

const smoothstep = (t) => t * t * (3 - 2 * t);

// brightness and size of a twinkle at `phase` (0-1)
function twinkleAt(keys, phase) {
  for (let i = 1; i < keys.length; i++) {
    const [t1, a1, s1] = keys[i];
    if (phase > t1) continue;

    const [t0, a0, s0] = keys[i - 1];
    const k = smoothstep((phase - t0) / (t1 - t0 || 1));
    return [a0 + (a1 - a0) * k, s0 + (s1 - s0) * k];
  }

  const last = keys[keys.length - 1];
  return [last[1], last[2]];
}

// about 4 in 10 stars stay white (tint 0), the rest take an album color
const randomTint = () => (Math.random() < 0.4 ? 0 : randomItem([1, 2, 3]));

// positions are -0.5 to 0.5 across the sky, scaled to the screen when drawn
const layers = LAYERS.map((layer) =>
  [...Array(layer.count)].map(() => {
    const twinkle = layer.twinkle ? randomItem(TWINKLES) : null;

    return {
      x: Math.random() - 0.5,
      y: Math.random() - 0.5,
      size: randomBetween(layer.minSize, layer.maxSize),
      opacity: randomBetween(0.2, 0.9),
      tint: randomTint(),
      twinkle: twinkle?.keys,
      period: twinkle ? randomBetween(twinkle.minS, twinkle.maxS) * 1000 : 0,
      // each star starts partway through its cycle, so they never fall into step
      offset: Math.random()
    };
  })
);

const parseRgb = (rgb) => rgb.split(",").map(Number);

// album colors mixed with white so they still read as stars
const starRgb = (rgb) => rgb.map((c) => Math.round(c * 0.6 + 255 * 0.4));

function launchShootingStar(now, width, height) {
  const slope = randomBetween(15, 40) * (Math.PI / 180);

  return {
    start: now,
    duration: randomBetween(700, 1200),
    x: randomBetween(0.1, 0.9) * width,
    y: randomBetween(0, 0.5) * height,
    // pointing down and to the right, or down and to the left
    angle: Math.random() < 0.5 ? slope : Math.PI - slope,
    length: randomBetween(90, 180),
    travel: randomBetween(300, 600),
    tint: randomItem([1, 2, 3])
  };
}

const easeOut = (t) => 1 - (1 - t) * (1 - t);

// the background: nebulae, three layers of stars, and shooting stars.
// stars are drawn on one canvas, which is far cheaper than hundreds of
// animated elements. palette = the album's colors as ["r,g,b", ...]
function Sky({ palette, paused }) {
  const canvasRef = useRef(null);
  const nebulaRef = useRef(null);

  // shared with the draw loop without restarting it
  const colors = useRef(null);
  const pausedRef = useRef(paused);
  const resume = useRef(null);

  // start a fade to the new album's colors
  useEffect(() => {
    const target = palette.map(parseRgb);

    if (!colors.current) {
      colors.current = { from: target, to: target, start: 0 };
      return;
    }

    // fade from wherever the colors are right now
    colors.current = {
      from: colors.current.now ?? colors.current.to,
      to: target,
      start: performance.now()
    };
    resume.current?.();
  }, [palette]);

  useEffect(() => {
    pausedRef.current = paused;
    if (!paused) resume.current?.();
  }, [paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    let width = 0;
    let height = 0;
    let skySize = 0;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      skySize = Math.hypot(width, height) + SKY_MARGIN;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const target = { x: 0, y: 0 };
    const parallax = { x: 0, y: 0 };
    let shooting = [];
    let nextShootingAt = performance.now() + randomBetween(SHOOTING_MIN_MS, SHOOTING_MAX_MS);
    let frame = null;
    let lastNebulaKey = "";


    // the 4 star colors for this frame: white, then the album's 3
    const frameColors = (now) => {
      const fade = colors.current;
      const t = Math.min(1, (now - fade.start) / COLOR_FADE_MS);
      const k = smoothstep(t);

      fade.now = fade.to.map((to, i) =>
        to.map((c, j) => fade.from[i][j] + (c - fade.from[i][j]) * k)
      );

      return {
        rgb: [[255, 255, 255], ...fade.now.map(starRgb)],
        raw: fade.now
      };
    };

    const draw = (now) => {
      const { rgb, raw } = frameColors(now);
      const fills = rgb.map(([r, g, b]) => `rgb(${r},${g},${b})`);


      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();

      // nebula colors follow the stars, only touched when they change
      const nebulaColors = raw.map((c) => `rgb(${c.map(Math.round).join(",")})`);
      const nebulaKey = nebulaColors.join();
      if (nebulaKey !== lastNebulaKey) {
        nebulaColors.forEach((color, i) => {
          nebulaRef.current.style.setProperty(`--star-${i + 1}`, color);
        });
        lastNebulaKey = nebulaKey;
      }

      const angle = reducedMotion
        ? 0
        : ((now / 1000) % SPIN_SECONDS) / SPIN_SECONDS * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      LAYERS.forEach((layer, li) => {
        const cx = width / 2 + parallax.x * layer.depth;
        const cy = height / 2 + parallax.y * layer.depth;

        for (const star of layers[li]) {
          // turn the sky around the middle of the screen
          const sx = star.x * skySize;
          const sy = star.y * skySize;
          const x = cx + sx * cos - sy * sin;
          const y = cy + sx * sin + sy * cos;

          // off screen, skip it
          if (x < -10 || y < -10 || x > width + 10 || y > height + 10) continue;

          let alpha = star.opacity;
          let size = star.size;

          if (star.twinkle) {
            const phase = reducedMotion ? 0.3 : (now / star.period + star.offset) % 1;
            const [brightness, scale] = twinkleAt(star.twinkle, phase);
            alpha = brightness;
            size *= scale;
          }

          ctx.fillStyle = fills[star.tint];
          ctx.globalAlpha = alpha;

          // tiny stars are just dots; squares are much cheaper than circles
          if (size < 1.3) {
            ctx.fillRect(x - size / 2, y - size / 2, size, size);
          } else {
            ctx.beginPath();
            ctx.arc(x, y, size / 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });

      // shooting stars
      if (!reducedMotion && now >= nextShootingAt) {
        shooting.push(launchShootingStar(now, width, height));
        nextShootingAt = now + randomBetween(SHOOTING_MIN_MS, SHOOTING_MAX_MS);
      }

      shooting = shooting.filter((streak) => now - streak.start < streak.duration);

      for (const streak of shooting) {
        const t = (now - streak.start) / streak.duration;
        const moved = streak.travel * easeOut(t);
        // fade in fast, then out
        const alpha = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;

        const dx = Math.cos(streak.angle);
        const dy = Math.sin(streak.angle);
        const headX = streak.x + dx * (moved + streak.length);
        const headY = streak.y + dy * (moved + streak.length);
        const tailX = streak.x + dx * moved;
        const tailY = streak.y + dy * moved;

        const [r, g, b] = rgb[streak.tint];
        const gradient = ctx.createLinearGradient(tailX, tailY, headX, headY);
        gradient.addColorStop(0, `rgba(${r},${g},${b},0)`);
        gradient.addColorStop(0.6, `rgba(${r},${g},${b},0.8)`);
        gradient.addColorStop(1, "white");

        ctx.globalAlpha = alpha;
        ctx.strokeStyle = gradient;
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(headX, headY);
        ctx.stroke();
      }

      ctx.globalAlpha = 1;
    };

    const loop = (now) => {
      parallax.x += (target.x - parallax.x) * PARALLAX_EASE;
      parallax.y += (target.y - parallax.y) * PARALLAX_EASE;

      nebulaRef.current.style.transform =
        `translate3d(${parallax.x * NEBULA_DEPTH}px, ${parallax.y * NEBULA_DEPTH}px, 0)`;

      draw(now);

      // a still sky only needs redrawing when its colors change
      const still = reducedMotion && now - colors.current.start > COLOR_FADE_MS;

      frame = pausedRef.current || still ? null : requestAnimationFrame(loop);
    };

    const start = () => {
      frame ??= requestAnimationFrame(loop);
    };
    resume.current = start;

    const onResize = () => {
      resize();
      // with the loop stopped, draw once so the sky isn't left blank
      if (!frame) draw(performance.now());
    };

    const onMove = (e) => {
      if (reducedMotion) return;
      // -1 to 1 from the middle; the sky moves the other way, like looking around
      target.x = -(e.clientX / window.innerWidth - 0.5) * 2;
      target.y = -(e.clientY / window.innerHeight - 0.5) * 2;
    };

    resize();
    draw(performance.now());
    if (!pausedRef.current) start();

    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onMove);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(frame);
      resume.current = null;
    };
  }, []);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        pointerEvents: "none",
        // behind everything else on the page
        zIndex: -1
      }}
    >
      <div ref={nebulaRef} style={{ position: "absolute", inset: -40 }}>
        {NEBULAE.map((cloud, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              top: cloud.top,
              left: cloud.left,
              width: cloud.width,
              height: cloud.height,
              marginLeft: -cloud.width / 2,
              marginTop: -cloud.height / 2,
              opacity: cloud.opacity,
              // a soft gradient instead of a blur filter, so drifting stays
              // cheap; it fades to nothing right at the cloud's edge
              background: nebulaGradient(cloud.color),
              willChange: "transform",
              animation: reducedMotion
                ? undefined
                : `${cloud.drift} ease-in-out infinite alternate`
            }}
          />
        ))}
      </div>

      <canvas
        ref={canvasRef}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      />
    </div>
  );
}

export default memo(Sky);
