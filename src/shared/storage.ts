const STORAGE_KEY = 'block_games_progress_v1';

interface AllGamesProgress {
  games: Record<string, { clearedLevels: string[] }>;
}

function readAll(): AllGamesProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { games: {} };
    const parsed = JSON.parse(raw) as Partial<AllGamesProgress>;
    return { games: parsed.games ?? {} };
  } catch {
    // Ignore storage errors (private browsing, quotas)
    return { games: {} };
  }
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
