const STORAGE_KEY = 'block_games_progress_v1';
const LEGACY_PIXEL_DRONES_KEY = 'drone_blocks_progress_v1';

interface AllGamesProgress {
  games: Record<string, { clearedLevels: string[] }>;
}

function readAll(): AllGamesProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        games?: Record<string, { clearedLevels?: string[]; bestStars?: Record<string, number> }>;
      };
      const games: Record<string, { clearedLevels: string[] }> = {};
      for (const [id, data] of Object.entries(parsed.games ?? {})) {
        if (Array.isArray(data.clearedLevels)) {
          games[id] = { clearedLevels: data.clearedLevels };
        } else if (data.bestStars) {
          games[id] = { clearedLevels: Object.keys(data.bestStars) };
        }
      }
      return { games };
    }
    const legacyRaw = localStorage.getItem(LEGACY_PIXEL_DRONES_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as { bestStars?: Record<string, number> };
      const migrated: AllGamesProgress = {
        games: { 'pixel-drones': { clearedLevels: Object.keys(legacy.bestStars ?? {}) } },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch {
    // Ignore storage errors (private browsing, quotas)
  }
  return { games: {} };
}

export function loadClearedLevels(gameId: string): Set<string> {
  return new Set(readAll().games[gameId]?.clearedLevels ?? []);
}

export function markLevelCleared(gameId: string, levelId: string): void {
  try {
    const all = readAll();
    const game = all.games[gameId] ?? { clearedLevels: [] };
    if (!game.clearedLevels.includes(levelId)) {
      game.clearedLevels.push(levelId);
      all.games[gameId] = game;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    }
  } catch {
    // Ignore storage errors
  }
}

export function getClearedLevelCount(gameId: string): number {
  return loadClearedLevels(gameId).size;
}
