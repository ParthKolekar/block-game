import { CENTRAL_BELT_CAPACITY, INPUT_BELT_COUNT } from './parts';

export interface Point {
  x: number;
  y: number;
}

// Portrait 540x960 layout matching Drones/Ants 5-column belt pattern
export const BELT_RECT = { x: 118, y: 164, w: 304, h: 244 } as const;
export const TRACK_W = 40;
export const LOOP_LEFT = BELT_RECT.x + TRACK_W / 2; // 138
export const LOOP_RIGHT = BELT_RECT.x + BELT_RECT.w - TRACK_W / 2; // 402
export const LOOP_TOP = BELT_RECT.y + TRACK_W / 2; // 184
export const LOOP_BOTTOM = BELT_RECT.y + BELT_RECT.h - TRACK_W / 2; // 388
export const LOOP_W = LOOP_RIGHT - LOOP_LEFT; // 264
export const LOOP_H = LOOP_BOTTOM - LOOP_TOP; // 204
export const LOOP_MID_Y = (LOOP_TOP + LOOP_BOTTOM) / 2; // 286
export const LOOP_PERIMETER = 2 * (LOOP_W + LOOP_H); // 936
export const SLOT_SPACING = LOOP_PERIMETER / CENTRAL_BELT_CAPACITY; // 58.5px apart

export const SLOT_ROW_Y = 620;
export const SLOT_W = 86;
export const SLOT_H = 74;
export const COL_GAP = 14;

export const INPUT_BELT_TOP_Y = 676;
export const INPUT_BELT_H = 266;
export const INPUT_BELT_W = 86;
export const INPUT_ITEM_GAP = 68;
export const MAX_VISIBLE_INPUT_ITEMS = 3;

export const DOCK_Y = LOOP_BOTTOM + 20; // 408, flush along bottom edge of central belt
/** Side entry height for outermost feeders: one pallet/block margin above LOOP_BOTTOM. */
export const SIDE_GATE_Y = Math.round(LOOP_BOTTOM - SLOT_SPACING); // 330
export const LEFT_DOCK_X = LOOP_LEFT - 20; // 118, flush along left outer rail
export const RIGHT_DOCK_X = LOOP_RIGHT + 20; // 422, flush along right outer rail

export const JAM_GRACE_MS = 2600;
export const UNLOAD_INTERVAL_MS = 230;
export const FEEDER_PART_SPEED = 420;
export const GRAB_RADIUS = 28;
export const TRANSFER_RADIUS = 24;
export const MIN_FEEDER_PART_GAP = 32;

export function getColumnX(index: number): number {
  const totalW = INPUT_BELT_COUNT * INPUT_BELT_W + (INPUT_BELT_COUNT - 1) * COL_GAP;
  return 270 - totalW / 2 + INPUT_BELT_W / 2 + index * (INPUT_BELT_W + COL_GAP);
}

/** Converts a clockwise loop arc position `s` into world `(x, y)` coordinates. */
export function getBeltPoint(s: number): Point {
  let wrapped = s % LOOP_PERIMETER;
  if (wrapped < 0) wrapped += LOOP_PERIMETER;

  if (wrapped < LOOP_W) return { x: LOOP_LEFT + wrapped, y: LOOP_TOP };
  wrapped -= LOOP_W;
  if (wrapped < LOOP_H) return { x: LOOP_RIGHT, y: LOOP_TOP + wrapped };
  wrapped -= LOOP_H;
  if (wrapped < LOOP_W) return { x: LOOP_RIGHT - wrapped, y: LOOP_BOTTOM };
  wrapped -= LOOP_W;
  return { x: LOOP_LEFT, y: LOOP_BOTTOM - wrapped };
}

/** Shortest wrapped distance between two arc positions on the central belt loop. */
export function loopDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % LOOP_PERIMETER;
  return d > LOOP_PERIMETER / 2 ? LOOP_PERIMETER - d : d;
}
