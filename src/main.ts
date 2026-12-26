import Phaser from 'phaser';
import { BLOCK_GAMES } from './games/registry';
import { BootScene } from './hub/BootScene';
import { HubScene } from './hub/HubScene';

const scenes: Phaser.Scene[] = [
  new BootScene(),
  new HubScene(),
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
