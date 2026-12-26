import type Phaser from 'phaser';
import { COLOR_KEYS, drawColorGlyph, PALETTE } from '../../shared/palette';

export const PIXEL_ANTS_TEX = {
  colony: (color: string) => `pa_colony_${color}`,
  ant: (color: string) => `pa_ant_${color}`,
  anthill: 'pa_anthill',
  beltTile: 'pa_belt_tile',
} as const;

/** Registers procedural textures unique to Pixel Ants (`pa_` namespaced). */
export function registerPixelAntsTextures(scene: Phaser.Scene): void {
  // 1. Colony spawner blocks per color (80x80)
  const size = 80;
  const cx = size / 2;
  const cy = size / 2;

  for (const key of COLOR_KEYS) {
    const entry = PALETTE[key];
    const texKey = PIXEL_ANTS_TEX.colony(key);
    if (!scene.textures.exists(texKey)) {
      const g = scene.make.graphics({ x: 0, y: 0 });

      // Drop shadow
      g.fillStyle(0x000000, 0.28);
      g.fillRoundedRect(8, 12, size - 16, size - 14, 15);

      // 3D lower lip
      g.fillStyle(entry.dark, 1);
      g.fillRoundedRect(8, 10, size - 16, size - 16, 14);

      // Main block face
      g.fillStyle(entry.color, 1);
      g.fillRoundedRect(8, 6, size - 16, size - 18, 13);

      // Top highlight edge
      g.fillStyle(entry.light, 0.38);
      g.fillRoundedRect(14, 10, size - 28, 10, 5);

      // Tiny ant-door notch at top center (where ants emerge!)
      g.fillStyle(0x0f172a, 0.85);
      g.fillCircle(cx, 12, 8);
      g.fillRect(cx - 8, 12, 16, 6);

      // Center badge circle for remaining ant count
      g.fillStyle(0x0f172a, 0.78);
      g.fillCircle(cx, cy + 4, 16.5);
      g.lineStyle(2.2, entry.light, 0.85);
      g.strokeCircle(cx, cy + 4, 16.5);

      // Accessibility glyph tucked below top door
      drawColorGlyph(g, entry.glyph, cx, cy - 16, 4.6, 0xffffff, 0.9);

      // Crisp outline
      g.lineStyle(2, 0x0f172a, 0.45);
      g.strokeRoundedRect(8, 6, size - 16, size - 18, 13);

      g.generateTexture(texKey, size, size);
      g.destroy();
    }

    // 2. Top-down ant sprite per color (facing UP = -Y, 24x30)
    const antKey = PIXEL_ANTS_TEX.ant(key);
    if (!scene.textures.exists(antKey)) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      const ax = 12;

      // 6 dark legs
      g.lineStyle(1.9, 0x090d16, 0.95);
      // Front legs
      g.lineBetween(ax - 3, 12, ax - 9, 8);
      g.lineBetween(ax + 3, 12, ax + 9, 8);
      // Middle legs
      g.lineBetween(ax - 3, 15, ax - 10, 15);
      g.lineBetween(ax + 3, 15, ax + 10, 15);
      // Rear legs
      g.lineBetween(ax - 3, 18, ax - 9, 23);
      g.lineBetween(ax + 3, 18, ax + 9, 23);

      // Antennae
      g.lineStyle(1.4, 0xf8fafc, 0.8);
      g.lineBetween(ax - 2, 7, ax - 5, 2);
      g.lineBetween(ax + 2, 7, ax + 5, 2);

      // Dark outline silhouette for crisp visibility against matching blocks
      g.fillStyle(0x090d16, 0.9);
      g.fillEllipse(ax, 21.5, 9.5, 11.5);
      g.fillEllipse(ax, 14.5, 6.5, 7);
      g.fillCircle(ax, 9, 4.8);

      // Colored abdomen, thorax, head
      g.fillStyle(entry.color, 1);
      g.fillEllipse(ax, 21.5, 7.2, 9.2);
      g.fillStyle(entry.light, 0.72);
      g.fillEllipse(ax - 1.2, 20, 2.8, 4);

      g.fillStyle(entry.dark, 1);
      g.fillEllipse(ax, 14.5, 4.6, 5.2);

      g.fillStyle(entry.color, 1);
      g.fillCircle(ax, 9, 3.6);

      // Tiny bright eyes
      g.fillStyle(0xffffff, 0.9);
      g.fillCircle(ax - 1.4, 8, 0.9);
      g.fillCircle(ax + 1.4, 8, 0.9);

      g.generateTexture(antKey, 24, 30);
      g.destroy();
    }
  }

  // 3. Sculpted earthy anthill mound (220x74)
  if (!scene.textures.exists(PIXEL_ANTS_TEX.anthill)) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    // Soft ground shadow
    g.fillStyle(0x000000, 0.35);
    g.fillEllipse(110, 56, 208, 30);

    // Outer mound base
    g.fillStyle(0x6b442a, 1);
    g.fillEllipse(110, 48, 196, 46);
    g.fillStyle(0x8c5a37, 1);
    g.fillEllipse(110, 40, 152, 42);
    g.fillStyle(0xa97142, 1);
    g.fillEllipse(110, 32, 102, 34);

    // Subtle sunlit ridge along top
    g.fillStyle(0xc88d55, 0.55);
    g.fillEllipse(104, 24, 62, 14);

    // Organic soil pebbles
    g.fillStyle(0x4b2e1b, 0.65);
    g.fillCircle(42, 48, 4);
    g.fillCircle(64, 38, 3);
    g.fillCircle(156, 40, 3.5);
    g.fillCircle(178, 50, 4);
    g.fillCircle(80, 52, 2.5);
    g.fillCircle(142, 52, 3);

    // Crater rim + dark tunnel entrance
    g.fillStyle(0x52321d, 1);
    g.fillEllipse(110, 30, 52, 20);
    g.fillStyle(0x0d0907, 1);
    g.fillEllipse(110, 31, 38, 13);

    // Subtle glowing amber invitation rim around tunnel
    g.lineStyle(1.8, 0xffb423, 0.42);
    g.strokeEllipse(110, 31, 42, 15);

    g.generateTexture(PIXEL_ANTS_TEX.anthill, 220, 74);
    g.destroy();
  }

  // 4. Warm earthy conveyor tread tile (92x48)
  if (!scene.textures.exists(PIXEL_ANTS_TEX.beltTile)) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0x211b17, 1);
    g.fillRect(0, 0, 92, 48);

    g.fillStyle(0x322821, 0.95);
    g.fillRect(4, 3, 84, 5);

    g.lineStyle(3.8, 0x6b523f, 0.72);
    g.beginPath();
    g.moveTo(22, 34);
    g.lineTo(46, 18);
    g.lineTo(70, 34);
    g.strokePath();

    g.fillStyle(0x120e0b, 0.8);
    g.fillRect(0, 0, 5, 48);
    g.fillRect(87, 0, 5, 48);

    g.generateTexture(PIXEL_ANTS_TEX.beltTile, 92, 48);
    g.destroy();
  }
}
