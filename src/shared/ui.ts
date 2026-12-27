import type Phaser from 'phaser';
import { sound } from './audio';
import { parsePixelGrid } from './levels';
import { PALETTE, UI_FONT } from './palette';
import type { PixelLevelDefinition } from './types';

export type IconButtonKind = 'back' | 'restart' | 'sound' | 'muted' | 'home';

/** Shared slate blueprint backdrop used by the hub and games for visual cohesion. */
export function drawBlueprintBackground(
  scene: Phaser.Scene,
  width: number,
  height: number,
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillGradientStyle(0x17223a, 0x17223a, 0x0b111f, 0x0b111f, 1);
  g.fillRect(0, 0, width, height);

  g.fillStyle(0x334155, 0.26);
  for (let y = 24; y < height; y += 36) {
    for (let x = 24; x < width; x += 36) {
      g.fillCircle(x, y, 1.4);
    }
  }
  return g;
}

/**
 * Renders a crisp mini preview of a 64x64 pixel-art level onto a cached Phaser
 * CanvasTexture and adds it as an Image to the given container.
 */
export function addMiniPixelGridImage(
  scene: Phaser.Scene,
  level: PixelLevelDefinition,
  targetWidth: number,
  targetHeight: number,
  centerX: number,
  centerY: number,
  texKeyPrefix: string,
): Phaser.GameObjects.Image {
  const texKey = `${texKeyPrefix}_preview_${level.id}`;
  if (!scene.textures.exists(texKey)) {
    const parsed = parsePixelGrid(level);
    const canvasTex = scene.textures.createCanvas(texKey, parsed.cols, parsed.rows);
    if (canvasTex) {
      const ctx = canvasTex.getContext();
      ctx.clearRect(0, 0, parsed.cols, parsed.rows);
      for (let r = 0; r < parsed.rows; r++) {
        for (let c = 0; c < parsed.cols; c++) {
          const color = parsed.cells[r][c];
          if (!color) continue;
          ctx.fillStyle = PALETTE[color].hex;
          ctx.fillRect(c, r, 1, 1);
        }
      }
      canvasTex.refresh();
      canvasTex.setFilter(1); // NEAREST for razor-sharp pixel art
    }
  }

  const img = scene.add.image(centerX, centerY, texKey);
  const scale = Math.min(targetWidth / level.width, targetHeight / level.height);
  img.setDisplaySize(level.width * scale, level.height * scale);
  return img;
}

export function createIconButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  icon: IconButtonKind,
  onClick: () => void,
): { container: Phaser.GameObjects.Container; redraw: (nextIcon: IconButtonKind) => void } {
  const container = scene.add.container(x, y);
  const bg = scene.add.graphics();
  bg.fillStyle(0x1e293b, 0.95);
  bg.fillRoundedRect(-20, -20, 40, 40, 12);
  bg.lineStyle(1.5, 0x475569, 0.75);
  bg.strokeRoundedRect(-20, -20, 40, 40, 12);
  container.add(bg);

  const iconGfx = scene.add.graphics();
  container.add(iconGfx);

  const drawIcon = (kind: IconButtonKind) => {
    iconGfx.clear();
    iconGfx.lineStyle(2.6, 0xe2e8f0, 1);
    if (kind === 'back') {
      iconGfx.beginPath();
      iconGfx.moveTo(4, -7);
      iconGfx.lineTo(-4, 0);
      iconGfx.lineTo(4, 7);
      iconGfx.strokePath();
    } else if (kind === 'home') {
      iconGfx.beginPath();
      iconGfx.moveTo(-8, 0);
      iconGfx.lineTo(0, -7);
      iconGfx.lineTo(8, 0);
      iconGfx.strokePath();
      iconGfx.strokeRect(-5.5, 0, 11, 7);
    } else if (kind === 'restart') {
      iconGfx.beginPath();
      iconGfx.arc(0, 0, 7.5, -Math.PI * 0.25, Math.PI * 1.45, false);
      iconGfx.strokePath();
      iconGfx.fillStyle(0xe2e8f0, 1);
      iconGfx.fillTriangle(4, -9.5, 10.5, -5, 4, -1);
    } else {
      iconGfx.fillStyle(0xe2e8f0, 1);
      iconGfx.fillRect(-8.5, -3.5, 4.5, 7);
      iconGfx.fillTriangle(-4, -3.5, 2, -8, 2, 8);
      iconGfx.fillTriangle(-4, 3.5, 2, -8, 2, 8);
      if (kind === 'sound') {
        iconGfx.lineStyle(2.2, 0x7dd3fc, 1);
        iconGfx.beginPath();
        iconGfx.arc(3, 0, 4.5, -0.7, 0.7);
        iconGfx.strokePath();
        iconGfx.beginPath();
        iconGfx.arc(3, 0, 8, -0.65, 0.65);
        iconGfx.strokePath();
      } else {
        iconGfx.lineStyle(2.5, 0xf87171, 1);
        iconGfx.lineBetween(5, -4.5, 11, 4.5);
        iconGfx.lineBetween(11, -4.5, 5, 4.5);
      }
    }
  };

  drawIcon(icon);

  const zone = scene.add.zone(0, 0, 44, 44).setInteractive({ useHandCursor: true });
  container.add(zone);
  zone.on('pointerdown', () => {
    sound.unlock();
    scene.tweens.add({
      targets: container,
      scale: { from: 0.9, to: 1 },
      duration: 120,
      ease: 'Back.easeOut',
    });
    onClick();
  });

  return { container, redraw: drawIcon };
}

export function createPillButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  label: string,
  topColor: number,
  bottomColor: number,
  textColor: string,
  onClick: () => void,
  fontSize = '22px',
): Phaser.GameObjects.Container {
  const container = scene.add.container(x, y);
  const halfW = width / 2;
  const halfH = height / 2;
  const radius = Math.min(22, height * 0.36);

  const g = scene.add.graphics();
  g.fillStyle(bottomColor, 1);
  g.fillRoundedRect(-halfW, -halfH + 4, width, height, radius);
  g.fillStyle(topColor, 1);
  g.fillRoundedRect(-halfW, -halfH, width, height - 4, radius);
  g.fillStyle(0xffffff, 0.16);
  g.fillRoundedRect(-halfW + 14, -halfH + 6, width - 28, Math.max(10, height * 0.25), 8);
  container.add(g);

  container.add(
    scene.add
      .text(0, -2, label, {
        fontFamily: UI_FONT,
        fontSize,
        fontStyle: 'bold',
        color: textColor,
        letterSpacing: 1,
      })
      .setOrigin(0.5),
  );

  const zone = scene.add.zone(0, 0, width, height).setInteractive({ useHandCursor: true });
  container.add(zone);
  zone.on('pointerdown', () => {
    sound.unlock();
    onClick();
  });

  return container;
}
