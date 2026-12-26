import type Phaser from 'phaser';
import type { BlockGameDefinition } from './types';

const DEFAULT_TITLE = 'Block Games';

/** Matches a URL pathname like `/drones` or `/ants/` to a registered game. */
export function resolveGameByPath(
  games: readonly BlockGameDefinition[],
  pathname: string = window.location.pathname,
): BlockGameDefinition | undefined {
  const slug = pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (!slug) return undefined;
  return games.find((game) => game.id.toLowerCase() === slug);
}

export function syncDocumentTitle(title?: string): void {
  if (typeof document === 'undefined') return;
  document.title = title ?? DEFAULT_TITLE;
}

export function updateRoute(path: string, replace = false): void {
  if (typeof window === 'undefined') return;
  if (window.location.pathname === path) return;
  const method = replace ? 'replaceState' : 'pushState';
  window.history[method](null, '', path);
}

export function navigateToHub(scene: Phaser.Scene): void {
  updateRoute('/');
  syncDocumentTitle();
  scene.scene.start('HubScene');
}
