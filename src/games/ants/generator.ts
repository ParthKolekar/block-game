import { parsePixelGrid } from '../../shared/levels';
import { COMPACT_TO_COLOR } from '../../shared/palette';
import type { PixelLevelDefinition } from '../../shared/types';
import { ANT_LEVEL_BELTS } from './levelBelts';
import { ANT_GRID_SIZE, ANT_LEVELS } from './levels';
import type { AntLevelInstance, ColonyBlockSpec } from './types';

export { ANT_GRID_SIZE };

/**
 * Loads an Ants 32x32 level instance using its native Ants level definition
 * and static hard-coded conveyor belts from `ANT_LEVEL_BELTS`.
 */
export function buildAntLevelInstance(
  levelIndex: number,
  beltCount: number,
  levels: PixelLevelDefinition[] = ANT_LEVELS,
): AntLevelInstance {
  const safeIdx = ((levelIndex % levels.length) + levels.length) % levels.length;
  const parsed = parsePixelGrid(levels[safeIdx]);
  const rawBelts = ANT_LEVEL_BELTS[parsed.definition.id];
  if (!rawBelts || rawBelts.length !== beltCount) {
    throw new Error(
      `Missing or invalid hard-coded ant belts for level "${parsed.definition.id}"`,
    );
  }

  let nextId = 1;
  const belts: ColonyBlockSpec[][] = rawBelts.map((belt) =>
    belt.map(([code, antsLeft]) => ({
      id: nextId++,
      color: COMPACT_TO_COLOR[code],
      antsLeft,
      maxAnts: antsLeft,
    })),
  );

  return {
    ...parsed,
    belts,
  };
}
