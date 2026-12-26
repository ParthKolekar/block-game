import type { ColorKey } from '../../shared/types';

export interface GridPoint {
  row: number;
  col: number;
}

const CARDINAL_DIRS: readonly [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const BORDER_STEP_COST = 1;
const INTERIOR_STEP_COST = 5;

/**
 * Shared edge-preferring cardinal (N/S/E/W) weighted Dijkstra over a padded
 * `(rows+2) x (cols+2)` grid whose 1-cell outer border ring is always open.
 * Outer-edge steps cost 1 and interior empty steps cost 5, so ants naturally
 * hug the perimeter edges and turn sharply inward without crossing solid blocks.
 */
function runEdgeWeightedSearch(
  grid: (ColorKey | null)[][],
  startRow: number,
  startCol: number,
  isGoalCell: (row: number, col: number) => boolean,
): GridPoint[] | null {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const pRows = rows + 2;
  const pCols = cols + 2;
  const total = pRows * pCols;

  const isOpen = (r: number, c: number): boolean => {
    if (r < -1 || r > rows || c < -1 || c > cols) return false;
    if (r === -1 || r === rows || c === -1 || c === cols) return true;
    return grid[r][c] === null;
  };

  const sr = Math.max(-1, Math.min(rows, startRow));
  const sc = Math.max(-1, Math.min(cols, startCol));
  if (!isOpen(sr, sc)) return null;

  const startIdx = (sr + 1) * pCols + (sc + 1);
  const dist = new Int32Array(total);
  dist.fill(1_000_000);
  const parent = new Int32Array(total);
  parent.fill(-1);
  const visited = new Uint8Array(total);

  const heapIdx: number[] = [startIdx];
  const heapDist: number[] = [0];
  dist[startIdx] = 0;

  const pushHeap = (idx: number, d: number) => {
    heapIdx.push(idx);
    heapDist.push(d);
    let i = heapIdx.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapDist[p] <= heapDist[i]) break;
      const ti = heapIdx[p];
      heapIdx[p] = heapIdx[i];
      heapIdx[i] = ti;
      const td = heapDist[p];
      heapDist[p] = heapDist[i];
      heapDist[i] = td;
      i = p;
    }
  };

  const popHeap = (): number => {
    const top = heapIdx[0];
    const lastI = heapIdx.pop()!;
    const lastD = heapDist.pop()!;
    if (heapIdx.length > 0) {
      heapIdx[0] = lastI;
      heapDist[0] = lastD;
      let i = 0;
      const n = heapIdx.length;
      while (true) {
        let best = i;
        const l = (i << 1) + 1;
        const r = l + 1;
        if (l < n && heapDist[l] < heapDist[best]) best = l;
        if (r < n && heapDist[r] < heapDist[best]) best = r;
        if (best === i) break;
        const ti = heapIdx[best];
        heapIdx[best] = heapIdx[i];
        heapIdx[i] = ti;
        const td = heapDist[best];
        heapDist[best] = heapDist[i];
        heapDist[i] = td;
        i = best;
      }
    }
    return top;
  };

  let goalIdx = -1;
  while (heapIdx.length > 0) {
    const cur = popHeap();
    if (visited[cur]) continue;
    visited[cur] = 1;

    const r = Math.floor(cur / pCols) - 1;
    const c = (cur % pCols) - 1;
    if (isGoalCell(r, c)) {
      goalIdx = cur;
      break;
    }

    const curD = dist[cur];
    for (let k = 0; k < 4; k++) {
      const nr = r + CARDINAL_DIRS[k][0];
      const nc = c + CARDINAL_DIRS[k][1];
      if (!isOpen(nr, nc)) continue;
      const nIdx = (nr + 1) * pCols + (nc + 1);
      if (visited[nIdx]) continue;
      const onBorder = nr === -1 || nr === rows || nc === -1 || nc === cols;
      const nd = curD + (onBorder ? BORDER_STEP_COST : INTERIOR_STEP_COST);
      if (nd < dist[nIdx]) {
        dist[nIdx] = nd;
        parent[nIdx] = cur;
        pushHeap(nIdx, nd);
      }
    }
  }

  if (goalIdx === -1) return null;

  const path: GridPoint[] = [];
  let p = goalIdx;
  while (p !== -1) {
    path.push({
      row: Math.floor(p / pCols) - 1,
      col: (p % pCols) - 1,
    });
    p = parent[p];
  }
  path.reverse();
  return path;
}

/**
 * Finds an edge-preferring cardinal path from a border entry cell to any open
 * 8-neighbor (cardinal or diagonal) of `(targetRow, targetCol)`.
 */
export function findEdgeCardinalPath(
  grid: (ColorKey | null)[][],
  targetRow: number,
  targetCol: number,
  startRow: number,
  startCol: number,
): GridPoint[] | null {
  return runEdgeWeightedSearch(grid, startRow, startCol, (r, c) => {
    const dr = Math.abs(r - targetRow);
    const dc = Math.abs(c - targetCol);
    return (dr !== 0 || dc !== 0) && dr <= 1 && dc <= 1;
  });
}

/**
 * Finds an edge-preferring cardinal path from a standing open cell back to the
 * bottom-center border exit `(exitRow, exitCol)`.
 */
export function findReturnToBorderPath(
  grid: (ColorKey | null)[][],
  fromRow: number,
  fromCol: number,
  exitRow: number,
  exitCol: number,
): GridPoint[] | null {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const er = Math.max(-1, Math.min(rows, exitRow));
  const ec = Math.max(-1, Math.min(cols, exitCol));
  return runEdgeWeightedSearch(grid, fromRow, fromCol, (r, c) => r === er && c === ec);
}
