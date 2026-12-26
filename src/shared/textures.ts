import type Phaser from 'phaser';
import { COLOR_KEYS, drawColorGlyph, PALETTE } from './palette';

/**
 * Generates shared procedural textures reused across all block games:
 * - beveled pixel blocks (`block_<color>`)
 * - debris square (`particle_px`)
 * - glowing bolt (`bolt`)
 * - shockwave ring (`ring`)
 */
export function generateSharedTextures(scene: Phaser.Scene): void {
  const blockSize = 64;
  for (const key of COLOR_KEYS) {
    const entry = PALETTE[key];
    const texKey = `block_${key}`;
    if (scene.textures.exists(texKey)) continue;

    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(entry.dark, 1);
    g.fillRoundedRect(2, 2, blockSize - 4, blockSize - 4, 10);

    g.fillStyle(entry.color, 1);
    g.fillRoundedRect(2, 2, blockSize - 4, blockSize - 10, 9);

    g.fillStyle(entry.light, 0.45);
    g.fillRoundedRect(7, 6, blockSize - 14, 12, 5);

    g.fillStyle(0xffffff, 0.55);
    g.fillCircle(14, 12, 3.2);

    drawColorGlyph(g, entry.glyph, blockSize / 2, blockSize / 2 - 2, 10, 0xffffff, 0.22);

    g.lineStyle(2, 0x0f172a, 0.25);
    g.strokeRoundedRect(2, 2, blockSize - 4, blockSize - 4, 10);

    g.generateTexture(texKey, blockSize, blockSize);
    g.destroy();
  }

  if (!scene.textures.exists('particle_px')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(0, 0, 12, 12, 3);
    g.generateTexture('particle_px', 12, 12);
    g.destroy();
  }

  if (!scene.textures.exists('bolt')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xffffff, 0.35);
    g.fillCircle(12, 12, 11);
    g.fillStyle(0xffffff, 0.85);
    g.fillCircle(12, 12, 6.5);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(12, 12, 3.5);
    g.generateTexture('bolt', 24, 24);
    g.destroy();
  }

  if (!scene.textures.exists('ring')) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.lineStyle(4, 0xffffff, 1);
    g.strokeCircle(32, 32, 26);
    g.generateTexture('ring', 64, 64);
    g.destroy();
  }
}
