import { createEmptyColorCounts } from './palette';
import type { ColorKey, ParsedPixelGrid, PixelLevelDefinition } from './types';

const gridCache = new WeakMap<PixelLevelDefinition, ParsedPixelGrid>();

/**
 * Parses a game-owned pixel-art level definition into a cloned grid with color counts.
 * Cached by definition object reference so distinct games never collide on level IDs.
 */
export function parsePixelGrid(definition: PixelLevelDefinition): ParsedPixelGrid {
  const cached = gridCache.get(definition);
  if (cached) {
    return {
      ...cached,
      cells: cached.cells.map((row) => [...row]),
      colorCounts: { ...cached.colorCounts },
    };
  }

  const cells = definition.buildGrid();
  const rows = cells.length;
  const cols = cells[0]?.length ?? 0;
  const colorCounts = createEmptyColorCounts();
  let totalBlocks = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const color = cells[r][c];
      if (color) {
        colorCounts[color]++;
        totalBlocks++;
      }
    }
  }

  const parsed: ParsedPixelGrid = {
    definition,
    rows,
    cols,
    cells,
    totalBlocks,
    colorCounts,
  };
  gridCache.set(definition, parsed);

  return {
    ...parsed,
    cells: cells.map((row) => [...row]),
    colorCounts: { ...colorCounts },
  };
}

/**
 * Computes which blocks are currently exposed to the outer border
 * via 4-directional empty-space flood fill.
 */
export function computeExposedCells(cells: (ColorKey | null)[][]): boolean[][] {
  const rows = cells.length;
  const cols = cells[0]?.length ?? 0;
  const emptyReachable: boolean[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => false),
  );
  const exposed: boolean[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => false),
  );

  const queueR = new Int16Array(rows * cols);
  const queueC = new Int16Array(rows * cols);
  let head = 0;
  let tail = 0;

  const pushEmpty = (r: number, c: number) => {
    if (r < 0 || r >= rows || c < 0 || c >= cols) return;
    if (emptyReachable[r][c] || cells[r][c] !== null) return;
    emptyReachable[r][c] = true;
    queueR[tail] = r;
    queueC[tail] = c;
    tail++;
  };

  for (let r = 0; r < rows; r++) {
    pushEmpty(r, 0);
    pushEmpty(r, cols - 1);
  }
  for (let c = 0; c < cols; c++) {
    pushEmpty(0, c);
    pushEmpty(rows - 1, c);
  }

  while (head < tail) {
    const r = queueR[head];
    const c = queueC[head];
    head++;
    pushEmpty(r + 1, c);
    pushEmpty(r - 1, c);
    pushEmpty(r, c + 1);
    pushEmpty(r, c - 1);
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (cells[r][c] === null) continue;
      if (
        r === 0 ||
        r === rows - 1 ||
        c === 0 ||
        c === cols - 1 ||
        emptyReachable[r + 1][c] ||
        emptyReachable[r - 1][c] ||
        emptyReachable[r][c + 1] ||
        emptyReachable[r][c - 1]
      ) {
        exposed[r][c] = true;
      }
    }
  }

  return exposed;
}

/**
 * Computes which blocks are exposed using 8-directional adjacency (cardinals + diagonals).
 * A block is exposed if it lies on the board border or has at least one empty (`null`)
 * neighbor among its 8 surrounding cells.
 */
export function computeExposedCells8(cells: (ColorKey | null)[][]): boolean[][] {
  const rows = cells.length;
  const cols = cells[0]?.length ?? 0;
  const exposed: boolean[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => false),
  );

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (cells[r][c] === null) continue;
      let open = false;
      for (let dr = -1; dr <= 1 && !open; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || cells[nr][nc] === null) {
            open = true;
            break;
          }
        }
      }
      exposed[r][c] = open;
    }
  }

  return exposed;
}
