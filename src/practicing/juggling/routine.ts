/**
 * A go at juggling, planned in full before it starts: every ball's arc and
 * both hands' paths, as functions of time. Playing one is `sample(t)`.
 *
 * Nothing here reacts, so nothing can stall, and a drop happens exactly when
 * the script asks for one (`fumble`). Balls in the air follow one constant
 * gravity; balls in a hand are where the hand is.
 *
 * Units are the letter's own (y down, 100 = cap height), times are ms.
 */

export type Side = 'left' | 'right';
export const other = (side: Side): Side => (side === 'left' ? 'right' : 'left');

export interface Point {
  x: number;
  y: number;
}

/** The parts of a letter that juggling needs to know about. */
export interface Body {
  shoulder: Record<Side, Point>;
  /** y of the floor it stands on. */
  floor: number;
}

/** Units / ms². Close to life if a letter is 2 m tall. */
export const GRAVITY = 560e-6;
export const BALL_RADIUS = 4.5;
/** Farthest a hand goes from its shoulder while juggling. (Reaching the floor takes more.) */
export const REACH = 34;

/** Time in the air for a throw that peaks `height` above the hands. */
export const airtime = (height: number) => 2 * Math.sqrt((2 * height) / GRAVITY);

export const restOf = (body: Body, side: Side): Point => ({
  x: body.shoulder[side].x + (side === 'left' ? -11 : 11),
  y: body.shoulder[side].y + 13,
});

// --- What a routine is made of ---

export type Move =
  /** Throw to a hand, caught by it alone, or in both hands together. */
  | { kind: 'toss'; at: number; from: Side; to: Side; height: number; bothCatch?: boolean; sway?: number }
  /** Lift the ball and let it fall into the other hand, waiting underneath. */
  | { kind: 'drop'; at: number; from: Side; height: number }
  /** Hand it across. */
  | { kind: 'pass'; at: number; from: Side };

export type Held = Record<Side, number[]>;

export interface GroundBall {
  id: number;
  at: Point;
}

export interface Frame {
  hands: Record<Side, Point>;
  /** Every ball in play, by id. */
  balls: Map<number, Point>;
  /** The ball to watch: the highest in the air. Null if none is. */
  watch: Point | null;
}

export interface Routine {
  duration: number;
  /** Which hand has what, once it's over. */
  held: Held;
  /** Balls left on the floor. */
  dropped: GroundBall[];
  sample(t: number): Frame;
}

interface Key {
  t: number;
  p: Point;
  /** The hand's velocity as it passes through. */
  v: Point;
}

interface Arc {
  ball: number;
  t0: number;
  t1: number;
  from: Point;
  v: Point;
  g: number;
}

interface Hold {
  ball: number;
  side: Side;
  t0: number;
  t1: number;
  /** Second ball in the same hand: sits beside the first. */
  slot: number;
}

const STILL: Point = { x: 0, y: 0 };
const SETTLE = 280;
const PASS_MS = 110;
const LIFT_MS = 480;
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Cubic between two keys, matching the velocity at each. */
function between(a: Key, b: Key, t: number): Point {
  const d = Math.max(1e-6, b.t - a.t);
  const s = Math.min(1, Math.max(0, (t - a.t) / d));
  const s2 = s * s;
  const s3 = s2 * s;
  const on = (axis: 'x' | 'y') =>
    (2 * s3 - 3 * s2 + 1) * a.p[axis] +
    (s3 - 2 * s2 + s) * d * a.v[axis] +
    (3 * s2 - 2 * s3) * b.p[axis] +
    (s3 - s2) * d * b.v[axis];
  return { x: on('x'), y: on('y') };
}

const arcAt = (a: Arc, t: number): Point => {
  const s = t - a.t0;
  return { x: a.from.x + a.v.x * s, y: a.from.y + a.v.y * s + 0.5 * a.g * s * s };
};

/** The throw that takes a ball from one point to another in `ms`. */
const launch = (from: Point, to: Point, ms: number): Point => ({
  x: (to.x - from.x) / ms,
  y: (to.y - from.y) / ms - 0.5 * GRAVITY * ms,
});

/** Lands, bounces twice and lies still. Returns the arcs and the resting place. */
function tumble(first: Arc, floor: number): { arcs: Arc[]; rest: Point; end: number } {
  const ground = floor - BALL_RADIUS;
  const arcs: Arc[] = [];
  let arc = first;
  for (let bounce = 0; ; bounce++) {
    const { v, g, from, t0 } = arc;
    const ms = (-v.y + Math.sqrt(v.y * v.y + 2 * g * Math.max(0, ground - from.y))) / g;
    const t1 = t0 + ms;
    arcs.push({ ...arc, t1 });
    const landed = { x: from.x + v.x * ms, y: ground };
    if (bounce === 2) return { arcs, rest: landed, end: t1 };
    arc = {
      ...arc,
      t0: t1,
      t1,
      from: landed,
      v: { x: v.x * 0.25, y: -(v.y + g * ms) * 0.42 },
    };
  }
}

export interface PlanOptions {
  /** Index of the move that goes wrong. Everything after it lands is called off. */
  fumble?: number;
  /** 0–1: how ragged the catches are. */
  wobble?: number;
  random?: () => number;
}

/** Work out a whole go: `moves` in time order, from the balls in hand now. */
export function plan(body: Body, held: Held, moves: Move[], options: PlanOptions = {}): Routine {
  const { fumble = -1, wobble = 0, random = Math.random } = options;
  const rest = { left: restOf(body, 'left'), right: restOf(body, 'right') };
  const keys: Record<Side, Key[]> = {
    left: [{ t: 0, p: rest.left, v: STILL }],
    right: [{ t: 0, p: rest.right, v: STILL }],
  };
  const arcs: Arc[] = [];
  const holds: Hold[] = [];
  const inHand: Record<Side, Hold[]> = { left: [], right: [] };
  const catches: { t: number; side: Side; ball: number }[] = [];
  const dropped: GroundBall[] = [];
  let end = 0;
  let calledOff = Infinity;

  const take = (side: Side, ball: number, t: number) => {
    const slot = inHand[side].some((h) => h.slot === 0) ? 1 : 0;
    const hold = { ball, side, t0: t, t1: Infinity, slot };
    inHand[side].push(hold);
    holds.push(hold);
  };
  for (const side of ['left', 'right'] as const) held[side].forEach((ball) => take(side, ball, 0));

  const catchUpTo = (t: number) => {
    catches.sort((a, b) => a.t - b.t);
    while (catches.length && catches[0].t <= t) {
      const c = catches.shift()!;
      take(c.side, c.ball, c.t);
    }
  };
  const letGo = (side: Side, t: number): number => {
    const hold = inHand[side].shift();
    if (!hold) throw new Error(`[routine] nothing in the ${side} hand to throw at ${t}`);
    hold.t1 = t;
    return hold.ball;
  };
  const key = (side: Side, t: number, p: Point, v: Point = STILL) => {
    keys[side].push({ t, p, v });
    end = Math.max(end, t);
  };
  /** Into the middle (positive) or out to the side. */
  const inward = (side: Side, by: number) => (side === 'left' ? by : -by);
  const ragged = (range: number) => (random() * 2 - 1) * range * wobble;
  const middle = (rest.left.x + rest.right.x) / 2;

  moves.forEach((move, i) => {
    const { from, at } = move;
    if (at >= calledOff) return;
    catchUpTo(at);
    const to = move.kind === 'toss' ? move.to : other(from);
    const missed = i === fumble;

    if (move.kind === 'pass') {
      const y = Math.min(rest.left.y, rest.right.y) - 3;
      const give = { x: middle - inward(from, 5), y };
      const get = { x: middle + inward(from, 5), y };
      const ball = letGo(from, at);
      key(from, at, give);
      key(to, at, get);
      key(to, at + PASS_MS, get);
      arcs.push({ ball, t0: at, t1: at + PASS_MS, from: give, v: { x: (get.x - give.x) / PASS_MS, y: 0 }, g: 0 });
      catches.push({ t: at + PASS_MS, side: to, ball });
      return;
    }

    const falling = move.kind === 'drop';
    const ms = falling ? Math.sqrt((2 * move.height) / GRAVITY) : airtime(move.height);
    const land = at + ms;
    const sway = move.kind === 'toss' ? (move.sway ?? 0) : 0;
    // Let go toward the middle, catch out to the side: hands go round in
    // little scoops, and crossing balls miss each other
    const crossing = to !== from;
    const start: Point = falling
      ? { x: middle + inward(to, -4), y: rest[from].y - move.height }
      : { x: rest[from].x + inward(from, crossing ? 5 : sway), y: rest[from].y };
    const bothCatch = move.kind === 'toss' && !!move.bothCatch;
    const aim: Point = falling
      ? { x: start.x, y: rest[to].y }
      : bothCatch
        ? { x: middle, y: rest[to].y }
        : { x: rest[to].x - inward(to, crossing ? 3 : sway), y: rest[to].y };
    const ball = letGo(from, at);

    // Where it really comes down. A fumble lands well out of reach, off to
    // the catching hand's side; anything else is within a wobble.
    const landing: Point = missed
      ? { x: aim.x - inward(to, 17 + random() * 6), y: aim.y }
      : { x: aim.x + ragged(7), y: aim.y + ragged(4) };
    const v = falling && !missed ? { x: (landing.x - start.x) / ms, y: 0 } : launch(start, landing, ms);
    if (falling && !missed) landing.y = start.y + 0.5 * GRAVITY * ms * ms;
    const speed = { x: v.x, y: v.y + GRAVITY * ms };

    if (falling) key(from, at - 120, start);
    key(from, at, start, falling ? STILL : { x: v.x * 0.35, y: v.y * 0.35 });

    if (missed) {
      // The hand goes after it, and gets there with nothing in it
      const lunge = { x: aim.x + (landing.x - aim.x) * 0.45, y: aim.y - 2 };
      key(to, land + 30, lunge);
      const fall = tumble({ ball, t0: at, t1: land, from: start, v, g: GRAVITY }, body.floor);
      arcs.push(...fall.arcs);
      dropped.push({ id: ball, at: fall.rest });
      end = Math.max(end, fall.end);
      calledOff = land;
      return;
    }
    arcs.push({ ball, t0: at, t1: land, from: start, v, g: GRAVITY });
    catches.push({ t: land, side: to, ball });
    key(to, land, landing, { x: speed.x * 0.2, y: speed.y * 0.3 });
    if (bothCatch) key(other(to), land, { x: landing.x - inward(to, -6), y: landing.y + 1 });
  });
  catchUpTo(Infinity);

  // Between one job and the next, a hand with time to spare goes home
  const duration = end + SETTLE;
  const paths = {} as Record<Side, Key[]>;
  for (const side of ['left', 'right'] as const) {
    const path: Key[] = [];
    const jobs = keys[side].sort((a, b) => a.t - b.t);
    jobs.forEach((k, i) => {
      const last = path.at(-1);
      if (last && k.t - last.t > SETTLE * 2 + 40) {
        path.push({ t: last.t + SETTLE, p: rest[side], v: STILL }, { t: k.t - SETTLE, p: rest[side], v: STILL });
      }
      path.push(k);
      if (i === jobs.length - 1) path.push({ t: k.t + SETTLE, p: rest[side], v: STILL });
    });
    paths[side] = path;
  }

  const handAt = (side: Side, t: number): Point => {
    const path = paths[side];
    let i = path.length - 1;
    while (i > 0 && path[i].t > t) i--;
    if (i === path.length - 1) return path[i].p;
    const p = between(path[i], path[i + 1], t);
    const s = body.shoulder[side];
    const far = Math.hypot(p.x - s.x, p.y - s.y);
    return far <= REACH ? p : { x: s.x + ((p.x - s.x) * REACH) / far, y: s.y + ((p.y - s.y) * REACH) / far };
  };

  return {
    duration,
    dropped,
    held: {
      left: inHand.left.map((h) => h.ball),
      right: inHand.right.map((h) => h.ball),
    },
    sample(t) {
      const hands = { left: handAt('left', t), right: handAt('right', t) };
      const balls = new Map<number, Point>();
      let watch: Point | null = null;
      for (const h of holds) {
        if (t < h.t0 || t > h.t1) continue;
        const beside = h.slot ? 7 * smooth((t - h.t0 + (h.t0 ? 0 : 150)) / 120) * smooth((h.t1 - t) / 120) : 0;
        const p = hands[h.side];
        balls.set(h.ball, { x: p.x + inward(h.side, beside), y: p.y });
      }
      for (const a of arcs) {
        if (t <= a.t0 || t >= a.t1) continue;
        const p = arcAt(a, t);
        balls.set(a.ball, p);
        if (!watch || p.y < watch.y) watch = p;
      }
      for (const g of dropped) if (!balls.has(g.id)) balls.set(g.id, g.at);
      return { hands, balls, watch };
    },
  };
}

/** Reach down for balls on the floor (one per hand at most) and bring them up. */
export function pickUp(body: Body, held: Held, floor: Partial<Record<Side, GroundBall>>): Routine {
  return reachDown(body, held, floor, true);
}

/** Set a ball down beside the letter: from each hand asked, its last one. Keeps clear of balls already there. */
export function putDown(body: Body, held: Held, sides: Side[], onFloor: GroundBall[] = []): Routine {
  const spots: Partial<Record<Side, GroundBall>> = {};
  for (const side of sides) {
    const id = held[side].at(-1);
    if (id === undefined) continue;
    const out = side === 'left' ? -1 : 1;
    let x = restOf(body, side).x + out * 9;
    while (onFloor.some((b) => Math.abs(b.at.x - x) < BALL_RADIUS * 2 + 1)) x += out * 4;
    spots[side] = { id, at: { x, y: body.floor - BALL_RADIUS } };
  }
  return reachDown(body, held, spots, false);
}

function reachDown(body: Body, held: Held, spots: Partial<Record<Side, GroundBall>>, up: boolean): Routine {
  const DOWN = 420;
  const GRIP = 90;
  const duration = DOWN * 2 + GRIP;
  const after: Held = { left: [...held.left], right: [...held.right] };
  const dropped: GroundBall[] = [];
  for (const side of ['left', 'right'] as const) {
    const spot = spots[side];
    if (!spot) continue;
    if (up) after[side].push(spot.id);
    else {
      after[side] = after[side].filter((id) => id !== spot.id);
      dropped.push(spot);
    }
  }
  return {
    duration,
    held: after,
    dropped,
    sample(t) {
      const there = t <= DOWN ? smooth(t / DOWN) : smooth((duration - t) / DOWN);
      const down = t >= DOWN + GRIP / 2;
      const hands = {} as Record<Side, Point>;
      const balls = new Map<number, Point>();
      let watch: Point | null = null;
      for (const side of ['left', 'right'] as const) {
        const rest = restOf(body, side);
        const spot = spots[side];
        const p = spot
          ? { x: rest.x + (spot.at.x - rest.x) * there, y: rest.y + (spot.at.y - rest.y) * there }
          : rest;
        hands[side] = p;
        const has = down ? after[side] : held[side];
        has.forEach((id, i) => {
          const moving = spot?.id === id;
          balls.set(id, moving ? p : { x: p.x + (i ? (side === 'left' ? 7 : -7) : 0), y: p.y });
        });
        if (spot && !has.includes(spot.id)) balls.set(spot.id, spot.at);
        if (spot) watch = spot.at;
      }
      return { hands, balls, watch };
    },
  };
}
