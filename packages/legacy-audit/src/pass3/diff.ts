import sharp from "sharp";

export const TILE = 16;
/** A tile counts toward `area` when its mean difference exceeds this. */
export const TILE_FLOOR = 0.05;
/** A pixel matches its best counterpart within this many pixels. */
export const SHIFT = 2;

export type DiffStats = {
  /** Largest mean per-pixel difference over any TILE×TILE tile, 0–1. */
  score: number;
  /** Share of tiles whose mean difference exceeds TILE_FLOOR. */
  area: number;
};

/**
 * Largest RGB channel difference between pixel i of `a` and the closest pixel
 * of `b` within SHIFT, 0–1.
 */
const nearest = (
  a: Uint8Array,
  b: Uint8Array,
  width: number,
  height: number,
  channels: number,
  x: number,
  y: number,
) => {
  const i = (y * width + x) * channels;
  let best = 255;
  for (let dy = -SHIFT; dy <= SHIFT && best > 0; dy += 1) {
    const yy = y + dy;
    if (yy < 0 || yy >= height) continue;
    for (let dx = -SHIFT; dx <= SHIFT && best > 0; dx += 1) {
      const xx = x + dx;
      if (xx < 0 || xx >= width) continue;
      const j = (yy * width + xx) * channels;
      const d = Math.max(
        Math.abs(a[i] - b[j]),
        Math.abs(a[i + 1] - b[j + 1]),
        Math.abs(a[i + 2] - b[j + 2]),
      );
      if (d < best) best = d;
    }
  }
  return best / 255;
};

/**
 * Per-pixel difference tolerates shifts of up to SHIFT pixels in either
 * direction, so labels and lines rasterized a pixel apart match while a
 * missing or extra mark does not. Scoring the worst tile rather than the share
 * of changed pixels keeps a missing gridline or label visible in a large image.
 */
export const diffPixels = (
  a: Uint8Array,
  b: Uint8Array,
  width: number,
  height: number,
  channels: number,
): DiffStats & { delta: Float32Array } => {
  const delta = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      delta[y * width + x] = Math.max(
        nearest(a, b, width, height, channels, x, y),
        nearest(b, a, width, height, channels, x, y),
      );
    }
  }
  let score = 0;
  let over = 0;
  let tiles = 0;
  for (let ty = 0; ty < height; ty += TILE) {
    for (let tx = 0; tx < width; tx += TILE) {
      let sum = 0;
      let n = 0;
      for (let y = ty; y < Math.min(ty + TILE, height); y += 1) {
        for (let x = tx; x < Math.min(tx + TILE, width); x += 1) {
          sum += delta[y * width + x];
          n += 1;
        }
      }
      const mean = sum / n;
      score = Math.max(score, mean);
      if (mean > TILE_FLOOR) over += 1;
      tiles += 1;
    }
  }
  return { delta, score, area: over / tiles };
};

/** `base` dimmed to grey, with the difference painted red over it. */
const heatmapPng = async (
  base: Buffer,
  delta: Float32Array,
  width: number,
  height: number,
) => {
  const grey = await sharp(base)
    .removeAlpha()
    .toColourspace("b-w")
    .raw()
    .toBuffer();
  const out = Buffer.alloc(width * height * 3);
  for (let i = 0; i < width * height; i += 1) {
    const g = 0.35 * grey[i] + 160;
    const alpha = Math.min(1, delta[i] * 4);
    out[i * 3] = Math.round(g * (1 - alpha) + 255 * alpha);
    out[i * 3 + 1] = Math.round(g * (1 - alpha));
    out[i * 3 + 2] = Math.round(g * (1 - alpha));
  }
  return sharp(out, { raw: { width, height, channels: 3 } })
    .png()
    .toBuffer();
};

const raw = (png: Buffer) =>
  sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });

/** Compares two screenshots. Images of different sizes score 1. */
export const diffImages = async (
  a: Buffer,
  b: Buffer,
  { heatmap = false } = {},
): Promise<DiffStats & { heatmap?: Buffer }> => {
  const [ra, rb] = await Promise.all([raw(a), raw(b)]);
  const { width, height, channels } = ra.info;
  if (width !== rb.info.width || height !== rb.info.height) {
    return { score: 1, area: 1 };
  }
  const stats = diffPixels(ra.data, rb.data, width, height, channels);
  if (!heatmap) return { score: stats.score, area: stats.area };
  return {
    score: stats.score,
    area: stats.area,
    heatmap: await heatmapPng(b, stats.delta, width, height),
  };
};
