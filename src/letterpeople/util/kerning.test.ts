import { describe, expect, it } from "vitest";
import { letterRenderers } from "../letters/registry";
import { kernUnits } from "./kerning";

const chars = Object.keys(letterRenderers);
const kern = (pair: string, options = {}) => kernUnits(pair[0], pair[1], options);

describe("kernUnits", () => {
  it("only closes gaps, and half a kern never uses up a letter's padding, for every pair", () => {
    for (const lineWidth of [20, 22]) {
      const padding = 4 + lineWidth / 2;
      for (const a of chars) {
        for (const b of chars) {
          const k = kernUnits(a, b, { lineWidth });
          expect(k <= 0 && -k / 2 < padding, `${a}${b} at ${lineWidth}: ${k}`).toBe(true);
        }
      }
    }
  });

  it("leaves pairs alone that are already as close as two stems", () => {
    for (const pair of ["nn", "oo", "rn", "cl", "ra", "qu"]) {
      expect(kern(pair), pair).toBeCloseTo(0, 5);
    }
  });

  it("closes loose pairs, measuring diagonally as well as straight across", () => {
    expect(kern("th")).toBeCloseTo(-7, 1);
    // i's dot and t's crossbar are at different heights: the same-row gap (41)
    // would allow 13
    expect(kern("it")).toBeGreaterThan(-12);
    expect(kern("it")).toBeLessThan(-8);
    expect(kern("fa")).toBeCloseTo(-25.5, 1);
    expect(kern("AV")).toBe(-26); // capped
  });

  it("tightens evenly when the target gap shrinks", () => {
    expect(kern("nn", { targetGap: 24 })).toBeCloseTo(-4, 5);
    expect(kern("th", { targetGap: 24 })).toBeCloseTo(-11, 1);
  });

  it("does nothing for characters without a renderer", () => {
    expect(kern("a#")).toBe(0);
  });
});
