import { createEmptyColorCounts } from './palette';
import type { ColorKey, ParsedPixelGrid, PixelLevelDefinition } from './types';

export const GRID_SIZE = 64;

function makeGrid(): (ColorKey | null)[][] {
  return Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => null),
  );
}

function setPx(grid: (ColorKey | null)[][], x: number, y: number, color: ColorKey | null): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= GRID_SIZE || iy < 0 || iy >= GRID_SIZE) return;
  grid[iy][ix] = color;
}

function fillCircle(
  grid: (ColorKey | null)[][],
  cx: number,
  cy: number,
  r: number,
  color: ColorKey,
): void {
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) setPx(grid, x, y, color);
    }
  }
}

function fillEllipse(
  grid: (ColorKey | null)[][],
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: ColorKey,
): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= 1) setPx(grid, x, y, color);
    }
  }
}

function fillRect(
  grid: (ColorKey | null)[][],
  x: number,
  y: number,
  w: number,
  h: number,
  color: ColorKey,
): void {
  for (let yy = Math.floor(y); yy < Math.floor(y + h); yy++) {
    for (let xx = Math.floor(x); xx < Math.floor(x + w); xx++) {
      setPx(grid, xx, yy, color);
    }
  }
}

function fillRoundedRect(
  grid: (ColorKey | null)[][],
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: ColorKey,
): void {
  for (let yy = Math.floor(y); yy < Math.floor(y + h); yy++) {
    for (let xx = Math.floor(x); xx < Math.floor(x + w); xx++) {
      const cx = Math.max(x + r, Math.min(x + w - r - 1, xx));
      const cy = Math.max(y + r, Math.min(y + h - r - 1, yy));
      const dx = xx - cx;
      const dy = yy - cy;
      if (dx * dx + dy * dy <= r * r) setPx(grid, xx, yy, color);
    }
  }
}

function fillTriangle(
  grid: (ColorKey | null)[][],
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  color: ColorKey,
): void {
  const minX = Math.floor(Math.min(x1, x2, x3));
  const maxX = Math.ceil(Math.max(x1, x2, x3));
  const minY = Math.floor(Math.min(y1, y2, y3));
  const maxY = Math.ceil(Math.max(y1, y2, y3));
  const edge = (ax: number, ay: number, bx: number, by: number, px: number, py: number) =>
    (px - ax) * (by - ay) - (py - ay) * (bx - ax);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const w1 = edge(x1, y1, x2, y2, x, y);
      const w2 = edge(x2, y2, x3, y3, x, y);
      const w3 = edge(x3, y3, x1, y1, x, y);
      const hasNeg = w1 < 0 || w2 < 0 || w3 < 0;
      const hasPos = w1 > 0 || w2 > 0 || w3 > 0;
      if (!(hasNeg && hasPos)) setPx(grid, x, y, color);
    }
  }
}

function buildHeart64(): (ColorKey | null)[][] {
  const g = makeGrid();
  // Crisp circular badge frame using blue + teal + green leaf accents
  fillCircle(g, 31.5, 31.5, 30, 'blue');
  fillCircle(g, 31.5, 31.5, 26.5, 'teal');

  fillEllipse(g, 14, 46, 8, 3.8, 'green');
  fillEllipse(g, 49, 46, 8, 3.8, 'green');

  // Classic crisp geometric heart: two rounded upper lobes + triangular lower point
  const drawHeartMask = (scale: number, color: ColorKey, yShift = 0) => {
    const lobeR = 11.2 * scale;
    const lobeX = 9.8 * scale;
    const lobeY = 23.5 + yShift;
    fillCircle(g, 31.5 - lobeX, lobeY, lobeR, color);
    fillCircle(g, 31.5 + lobeX, lobeY, lobeR, color);
    fillTriangle(
      g,
      31.5 - 20.4 * scale,
      lobeY + 3.2 * scale,
      31.5 + 20.4 * scale,
      lobeY + 3.2 * scale,
      31.5,
      lobeY + 27.5 * scale,
      color,
    );
  };

  // Layered shading: purple border -> pink rim -> coral core
  drawHeartMask(1.06, 'purple', -1);
  drawHeartMask(0.95, 'pink', -0.5);
  drawHeartMask(0.8, 'coral', -0.5);

  // Subtle curved glossy amber highlight on left lobe
  fillEllipse(g, 22, 20, 4.2, 2.2, 'amber');
  fillCircle(g, 19.5, 23.5, 1.8, 'amber');

  // Crisp corner star sparkles
  fillTriangle(g, 12, 10, 14, 15, 10, 15, 'amber');
  fillTriangle(g, 52, 12, 54, 17, 50, 17, 'amber');
  return g;
}

function buildDuck64(): (ColorKey | null)[][] {
  const g = makeGrid();
  // Sky backdrop
  fillRect(g, 0, 0, 64, 40, 'purple');
  fillRect(g, 0, 14, 64, 26, 'pink');
  fillRect(g, 0, 28, 64, 14, 'coral');

  // Rolling distant green bank
  fillEllipse(g, 12, 40, 18, 9, 'green');
  fillEllipse(g, 54, 41, 18, 8, 'green');

  // Pond water waves
  fillRect(g, 0, 40, 64, 24, 'blue');
  for (let x = 0; x < 64; x++) {
    const wave1 = Math.round(44 + Math.sin(x * 0.35) * 1.6);
    const wave2 = Math.round(52 + Math.cos(x * 0.28) * 1.6);
    setPx(g, x, wave1, 'teal');
    setPx(g, x, wave1 + 1, 'teal');
    setPx(g, x, wave2, 'teal');
    setPx(g, x, wave2 + 1, 'teal');
  }

  // Duck tail + body
  fillTriangle(g, 12, 34, 22, 28, 22, 42, 'amber');
  fillEllipse(g, 31, 41, 17, 11, 'amber');
  fillEllipse(g, 29, 43, 10, 6, 'coral'); // wing shading

  // Duck head & tuft
  fillCircle(g, 41, 23, 10.5, 'amber');
  fillTriangle(g, 37, 11, 43, 14, 39, 17, 'amber');

  // Coral beak
  fillEllipse(g, 53, 24, 6.5, 3.2, 'coral');
  fillEllipse(g, 53, 25.5, 5, 1.5, 'pink');

  // Cute eye
  fillCircle(g, 44, 21, 2.8, 'blue');
  setPx(g, 45, 20, 'teal');

  // Green lily pad in foreground
  fillEllipse(g, 11, 56, 8, 3.8, 'green');
  fillCircle(g, 9, 53, 2.2, 'pink');
  return g;
}

function buildRocket64(): (ColorKey | null)[][] {
  const g = makeGrid();
  // Deep cosmic sky
  fillRect(g, 0, 0, 64, 64, 'blue');
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      if ((x * 37 + y * 17) % 109 === 0) {
        g[y][x] = (x + y) % 2 === 0 ? 'amber' : 'teal';
      }
    }
  }
  // Distant planet rings
  fillCircle(g, 52, 14, 6, 'purple');
  fillEllipse(g, 52, 14, 9, 2, 'pink');

  // Exhaust plume
  fillTriangle(g, 24, 46, 40, 46, 32, 62, 'coral');
  fillTriangle(g, 27, 46, 37, 46, 32, 57, 'amber');
  fillTriangle(g, 29, 46, 35, 46, 32, 53, 'pink');

  // Left & right fins
  fillTriangle(g, 22, 32, 22, 46, 10, 49, 'pink');
  fillTriangle(g, 42, 32, 42, 46, 54, 49, 'pink');
  fillTriangle(g, 22, 38, 22, 46, 14, 47, 'purple');
  fillTriangle(g, 42, 38, 42, 46, 50, 47, 'purple');

  // Rocket fuselage
  fillRoundedRect(g, 22, 16, 20, 30, 8, 'purple');
  fillRect(g, 24, 20, 16, 24, 'teal');
  fillRect(g, 28, 20, 8, 24, 'green');

  // Nosecone
  fillTriangle(g, 22, 20, 42, 20, 32, 4, 'coral');
  fillTriangle(g, 26, 20, 38, 20, 32, 9, 'pink');

  // Round viewport
  fillCircle(g, 32, 28, 6, 'blue');
  fillCircle(g, 32, 28, 4, 'amber');
  fillCircle(g, 30, 26, 1.4, 'teal');

  // Nozzle base
  fillRect(g, 25, 44, 14, 4, 'coral');
  return g;
}

function buildCrown64(): (ColorKey | null)[][] {
  const g = makeGrid();
  // Royal backdrop frame
  fillRect(g, 0, 0, 64, 64, 'purple');
  fillCircle(g, 31.5, 31.5, 29, 'blue');
  fillCircle(g, 31.5, 31.5, 24, 'teal');

  // Crown velvet cushion inside
  fillEllipse(g, 32, 27, 20, 11, 'pink');

  // 5 crown spikes
  fillTriangle(g, 8, 40, 20, 40, 11, 14, 'amber');
  fillTriangle(g, 16, 40, 30, 40, 22, 18, 'amber');
  fillTriangle(g, 22, 40, 42, 40, 32, 10, 'amber');
  fillTriangle(g, 34, 40, 48, 40, 42, 18, 'amber');
  fillTriangle(g, 44, 40, 56, 40, 53, 14, 'amber');

  // Lower golden band
  fillRoundedRect(g, 9, 36, 46, 16, 5, 'amber');
  fillRect(g, 10, 40, 44, 8, 'coral');
  fillRect(g, 10, 49, 44, 3, 'green');

  // Orbs on tips
  fillCircle(g, 11, 13, 3.2, 'coral');
  fillCircle(g, 22, 17, 2.8, 'teal');
  fillCircle(g, 32, 9, 4, 'pink');
  fillCircle(g, 42, 17, 2.8, 'teal');
  fillCircle(g, 53, 13, 3.2, 'coral');

  // Inlaid jewels along band
  fillCircle(g, 17, 44, 3.3, 'teal');
  fillCircle(g, 25, 44, 3.3, 'green');
  fillCircle(g, 32, 44, 4.2, 'purple');
  fillCircle(g, 39, 44, 3.3, 'green');
  fillCircle(g, 47, 44, 3.3, 'teal');
  fillCircle(g, 32, 30, 4.5, 'coral');
  return g;
}

function buildRobot64(): (ColorKey | null)[][] {
  const g = makeGrid();
  // Clean geometric backdrop
  fillRect(g, 0, 0, 64, 64, 'teal');
  fillRoundedRect(g, 4, 4, 56, 56, 10, 'blue');

  // Antenna
  fillRect(g, 30, 6, 4, 9, 'purple');
  fillCircle(g, 32, 6, 3.8, 'coral');

  // Ear pods
  fillRoundedRect(g, 8, 20, 7, 14, 3, 'pink');
  fillRoundedRect(g, 49, 20, 7, 14, 3, 'pink');

  // Helmet / Head
  fillRoundedRect(g, 14, 14, 36, 24, 7, 'purple');
  fillRoundedRect(g, 18, 19, 28, 14, 5, 'teal');

  // Eyes & smile
  fillCircle(g, 25, 25, 3.8, 'amber');
  fillCircle(g, 39, 25, 3.8, 'amber');
  setPx(g, 24, 24, 'pink');
  setPx(g, 38, 24, 'pink');
  fillRect(g, 28, 30, 8, 2, 'coral');

  // Neck
  fillRect(g, 26, 38, 12, 4, 'amber');

  // Shoulders & Arms
  fillRoundedRect(g, 8, 42, 10, 14, 4, 'green');
  fillRoundedRect(g, 46, 42, 10, 14, 4, 'green');

  // Torso
  fillRoundedRect(g, 18, 41, 28, 16, 5, 'coral');
  fillRoundedRect(g, 22, 45, 20, 9, 3, 'purple');
  fillCircle(g, 27, 49.5, 2.5, 'amber');
  fillCircle(g, 32, 49.5, 2.8, 'teal');
  fillCircle(g, 37, 49.5, 2.5, 'pink');

  // Boots
  fillRoundedRect(g, 20, 56, 10, 6, 2, 'green');
  fillRoundedRect(g, 34, 56, 10, 6, 2, 'green');
  return g;
}

function buildIsland64(): (ColorKey | null)[][] {
  const g = makeGrid();
  // Sunset sky stripes
  fillRect(g, 0, 0, 64, 14, 'purple');
  fillRect(g, 0, 14, 64, 12, 'pink');
  fillRect(g, 0, 26, 64, 14, 'coral');
  fillRect(g, 0, 38, 64, 6, 'amber');

  // Glowing sunset sun
  fillCircle(g, 46, 24, 11, 'amber');
  fillCircle(g, 46, 24, 7, 'coral');

  // Distant purple island hills
  fillTriangle(g, 0, 42, 24, 42, 10, 30, 'purple');
  fillTriangle(g, 12, 42, 34, 42, 22, 33, 'pink');

  // Deep ocean + turquoise reflections
  fillRect(g, 0, 42, 64, 22, 'blue');
  for (let x = 0; x < 64; x++) {
    const wy = Math.round(47 + Math.sin(x * 0.25) * 1.4);
    const wy2 = Math.round(55 + Math.cos(x * 0.3) * 1.5);
    setPx(g, x, wy, 'teal');
    setPx(g, x, wy + 1, 'teal');
    setPx(g, x, wy2, 'teal');
  }
  // Golden reflection streak under sun
  fillRect(g, 40, 43, 12, 3, 'amber');
  fillRect(g, 42, 48, 8, 2, 'coral');

  // Sandy island mound
  fillEllipse(g, 28, 49, 20, 7, 'amber');
  fillEllipse(g, 28, 47, 15, 4, 'coral');

  // Curved palm trunk
  for (let i = 0; i < 24; i++) {
    const tx = 27 - Math.sin((i / 24) * 1.4) * 6;
    const ty = 46 - i;
    fillRect(g, tx, ty, 4, 2, i % 4 < 2 ? 'coral' : 'purple');
  }

  // Lush green + teal palm fronds
  fillEllipse(g, 14, 20, 10, 3.6, 'green');
  fillEllipse(g, 28, 17, 10, 3.6, 'green');
  fillEllipse(g, 16, 15, 8, 3.2, 'teal');
  fillEllipse(g, 29, 23, 8, 3.2, 'teal');
  fillEllipse(g, 21, 25, 7, 3, 'green');
  fillCircle(g, 21, 22, 2.5, 'amber');
  return g;
}

/**
 * Shared library of 64x64 pixel-art levels using the 7-color palette:
 * coral, amber, green, teal, blue, purple, pink.
 */
export const SHARED_LEVELS: PixelLevelDefinition[] = [
  {
    id: 'heart',
    index: 0,
    name: 'Pixel Heart',
    width: GRID_SIZE,
    height: GRID_SIZE,
    buildGrid: buildHeart64,
  },
  {
    id: 'duck',
    index: 1,
    name: 'Sunny Duck',
    width: GRID_SIZE,
    height: GRID_SIZE,
    buildGrid: buildDuck64,
  },
  {
    id: 'rocket',
    index: 2,
    name: 'Star Hopper',
    width: GRID_SIZE,
    height: GRID_SIZE,
    buildGrid: buildRocket64,
  },
  {
    id: 'crown',
    index: 3,
    name: 'Royal Gem',
    width: GRID_SIZE,
    height: GRID_SIZE,
    buildGrid: buildCrown64,
  },
  {
    id: 'robot',
    index: 4,
    name: 'Chibi Bot',
    width: GRID_SIZE,
    height: GRID_SIZE,
    buildGrid: buildRobot64,
  },
  {
    id: 'island',
    index: 5,
    name: 'Sunset Isle',
    width: GRID_SIZE,
    height: GRID_SIZE,
    buildGrid: buildIsland64,
  },
];

const gridCache = new Map<string, ParsedPixelGrid>();

export function parsePixelGrid(
  levelIndex: number,
  levels: PixelLevelDefinition[] = SHARED_LEVELS,
): ParsedPixelGrid {
  const safeIdx = ((levelIndex % levels.length) + levels.length) % levels.length;
  const definition = levels[safeIdx];
  const cached = gridCache.get(definition.id);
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
  gridCache.set(definition.id, parsed);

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
