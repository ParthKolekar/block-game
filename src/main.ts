import Phaser from 'phaser';
import { BLOCK_GAMES } from './games/registry';
import { BootScene } from './hub/BootScene';
import { HubScene } from './hub/HubScene';
import { ResultScene } from './shared/scenes/ResultScene';
import { resolveGameByPath, syncDocumentTitle } from './shared/routing';

const scenes: Phaser.Scene[] = [
  new BootScene(),
  new HubScene(),
  new ResultScene(),
  ...BLOCK_GAMES.flatMap((game) => game.createScenes()),
];

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-root',
  width: 540,
  height: 960,
  backgroundColor: '#101624',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  render: {
    antialias: true,
    pixelArt: false,
    roundPixels: false,
  },
  input: {
    activePointers: 3,
  },
  scene: scenes,
};

export const game = new Phaser.Game(config);

window.addEventListener('popstate', () => {
  if (!game.isBooted) return;
  const targetGame = resolveGameByPath(BLOCK_GAMES);
  const targetKey = targetGame?.entrySceneKey ?? 'HubScene';
  syncDocumentTitle(targetGame?.title);

  for (const active of game.scene.getScenes(true)) {
    const key = active.scene.key;
    if (key === 'BootScene' || key === targetKey) continue;
    game.scene.stop(key);
  }
  if (!game.scene.isActive(targetKey)) {
    game.scene.start(targetKey);
  }
});
