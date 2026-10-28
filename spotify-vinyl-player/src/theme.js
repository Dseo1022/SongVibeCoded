// the page's accent color lives in the --accent CSS variable (set from the
// album art in App), so everything changes color together and fades smoothly

// accent at some opacity, 0 to 1
export const accent = (alpha = 1) =>
  alpha === 1
    ? "var(--accent)"
    : `color-mix(in srgb, var(--accent) ${alpha * 100}%, transparent)`;

// accent mixed with white, 0 = pure accent, 1 = white
export const accentLight = (amount) =>
  `color-mix(in srgb, var(--accent) ${(1 - amount) * 100}%, white)`;

// accent mixed with black, 0 = pure accent, 1 = black
export const accentDark = (amount) =>
  `color-mix(in srgb, var(--accent) ${(1 - amount) * 100}%, black)`;
