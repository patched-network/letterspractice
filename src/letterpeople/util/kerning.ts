// Pair kerning computed from the letters' own geometry. DOM-free.
//
// The rule is "even gaps": pull a pair together until its nearest ink, measured
// in any direction, is as far apart as two straight stems would be with no
// kerning. It never pushes a pair apart, so pairs already at (or just under)
// that distance, such as `rn` and `cl`, stay where they are.
import type { LetterGeometry } from "../types";
import {
  DESCENDER_DEPTH,
  DESCENDER_LETTERS,
  getLetterGeometry,
} from "../letters/registry";
import { DEFAULT_LIMB_THICKNESS, strokePadding } from "../letters/CONSTS";

export interface KerningOptions {
  /** Limb thickness the letters are drawn with (LetterOptions.lineWidth) */
  lineWidth?: number;
  /** Blank space between two unkerned letter boxes, in letter units */
  boxGap?: number;
  /** Ink distance to close up to. Smaller is tighter. Default: boxGap */
  targetGap?: number;
  /**
   * Most a pair may close up. Default: just under boxGap. Word takes half the
   * kern off each letter's box, so up to there both boxes keep some padding
   * around their own ink.
   */
  maxKern?: number;
}

/** Ink edges per 1-unit row; null where the row has no ink. */
interface Profile {
  width: number;
  left: (number | null)[];
  right: (number | null)[];
}

// Rows cover y = -40..140: j's dot rises above its box, descenders reach 135
const ROW_OFFSET = 40;
const ROWS = 180;
const ARC_STEPS = 48;

type Segment = [x1: number, y1: number, x2: number, y2: number];

/** SVG elliptical arc (unrotated) as line segments. */
function arcSegments(
  x1: number,
  y1: number,
  rx: number,
  ry: number,
  largeArc: boolean,
  sweep: boolean,
  x2: number,
  y2: number,
): Segment[] {
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  if (rx === 0 || ry === 0 || (dx === 0 && dy === 0)) return [[x1, y1, x2, y2]];

  // Endpoint → centre form (SVG spec, appendix B.2.4)
  const lambda = (dx / rx) ** 2 + (dy / ry) ** 2;
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const denominator = (rx * dy) ** 2 + (ry * dx) ** 2;
  const k =
    (largeArc === sweep ? -1 : 1) *
    Math.sqrt(Math.max(0, (rx * ry) ** 2 - denominator) / denominator);
  const cx = (k * rx * dy) / ry;
  const cy = (-k * ry * dx) / rx;
  const start = Math.atan2((dy - cy) / ry, (dx - cx) / rx);
  let turn = Math.atan2((-dy - cy) / ry, (-dx - cx) / rx) - start;
  if (!sweep && turn > 0) turn -= 2 * Math.PI;
  if (sweep && turn < 0) turn += 2 * Math.PI;

  const segments: Segment[] = [];
  let px = x1;
  let py = y1;
  for (let i = 1; i <= ARC_STEPS; i++) {
    const angle = start + (turn * i) / ARC_STEPS;
    const x = cx + (x1 + x2) / 2 + rx * Math.cos(angle);
    const y = cy + (y1 + y2) / 2 + ry * Math.sin(angle);
    segments.push([px, py, x, y]);
    px = x;
    py = y;
  }
  return segments;
}

/** Path data as line segments. Supports the commands the letters use. */
function pathSegments(d: string): Segment[] {
  const tokens = d.match(/[a-z]|[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?/gi) ?? [];
  const segments: Segment[] = [];
  let i = 0;
  let command = "";
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  const next = () => Number(tokens[i++]);
  const lineTo = (toX: number, toY: number) => {
    segments.push([x, y, toX, toY]);
    x = toX;
    y = toY;
  };

  while (i < tokens.length) {
    if (/^[a-z]$/i.test(tokens[i])) command = tokens[i++];
    switch (command) {
      case "M":
        x = startX = next();
        y = startY = next();
        command = "L"; // further pairs are implicit lines
        break;
      case "L":
        lineTo(next(), next());
        break;
      case "H":
        lineTo(next(), y);
        break;
      case "V":
        lineTo(x, next());
        break;
      case "C": {
        const [x0, y0] = [x, y];
        const [ax, ay, bx, by, ex, ey] = Array.from({ length: 6 }, next);
        for (let s = 1; s <= ARC_STEPS; s++) {
          const t = s / ARC_STEPS;
          const u = 1 - t;
          const at = (p0: number, p1: number, p2: number, p3: number) =>
            u ** 3 * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t ** 3 * p3;
          lineTo(at(x0, ax, bx, ex), at(y0, ay, by, ey));
        }
        break;
      }
      case "A": {
        const [rx, ry, rotation, large, sweep, ex, ey] = Array.from({ length: 7 }, next);
        if (rotation !== 0 && rx !== ry) {
          throw new Error("kerning: rotated elliptical arcs are not supported");
        }
        segments.push(...arcSegments(x, y, rx, ry, !!large, !!sweep, ex, ey));
        x = ex;
        y = ey;
        break;
      }
      case "Z":
        lineTo(startX, startY);
        command = "";
        break;
      default:
        throw new Error(`kerning: unsupported path data near "${tokens[i]}" in "${d}"`);
    }
  }
  return segments;
}

function buildProfile(char: string, geometry: LetterGeometry): Profile {
  const shift =
    ROW_OFFSET + (DESCENDER_LETTERS.has(char) ? DESCENDER_DEPTH : 0);
  const left: (number | null)[] = new Array(ROWS).fill(null);
  const right: (number | null)[] = new Array(ROWS).fill(null);

  for (const part of geometry.parts) {
    for (const [x1, y1, x2, y2] of pathSegments(part.d)) {
      const top = Math.min(y1, y2) + shift;
      const bottom = Math.max(y1, y2) + shift;
      const xAt = (row: number) => x1 + ((x2 - x1) * (row - shift - y1)) / (y2 - y1);
      const lastRow = Math.min(ROWS - 1, Math.floor(bottom));
      for (let row = Math.max(0, Math.floor(top)); row <= lastRow; row++) {
        // Where the segment enters and leaves this row
        const xs =
          y1 === y2
            ? [x1, x2]
            : [xAt(Math.max(row, top)), xAt(Math.min(row + 1, bottom))];
        left[row] = Math.min(left[row] ?? Infinity, ...xs);
        right[row] = Math.max(right[row] ?? -Infinity, ...xs);
      }
    }
  }
  return { width: geometry.viewBox[2], left, right };
}

const profiles = new Map<string, Profile | null>();

function getProfile(char: string, lineWidth: number): Profile | null {
  const key = `${char}|${lineWidth}`;
  let profile = profiles.get(key);
  if (profile === undefined) {
    const geometry = getLetterGeometry(char, { lineWidth });
    profile = geometry && buildProfile(char, geometry);
    profiles.set(key, profile);
  }
  return profile;
}

const kerns = new Map<string, number>();

/**
 * How far to move `second` towards `first`, in letter units: zero or negative.
 * Zero for characters with no letter renderer.
 */
export function kernUnits(
  first: string,
  second: string,
  options: KerningOptions = {},
): number {
  const lineWidth = options.lineWidth ?? DEFAULT_LIMB_THICKNESS;
  const boxGap = options.boxGap ?? 2 * strokePadding({ lineWidth });
  const targetGap = options.targetGap ?? boxGap;
  const maxKern = options.maxKern ?? boxGap - 2;

  const key = [first, second, lineWidth, boxGap, targetGap, maxKern].join("|");
  const cached = kerns.get(key);
  if (cached !== undefined) return cached;

  const a = getProfile(first, lineWidth);
  const b = getProfile(second, lineWidth);
  let kern = 0;
  if (a && b) {
    // The least negative move that leaves every pair of rows targetGap apart
    kern = -maxKern;
    const reach = Math.floor(targetGap);
    for (let row = 0; row < ROWS; row++) {
      const edge = a.right[row];
      if (edge === null) continue;
      const last = Math.min(ROWS - 1, row + reach);
      for (let other = Math.max(0, row - reach); other <= last; other++) {
        const facing = b.left[other];
        if (facing === null) continue;
        const across = a.width - edge + boxGap + facing;
        const needed = Math.sqrt(targetGap ** 2 - (row - other) ** 2);
        kern = Math.max(kern, needed - across);
      }
    }
    kern = Math.min(0, kern);
  }
  kerns.set(key, kern);
  return kern;
}
