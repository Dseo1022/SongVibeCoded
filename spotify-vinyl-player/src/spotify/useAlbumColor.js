import { useEffect, useState } from "react";

// used before the first album loads and for black-and-white covers
export const DEFAULT_COLOR = "124,58,237";

// purple, plus a blue and a pink so the default sky isn't one flat color
export const DEFAULT_PALETTE = [DEFAULT_COLOR, "79,70,229", "192,38,211"];

// small is plenty for picking a color, and fast
const SAMPLE_SIZE = 32;

// 24 hue buckets of 15 degrees each
const HUE_BUCKETS = 24;

// below this the cover has no real color to pick
const MIN_COLOR_WEIGHT = 0.02;

// how many colors make up a cover's palette
const PALETTE_SIZE = 3;

// palette colors closer than this many buckets (15 degrees each) count as
// the same color
const MIN_BUCKET_GAP = 2;

// so we never sample the same cover twice
const cache = new Map();

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  if (max === min) return [0, 0, l];

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;

  return [h * 60, s, l];
}

function hslToRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) =>
    l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));

  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255));
}

// brightened so it glows on black
function glowColor(bucket) {
  const [h, s, l] = rgbToHsl(
    bucket.r / bucket.weight,
    bucket.g / bucket.weight,
    bucket.b / bucket.weight
  );

  return hslToRgb(
    h,
    Math.max(s, 0.6),
    Math.min(0.65, Math.max(0.5, l))
  ).join(",");
}

// the cover's most common vivid hues, most common first. Covers with fewer
// distinct colors repeat their main one, so there are always PALETTE_SIZE
function pickPalette(pixels) {
  const buckets = [...Array(HUE_BUCKETS)].map((_, index) => ({
    index,
    weight: 0,
    r: 0,
    g: 0,
    b: 0
  }));

  let total = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b, alpha] = pixels.slice(i, i + 4);
    if (alpha < 128) continue;

    const [h, s, l] = rgbToHsl(r, g, b);

    // favor saturated mid-tones over greys, near-blacks and near-whites
    const weight = s * (1 - Math.abs(l - 0.5) * 2);
    total += 1;
    if (weight <= 0) continue;

    const bucket =
      buckets[Math.floor(h / (360 / HUE_BUCKETS)) % HUE_BUCKETS];
    bucket.weight += weight;
    bucket.r += r * weight;
    bucket.g += g * weight;
    bucket.b += b * weight;
  }

  // distance around the color wheel, in buckets
  const gap = (a, b) => {
    const d = Math.abs(a.index - b.index);
    return Math.min(d, HUE_BUCKETS - d);
  };

  const picked = [];
  for (const bucket of [...buckets].sort((a, b) => b.weight - a.weight)) {
    if (picked.length === PALETTE_SIZE) break;
    if (!total || bucket.weight / total < MIN_COLOR_WEIGHT) break;
    if (picked.some((other) => gap(bucket, other) < MIN_BUCKET_GAP)) continue;
    picked.push(bucket);
  }

  // black-and-white covers get the default sky
  if (!picked.length) return DEFAULT_PALETTE;

  const colors = picked.map(glowColor);
  while (colors.length < PALETTE_SIZE) colors.push(colors[0]);
  return colors;
}

function loadPalette(url) {
  return new Promise((resolve) => {
    const img = new Image();

    // Spotify's image server allows this, otherwise the canvas can't be read
    img.crossOrigin = "anonymous";

    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = SAMPLE_SIZE;
        canvas.height = SAMPLE_SIZE;

        const context = canvas.getContext("2d", {
          willReadFrequently: true
        });
        context.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);

        resolve(
          pickPalette(
            context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data
          )
        );
      } catch {
        resolve(DEFAULT_PALETTE);
      }
    };

    img.onerror = () => resolve(DEFAULT_PALETTE);
    img.src = url;
  });
}

export function getAlbumPalette(url) {
  if (!cache.has(url)) cache.set(url, loadPalette(url));
  return cache.get(url);
}

export const getAlbumColor = (url) =>
  getAlbumPalette(url).then((palette) => palette[0]);

// "r,g,b" for the cover; keeps the last color while the next one loads,
// starting from `initial` (pass null to know when nothing has loaded yet)
export default function useAlbumColor(url, initial = DEFAULT_COLOR) {
  const [color, setColor] = useState(initial);

  useEffect(() => {
    if (!url) return;

    let cancelled = false;

    getAlbumColor(url).then((next) => {
      if (!cancelled) setColor(next);
    });

    return () => {
      cancelled = true;
    };
  }, [url]);

  return color;
}

// ["r,g,b", ...] the cover's main colors, most common first
export function useAlbumPalette(url) {
  const [palette, setPalette] = useState(DEFAULT_PALETTE);

  useEffect(() => {
    if (!url) return;

    let cancelled = false;

    getAlbumPalette(url).then((next) => {
      if (!cancelled) setPalette(next);
    });

    return () => {
      cancelled = true;
    };
  }, [url]);

  return palette;
}
