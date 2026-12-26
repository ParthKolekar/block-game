import Phaser from 'phaser';
import { BLOCK_GAMES } from '../games/registry';
import { resolveGameByPath, syncDocumentTitle } from '../shared/routing';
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

    const directGame = resolveGameByPath(BLOCK_GAMES);
    if (directGame) {
      syncDocumentTitle(directGame.title);
      this.scene.start(directGame.entrySceneKey);
      return;
    }

    syncDocumentTitle();
    this.scene.start('HubScene');
  }
}
