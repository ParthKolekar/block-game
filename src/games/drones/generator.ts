import { parsePixelGrid } from '../../shared/levels';
import { COMPACT_TO_COLOR } from '../../shared/palette';
import type { PixelLevelDefinition } from '../../shared/types';
import { DRONE_LEVEL_BELTS } from './levelBelts';
import { DRONE_LEVELS } from './levels';
import type { DroneLevelInstance, DroneSpec } from './types';

/**
 * Loads a Drones level instance using its static hard-coded conveyor belts
 * from `DRONE_LEVEL_BELTS` (no runtime dynamic belt generation).
 */
export function buildDroneLevelInstance(
  levelIndex: number,
  beltCount: number,
  levels: PixelLevelDefinition[] = DRONE_LEVELS,
): DroneLevelInstance {
  const safeIdx = ((levelIndex % levels.length) + levels.length) % levels.length;
  const parsed = parsePixelGrid(levels[safeIdx]);
  const rawBelts = DRONE_LEVEL_BELTS[parsed.definition.id];
  if (!rawBelts || rawBelts.length !== beltCount) {
    throw new Error(
      `Missing or invalid hard-coded drone belts for level "${parsed.definition.id}"`,
    );
  }

  let nextId = 1;
  const belts: DroneSpec[][] = rawBelts.map((belt) =>
    belt.map(([code, ammo]) => ({
      id: nextId++,
      color: COMPACT_TO_COLOR[code],
      ammo,
      maxAmmo: ammo,
    })),
  );

  return {
    ...parsed,
    belts,
  };
}
