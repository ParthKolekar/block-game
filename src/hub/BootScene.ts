import Phaser from 'phaser';
import { BLOCK_GAMES } from '../games/registry';
import { generateSharedTextures } from '../shared/textures';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create(): void {
    generateSharedTextures(this);
    for (const game of BLOCK_GAMES) {
      game.registerTextures?.(this);
    }
    this.scene.start('HubScene');
  }
}
