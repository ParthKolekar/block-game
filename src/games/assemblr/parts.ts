import type {
  MachineRecipe,
  PartDefinition,
  PartKey,
  RobotOrder,
  RobotOrderItem,
  SupplyCrateSpec,
} from './types';

export const ASSEMBLR_GAME_ID = 'assemblr';

export const ASSEMBLR_SCENES = {
  game: 'assemblr:game',
  result: 'assemblr:result',
} as const;

export const PART_DEFS: readonly PartDefinition[] = [
  { key: 'gear', label: 'Gear', color: 'coral' },
  { key: 'plate', label: 'Plate', color: 'amber' },
  { key: 'rod', label: 'Rod', color: 'teal' },
  { key: 'bolt', label: 'Bolt', color: 'blue' },
  { key: 'spring', label: 'Spring', color: 'green' },
  { key: 'coil', label: 'Coil', color: 'purple' },
  { key: 'chip', label: 'Chip', color: 'pink' },
];

export const PART_MAP: Record<PartKey, PartDefinition> = PART_DEFS.reduce(
  (acc, def) => {
    acc[def.key] = def;
    return acc;
  },
  {} as Record<PartKey, PartDefinition>,
);

export const PART_KEYS: PartKey[] = PART_DEFS.map((d) => d.key);

export const STAGING_SLOT_COUNT = 5;
export const INPUT_BELT_COUNT = 5;
export const FEEDER_BELT_CAPACITY = 2;
/** Revolving central rectangular belt capacity (individual parts total). */
export const CENTRAL_BELT_CAPACITY = 16;
/** Leave at least 2 free central-belt pallets along the generated solution path for real-time headroom. */
const MAX_SOLVER_BELT_LOAD = CENTRAL_BELT_CAPACITY - 2;
export const CRATE_MIN_QTY = 3;
export const CRATE_MAX_QTY = 5;
export const TOTAL_CUSTOMERS = 40;

/**
 * 20 distinct machines assembled from the 7 factory parts.
 * Every machine strictly requires 2–5 total parts (<= 5 parts to assemble),
 * escalating smoothly across bands 1..5 to introduce more part types.
 */
export const MACHINE_RECIPES: readonly MachineRecipe[] = [
  // Band 1: 2–3 parts from gear / plate / rod
  { id: 0, name: 'Clockwork', frameTier: 0, band: 1, parts: { gear: 1, plate: 1 } },
  { id: 1, name: 'Lever', frameTier: 0, band: 1, parts: { plate: 1, rod: 1 } },
  { id: 2, name: 'Pulley', frameTier: 0, band: 1, parts: { gear: 1, rod: 1 } },
  { id: 3, name: 'Gearbox', frameTier: 0, band: 1, parts: { gear: 2, plate: 1 } },

  // Band 2: 3 parts, introduces bolt
  { id: 4, name: 'Piston', frameTier: 0, band: 2, parts: { plate: 1, rod: 2 } },
  { id: 5, name: 'Hinge', frameTier: 0, band: 2, parts: { plate: 2, bolt: 1 } },
  { id: 6, name: 'Winch', frameTier: 0, band: 2, parts: { gear: 1, rod: 1, bolt: 1 } },
  { id: 7, name: 'Latch', frameTier: 0, band: 2, parts: { gear: 1, plate: 1, bolt: 1 } },

  // Band 3: 3–4 parts, introduces spring
  { id: 8, name: 'Shocker', frameTier: 1, band: 3, parts: { rod: 1, bolt: 1, spring: 1 } },
  { id: 9, name: 'Spinner', frameTier: 1, band: 3, parts: { gear: 2, rod: 1, bolt: 1 } },
  { id: 10, name: 'Clamp', frameTier: 1, band: 3, parts: { plate: 2, bolt: 1, spring: 1 } },
  { id: 11, name: 'Springarm', frameTier: 1, band: 3, parts: { plate: 1, rod: 1, spring: 2 } },

  // Band 4: 4 parts, introduces coil & chip
  {
    id: 12,
    name: 'Turbine',
    frameTier: 1,
    band: 4,
    parts: { gear: 1, plate: 1, rod: 1, bolt: 1 },
  },
  { id: 13, name: 'Magnet', frameTier: 1, band: 4, parts: { plate: 1, bolt: 1, coil: 2 } },
  {
    id: 14,
    name: 'Buzzer',
    frameTier: 1,
    band: 4,
    parts: { plate: 1, spring: 1, coil: 1, chip: 1 },
  },
  {
    id: 15,
    name: 'Balancer',
    frameTier: 2,
    band: 4,
    parts: { gear: 1, spring: 1, coil: 1, chip: 1 },
  },

  // Band 5: full 5-part machines across all 7 part types
  {
    id: 16,
    name: 'Drill',
    frameTier: 2,
    band: 5,
    parts: { gear: 2, rod: 1, bolt: 1, spring: 1 },
  },
  {
    id: 17,
    name: 'Dynamo',
    frameTier: 2,
    band: 5,
    parts: { gear: 1, rod: 1, bolt: 1, coil: 2 },
  },
  {
    id: 18,
    name: 'Servo',
    frameTier: 2,
    band: 5,
    parts: { gear: 1, plate: 1, rod: 1, coil: 1, chip: 1 },
  },
  {
    id: 19,
    name: 'Core Unit',
    frameTier: 2,
    band: 5,
    parts: { gear: 1, plate: 1, bolt: 1, coil: 1, chip: 1 },
  },
];

export function getRecipeTotalParts(recipe: MachineRecipe): number {
  let sum = 0;
  for (const key of PART_KEYS) {
    sum += recipe.parts[key] ?? 0;
  }
  return sum;
}

export function createOrderFromRecipe(recipe: MachineRecipe): RobotOrder {
  const items: RobotOrderItem[] = [];
  for (const key of PART_KEYS) {
    const qty = recipe.parts[key];
    if (qty && qty > 0) {
      items.push({ part: key, required: qty, delivered: 0 });
    }
  }
  return { recipe, items };
}

export function getCentralBeltSpeed(customersServed: number): number {
  const progress = Math.min(1, customersServed / TOTAL_CUSTOMERS);
  return Math.round(124 + progress * 88);
}

function getAllowedBandForCustomer(customerIndex: number): { min: number; max: number } {
  if (customerIndex < 4) return { min: 1, max: 1 };
  if (customerIndex < 10) return { min: 1, max: 2 };
  if (customerIndex < 18) return { min: 2, max: 3 };
  if (customerIndex < 26) return { min: 3, max: 4 };
  return { min: 4, max: 5 };
}

/**
 * Programmatically builds a fresh 40-customer queue for each run with no
 * hard-coded customer entries, escalating smoothly from band 1 (2–3 part
 * machines) to band 5 (5-part machines).
 */
export function buildCustomerQueue(rng: () => number = Math.random): RobotOrder[] {
  const queue: RobotOrder[] = [];
  let lastId = -1;

  for (let i = 0; i < TOTAL_CUSTOMERS; i++) {
    const { min, max } = getAllowedBandForCustomer(i);
    const candidates = MACHINE_RECIPES.filter((r) => r.band >= min && r.band <= max);
    const nonRepeat = candidates.filter((r) => r.id !== lastId);
    const pool = nonRepeat.length > 0 ? nonRepeat : candidates;

    const newlyOpened = pool.filter((r) => r.band === max);
    const activePool =
      newlyOpened.length > 0 && (i === 4 || i === 10 || i === 18 || i === 26 || rng() < 0.6)
        ? newlyOpened
        : pool;

    const chosen = activePool[Math.floor(rng() * activePool.length)];
    queue.push(createOrderFromRecipe(chosen));
    lastId = chosen.id;
  }

  return queue;
}

export function isOrderComplete(order: RobotOrder): boolean {
  return order.items.every((item) => item.delivered >= item.required);
}

export function getOrderRemainingCount(order: RobotOrder, part: PartKey): number {
  const entry = order.items.find((i) => i.part === part);
  if (!entry) return 0;
  return Math.max(0, entry.required - entry.delivered);
}

export function createEmptyPartCounts(): Record<PartKey, number> {
  return {
    gear: 0,
    plate: 0,
    rod: 0,
    bolt: 0,
    spring: 0,
    coil: 0,
    chip: 0,
  };
}

/**
 * Decomposes an exact total part count into crate sizes strictly in [3, 5].
 * For total 1 or 2 (rare edge case), returns a single crate of size 3 so every
 * crate strictly honors the 3–5 rule without ever starving customers.
 */
export function splitTotalIntoCrates(
  total: number,
  rng: () => number = Math.random,
): number[] {
  if (total <= 0) return [];
  if (total <= 5) return [Math.max(CRATE_MIN_QTY, total)];

  const chunks: number[] = [];
  let rem = total;
  while (rem > 5) {
    // Pick 3, 4, or 5 ensuring the leftover is never 1 or 2
    const valid: number[] = [];
    for (let q = CRATE_MIN_QTY; q <= CRATE_MAX_QTY; q++) {
      const left = rem - q;
      if (left === 0 || left >= CRATE_MIN_QTY) valid.push(q);
    }
    const pick = valid[Math.floor(rng() * valid.length)];
    chunks.push(pick);
    rem -= pick;
  }
  if (rem > 0) chunks.push(rem);
  return chunks;
}

export interface GeneratedRun {
  customers: RobotOrder[];
  inputBelts: SupplyCrateSpec[][];
  /** Proven winning sequence of belt column indices (0..4) for an ideal player. */
  solutionMoves: number[];
  /** Peak central-belt occupancy along the proven winning sequence. */
  peakBeltLoad: number;
}

interface SimRobot {
  needs: Record<PartKey, number>;
  remaining: number;
}

function makeSimRobot(order: RobotOrder): SimRobot {
  const needs = createEmptyPartCounts();
  let remaining = 0;
  for (const item of order.items) {
    const r = Math.max(0, item.required - item.delivered);
    needs[item.part] += r;
    remaining += r;
  }
  return { needs, remaining };
}

function getTotalCount(counts: Record<PartKey, number>): number {
  let sum = 0;
  for (const k of PART_KEYS) sum += counts[k];
  return sum;
}

function drainSimMatches(
  belt: Record<PartKey, number>,
  active: (SimRobot | null)[],
  customers: readonly RobotOrder[],
  nextIdxRef: { value: number },
): number {
  let served = 0;
  let progress = true;
  while (progress) {
    progress = false;
    for (let slot = 0; slot < active.length; slot++) {
      const bot = active[slot];
      if (!bot) continue;
      for (const part of PART_KEYS) {
        if (belt[part] > 0 && bot.needs[part] > 0) {
          const take = Math.min(belt[part], bot.needs[part]);
          belt[part] -= take;
          bot.needs[part] -= take;
          bot.remaining -= take;
          progress = true;
        }
      }
      if (bot.remaining === 0) {
        served += 1;
        active[slot] =
          nextIdxRef.value < customers.length ? makeSimRobot(customers[nextIdxRef.value++]) : null;
        progress = true;
      }
    }
  }
  return served;
}

/**
 * Verifies that replaying a concrete sequence of column pulls clears all 40
 * customers with exact parity and never jams the 16-part central belt.
 */
export function verifyRunSolution(
  customers: readonly RobotOrder[],
  inputBelts: readonly (readonly SupplyCrateSpec[])[],
  moves: readonly number[],
): { solvable: boolean; served: number; peakBeltLoad: number; strandedParts: number } {
  const cursors = new Array<number>(INPUT_BELT_COUNT).fill(0);
  const belt = createEmptyPartCounts();
  const active: (SimRobot | null)[] = new Array(4).fill(null);
  const nextIdxRef = { value: 0 };
  for (let i = 0; i < 4; i++) {
    if (nextIdxRef.value < customers.length) {
      active[i] = makeSimRobot(customers[nextIdxRef.value++]);
    }
  }

  let served = 0;
  let peakBeltLoad = 0;

  for (const colIdx of moves) {
    const col = inputBelts[colIdx];
    const cursor = cursors[colIdx];
    if (!col || cursor >= col.length) {
      return { solvable: false, served, peakBeltLoad, strandedParts: getTotalCount(belt) };
    }
    const crate = col[cursor];
    cursors[colIdx] += 1;

    belt[crate.part] += crate.quantity;
    served += drainSimMatches(belt, active, customers, nextIdxRef);
    const loadAfterDrain = getTotalCount(belt);
    if (loadAfterDrain > peakBeltLoad) peakBeltLoad = loadAfterDrain;
    if (loadAfterDrain > MAX_SOLVER_BELT_LOAD) {
      return { solvable: false, served, peakBeltLoad, strandedParts: loadAfterDrain };
    }
  }

  const allCratesConsumed = inputBelts.every((col, idx) => cursors[idx] === col.length);
  const strandedParts = getTotalCount(belt);
  return {
    solvable: allCratesConsumed && served === customers.length && strandedParts === 0,
    served,
    peakBeltLoad,
    strandedParts,
  };
}

function tryConstructSolvableRun(rng: () => number): GeneratedRun | null {
  const customers = buildCustomerQueue(rng);

  // Check exact total demand per part; require every used part to have total >= 3
  // so exact [3, 5] crate decomposition yields zero permanent surplus.
  const totalDemand = createEmptyPartCounts();
  for (const order of customers) {
    for (const item of order.items) {
      totalDemand[item.part] += item.required;
    }
  }
  for (const part of PART_KEYS) {
    if (totalDemand[part] > 0 && totalDemand[part] < CRATE_MIN_QTY) return null;
  }

  const cratePool: Record<PartKey, number[]> = {
    gear: [],
    plate: [],
    rod: [],
    bolt: [],
    spring: [],
    coil: [],
    chip: [],
  };
  for (const part of PART_KEYS) {
    cratePool[part] = splitTotalIntoCrates(totalDemand[part], rng);
  }

  // Forward-simulate an ideal player while constructing the exact crate order.
  // Any assignment of the winning sequence across the 5 columns preserves exact
  // front-of-belt replayability.
  const belt = createEmptyPartCounts();
  const active: (SimRobot | null)[] = new Array(4).fill(null);
  const nextIdxRef = { value: 0 };
  for (let i = 0; i < 4; i++) {
    active[i] = makeSimRobot(customers[nextIdxRef.value++]);
  }

  const orderedCrates: SupplyCrateSpec[] = [];
  let peakBeltLoad = 0;

  while (true) {
    const remainingParts = PART_KEYS.filter((p) => cratePool[p].length > 0);
    if (remainingParts.length === 0) break;

    const activeNeed = createEmptyPartCounts();
    for (const bot of active) {
      if (!bot) continue;
      for (const part of PART_KEYS) activeNeed[part] += bot.needs[part];
    }
    const beltLoad = getTotalCount(belt);

    // Evaluate every currently available crate part & choose among valid safe moves
    interface CandidateMove {
      part: PartKey;
      poolIndex: number;
      qty: number;
      needed: number;
      postLoad: number;
      score: number;
    }
    const candidates: CandidateMove[] = [];

    for (const part of remainingParts) {
      const need = activeNeed[part];
      const pool = cratePool[part];
      const seenQty = new Set<number>();

      for (let pi = 0; pi < pool.length; pi++) {
        const qty = pool[pi];
        if (seenQty.has(qty)) continue;
        seenQty.add(qty);

        // Simulate draining after adding this crate (clone lightweight state)
        const simBelt = { ...belt, [part]: belt[part] + qty };
        const simActive = active.map((b) => (b ? { needs: { ...b.needs }, remaining: b.remaining } : null));
        const simNext = { value: nextIdxRef.value };
        const finished = drainSimMatches(simBelt, simActive, customers, simNext);
        const postLoad = getTotalCount(simBelt);

        // Reserve real-time headroom so the ideal path never rides right at 16/16
        if (postLoad > MAX_SOLVER_BELT_LOAD) continue;

        const surplus = Math.max(0, qty - need);
        // Prefer crates that fulfill active needs, finish customers, and keep belt headroom
        const score =
          finished * 25 +
          Math.min(need, qty) * 8 -
          surplus * 5 -
          Math.max(0, beltLoad + qty - (CENTRAL_BELT_CAPACITY - 2)) * 4 +
          (need > 0 ? 12 : -20) +
          rng() * 4;

        candidates.push({ part, poolIndex: pi, qty, needed: need, postLoad, score });
      }
    }

    if (candidates.length === 0) return null;

    // Restrict to active-demand crates when any exist and belt isn't super empty
    const helpful = candidates.filter((c) => c.needed > 0);
    const poolToPick = helpful.length > 0 ? helpful : candidates;
    poolToPick.sort((a, b) => b.score - a.score);

    // Pick randomly among the top 2–3 strong moves for organic variety
    const topK = Math.min(poolToPick.length, 3);
    const chosen = poolToPick[Math.floor(rng() * topK)];

    cratePool[chosen.part].splice(chosen.poolIndex, 1);
    orderedCrates.push({ part: chosen.part, quantity: chosen.qty });

    belt[chosen.part] += chosen.qty;
    drainSimMatches(belt, active, customers, nextIdxRef);
    const loadAfter = getTotalCount(belt);
    if (loadAfter > peakBeltLoad) peakBeltLoad = loadAfter;
  }

  // Deal the winning sequence across the 5 vertical input columns, balancing lengths
  // and avoiding identical back-to-back parts in the same column when possible.
  const inputBelts: SupplyCrateSpec[][] = Array.from({ length: INPUT_BELT_COUNT }, () => []);
  const solutionMoves: number[] = [];

  for (const crate of orderedCrates) {
    let minLen = Infinity;
    for (const col of inputBelts) {
      if (col.length < minLen) minLen = col.length;
    }

    const eligible: number[] = [];
    for (let c = 0; c < INPUT_BELT_COUNT; c++) {
      if (inputBelts[c].length <= minLen + 1) eligible.push(c);
    }

    const nonSame = eligible.filter((c) => {
      const col = inputBelts[c];
      return col.length === 0 || col[col.length - 1].part !== crate.part;
    });
    const choices = nonSame.length > 0 ? nonSame : eligible;
    const targetCol = choices[Math.floor(rng() * choices.length)];

    inputBelts[targetCol].push(crate);
    solutionMoves.push(targetCol);
  }

  const check = verifyRunSolution(customers, inputBelts, solutionMoves);
  if (!check.solvable) return null;

  return {
    customers,
    inputBelts,
    solutionMoves,
    peakBeltLoad: check.peakBeltLoad,
  };
}

/**
 * Programmatically generates a fresh 40-customer run and 5 input belt queues
 * every game, strictly verified to be solvable by an ideal player without
 * jamming the 16-part central belt and with exact per-part parity.
 */
export function generateSolvableRun(rng: () => number = Math.random): GeneratedRun {
  for (let attempt = 0; attempt < 40; attempt++) {
    const run = tryConstructSolvableRun(rng);
    if (run) return run;
  }
  throw new Error('Failed to generate a solvable assemblr run within 40 attempts.');
}
