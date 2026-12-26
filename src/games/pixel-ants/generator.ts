import { parsePixelGrid, SHARED_LEVELS } from '../../shared/levels';
import { COMPACT_TO_COLOR, createEmptyColorCounts } from '../../shared/palette';
import type { ColorKey, PixelLevelDefinition } from '../../shared/types';
import { ANT_LEVEL_BELTS } from './levelBelts';
import type { AntLevelInstance, ColonyBlockSpec } from './types';

export const ANT_GRID_SIZE = 32;

/**
 * Downsamples a shared 64x64 pixel-art level into a crisp 32x32 grid
 * by picking the most frequent non-empty color inside each 2x2 tile.
 */
function downsampleTo32(source: (ColorKey | null)[][]): {
  cells: (ColorKey | null)[][];
  colorCounts: Record<ColorKey, number>;
  totalBlocks: number;
} {
  const srcRows = source.length;
  const srcCols = source[0]?.length ?? 0;
  const stepY = Math.max(1, Math.floor(srcRows / ANT_GRID_SIZE));
  const stepX = Math.max(1, Math.floor(srcCols / ANT_GRID_SIZE));

  const cells: (ColorKey | null)[][] = Array.from({ length: ANT_GRID_SIZE }, () =>
    Array.from({ length: ANT_GRID_SIZE }, () => null),
  );
  const colorCounts = createEmptyColorCounts();
  let totalBlocks = 0;

  for (let r = 0; r < ANT_GRID_SIZE; r++) {
    for (let c = 0; c < ANT_GRID_SIZE; c++) {
      const tally = new Map<ColorKey, number>();
      let bestColor: ColorKey | null = null;
      let bestCount = 0;
      let filled = 0;

      for (let dy = 0; dy < stepY; dy++) {
        for (let dx = 0; dx < stepX; dx++) {
          const val = source[r * stepY + dy]?.[c * stepX + dx] ?? null;
          if (!val) continue;
          filled++;
          const next = (tally.get(val) ?? 0) + 1;
          tally.set(val, next);
          if (next > bestCount) {
            bestCount = next;
            bestColor = val;
          }
        }
      }

      if (bestColor && filled >= 2) {
        cells[r][c] = bestColor;
        colorCounts[bestColor]++;
        totalBlocks++;
      }
    }
  }

  return { cells, colorCounts, totalBlocks };
}

/**
 * Loads a Pixel Ants 32x32 level instance using its static hard-coded conveyor belts
 * from `ANT_LEVEL_BELTS` (no runtime dynamic belt generation).
 */
export function buildAntLevelInstance(
  levelIndex: number,
  beltCount: number,
  levels: PixelLevelDefinition[] = SHARED_LEVELS,
): AntLevelInstance {
  const full = parsePixelGrid(levelIndex, levels);
  const { cells, colorCounts, totalBlocks } = downsampleTo32(full.cells);
  const rawBelts = ANT_LEVEL_BELTS[full.definition.id];
  if (!rawBelts || rawBelts.length !== beltCount) {
    throw new Error(
      `Missing or invalid hard-coded ant belts for level "${full.definition.id}"`,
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
    definition: {
      ...full.definition,
      width: ANT_GRID_SIZE,
      height: ANT_GRID_SIZE,
    },
    rows: ANT_GRID_SIZE,
    cols: ANT_GRID_SIZE,
    cells,
    totalBlocks,
    colorCounts,
    belts,
  };
}
