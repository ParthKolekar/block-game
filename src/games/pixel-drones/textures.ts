import type Phaser from 'phaser';
import { COLOR_KEYS, drawColorGlyph, PALETTE } from '../../shared/palette';

export const PIXEL_DRONES_TEX = {
  drone: (color: string) => `pd_drone_${color}`,
  rotor: 'pd_rotor',
  beltTile: 'pd_belt_tile',
} as const;

/** Generates procedural textures unique to Pixel Drones (`pd_` namespaced). */
export function registerPixelDronesTextures(scene: Phaser.Scene): void {
  const droneSize = 84;
  const cx = droneSize / 2;
  const cy = droneSize / 2;

  for (const key of COLOR_KEYS) {
    const entry = PALETTE[key];
    const texKey = PIXEL_DRONES_TEX.drone(key);
    if (scene.textures.exists(texKey)) continue;

    const g = scene.make.graphics({ x: 0, y: 0 });

    g.fillStyle(0x000000, 0.28);
    g.fillEllipse(cx, cy + 7, 62, 56);

    const armOffset = 23;
    const corners: [number, number][] = [
      [cx - armOffset, cy - armOffset],
      [cx + armOffset, cy - armOffset],
      [cx - armOffset, cy + armOffset],
      [cx + armOffset, cy + armOffset],
    ];
    g.lineStyle(9, 0x1e293b, 1);
    g.lineBetween(corners[0][0], corners[0][1], corners[3][0], corners[3][1]);
    g.lineBetween(corners[1][0], corners[1][1], corners[2][0], corners[2][1]);
    g.lineStyle(5, 0x475569, 1);
    g.lineBetween(corners[0][0], corners[0][1], corners[3][0], corners[3][1]);
    g.lineBetween(corners[1][0], corners[1][1], corners[2][0], corners[2][1]);

    for (const [rx, ry] of corners) {
      g.fillStyle(0x0f172a, 0.92);
      g.fillCircle(rx, ry, 14);
      g.lineStyle(2.5, entry.light, 0.72);
      g.strokeCircle(rx, ry, 12);
      g.fillStyle(0x334155, 1);
      g.fillCircle(rx, ry, 4.5);
    }

    g.fillStyle(0x0f172a, 1);
    g.fillRoundedRect(cx - 8, 6, 16, 20, 4);
    g.fillStyle(entry.light, 0.95);
    g.fillRoundedRect(cx - 4.5, 8, 9, 12, 2.5);

    g.fillStyle(entry.dark, 1);
    g.fillRoundedRect(cx - 24, cy - 21, 48, 46, 14);
    g.fillStyle(entry.color, 1);
    g.fillRoundedRect(cx - 24, cy - 24, 48, 44, 14);

    g.fillStyle(entry.light, 0.42);
    g.fillRoundedRect(cx - 17, cy - 20, 34, 11, 5.5);

    g.fillStyle(0x0f172a, 0.76);
    g.fillCircle(cx, cy - 1, 15.5);
    g.lineStyle(2.2, entry.light, 0.85);
    g.strokeCircle(cx, cy - 1, 15.5);

    drawColorGlyph(g, entry.glyph, cx, cy - 19, 3.8, 0xffffff, 0.75);

    g.generateTexture(texKey, droneSize, droneSize);
    g.destroy();
  }

  if (!scene.textures.exists(PIXEL_DRONES_TEX.rotor)) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xe2e8f0, 0.52);
    g.fillEllipse(14, 14, 24, 5.5);
    g.fillEllipse(14, 14, 5.5, 24);
    g.fillStyle(0xffffff, 0.85);
    g.fillCircle(14, 14, 3);
    g.generateTexture(PIXEL_DRONES_TEX.rotor, 28, 28);
    g.destroy();
  }

  if (!scene.textures.exists(PIXEL_DRONES_TEX.beltTile)) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0x1b2436, 1);
    g.fillRect(0, 0, 92, 48);

    g.fillStyle(0x26324a, 0.95);
    g.fillRect(4, 3, 84, 5);

    g.lineStyle(4, 0x3b4c6e, 0.72);
    g.beginPath();
    g.moveTo(22, 34);
    g.lineTo(46, 18);
    g.lineTo(70, 34);
    g.strokePath();

    g.fillStyle(0x0f172a, 0.75);
    g.fillRect(0, 0, 5, 48);
    g.fillRect(87, 0, 5, 48);

    g.generateTexture(PIXEL_DRONES_TEX.beltTile, 92, 48);
    g.destroy();
  }
}
