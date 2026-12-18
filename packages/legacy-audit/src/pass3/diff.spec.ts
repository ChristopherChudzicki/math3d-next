import { describe, expect, it } from "vitest";
import { diffPixels, SHIFT, TILE } from "./diff.ts";

const SIZE = 64;

/** A white SIZE×SIZE RGB image with a black vertical line at column x. */
const withLine = (x: number | null) => {
  const pixels = new Uint8Array(SIZE * SIZE * 3).fill(255);
  if (x !== null) {
    for (let y = 0; y < SIZE; y += 1)
      pixels.fill(0, (y * SIZE + x) * 3, (y * SIZE + x) * 3 + 3);
  }
  return pixels;
};

const diff = (a: Uint8Array, b: Uint8Array) => diffPixels(a, b, SIZE, SIZE, 3);

describe("diffPixels", () => {
  it("scores identical images 0", () => {
    expect(diff(withLine(10), withLine(10))).toMatchObject({
      score: 0,
      area: 0,
    });
  });

  it("matches a line shifted by up to SHIFT pixels", () => {
    expect(diff(withLine(10), withLine(10 + SHIFT)).score).toBe(0);
    expect(diff(withLine(10), withLine(10 + SHIFT + 1)).score).toBeGreaterThan(
      0,
    );
  });

  it("scores a missing line by its tile, not the whole image", () => {
    const { score, area } = diff(withLine(10), withLine(null));
    expect(score).toBeCloseTo(1 / TILE);
    expect(area).toBeCloseTo(1 / (SIZE / TILE));
    expect(diff(withLine(null), withLine(10)).score).toBeCloseTo(1 / TILE);
  });
});
