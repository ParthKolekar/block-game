import Phaser from 'phaser';
import { sound } from '../../../shared/audio';
import { SHARED_LEVELS } from '../../../shared/levels';
import { COLOR_KEYS, UI_FONT } from '../../../shared/palette';
import { loadClearedLevels } from '../../../shared/storage';
import {
  addMiniPixelGridImage,
  createIconButton,
  createPillButton,
  drawBlueprintBackground,
} from '../../../shared/ui';
import { DEFAULT_MODE_ID } from '../modes';
import { DroneSprite } from '../objects/DroneSprite';
import { PIXEL_DRONES_TEX } from '../textures';

export const PIXEL_DRONES_GAME_ID = 'pixel-drones';

export const PIXEL_DRONES_SCENES = {
  menu: 'pixel-drones:menu',
  game: 'pixel-drones:game',
  result: 'pixel-drones:result',
} as const;

export class PixelDronesMenuScene extends Phaser.Scene {
  private selectedLevel = 0;
  private heroDrones: DroneSprite[] = [];
  private beltTiles: Phaser.GameObjects.TileSprite[] = [];

  constructor() {
    super(PIXEL_DRONES_SCENES.menu);
  }

  create(): void {
    const { width, height } = this.scale;
    this.heroDrones = [];
    this.beltTiles = [];

    drawBlueprintBackground(this, width, height);

    const beltPositions = [70, 170, 270, 370, 470];
    for (const bx of beltPositions) {
      const tile = this.add.tileSprite(bx, height - 110, 82, 260, PIXEL_DRONES_TEX.beltTile);
      tile.setAlpha(0.28);
      this.beltTiles.push(tile);
    }

    createIconButton(this, 40, 44, 'home', () => {
      sound.playTap();
      this.scene.start('HubScene');
    });

    this.add
      .text(width / 2, 136, 'PIXEL', {
        fontFamily: UI_FONT,
        fontSize: '58px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#0f172a',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 188, 'DRONES', {
        fontFamily: UI_FONT,
        fontSize: '48px',
        fontStyle: 'bold',
        color: '#ffb423',
        stroke: '#0f172a',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    // Floating showcase drones displaying all 7 palette colors
    const span = 68;
    const rowStartX = width / 2 - ((COLOR_KEYS.length - 1) * span) / 2;
    COLOR_KEYS.forEach((color, idx) => {
      const x = rowStartX + idx * span;
      const y = 304 + (idx % 2 === 0 ? -7 : 7);
      const drone = new DroneSprite(this, x, y, {
        id: idx + 1,
        color,
        ammo: 10 + (idx % 6),
        maxAmmo: 10 + (idx % 6),
      });
      drone.setBaseScale(0.6);
      drone.setRotorSpeed(0.24 + idx * 0.025);
      this.heroDrones.push(drone);

      this.tweens.add({
        targets: drone,
        y: y - 9,
        duration: 1150 + idx * 120,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    });

    const clearedLevels = loadClearedLevels(PIXEL_DRONES_GAME_ID);
    this.add
      .text(width / 2, 376, 'SELECT LEVEL', {
        fontFamily: UI_FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#64748b',
        letterSpacing: 2,
      })
      .setOrigin(0.5);

    const cardW = 148;
    const cardH = 152;
    const gapX = 16;
    const gapY = 16;
    const startX = width / 2 - cardW - gapX;
    const startY = 468;

    const cardBorders: Phaser.GameObjects.Graphics[] = [];

    const refreshSelection = () => {
      cardBorders.forEach((bg, idx) => {
        const isSelected = idx === this.selectedLevel;
        bg.clear();
        bg.fillStyle(isSelected ? 0x1e2d48 : 0x162033, 0.96);
        bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 16);
        bg.lineStyle(isSelected ? 3 : 1.5, isSelected ? 0x00cccb : 0x334155, isSelected ? 1 : 0.7);
        bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 16);
      });
    };

    SHARED_LEVELS.forEach((level, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const cx = startX + col * (cardW + gapX);
      const cy = startY + row * (cardH + gapY);

      const card = this.add.container(cx, cy);
      const bg = this.add.graphics();
      card.add(bg);
      cardBorders.push(bg);

      const preview = addMiniPixelGridImage(this, level, 74, 74, 0, -18);
      card.add(preview);

      card.add(
        this.add
          .text(0, 34, `${idx + 1}. ${level.name}`, {
            fontFamily: UI_FONT,
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#f1f5f9',
          })
          .setOrigin(0.5),
      );

      const isCleared = clearedLevels.has(level.id);
      if (isCleared) {
        card.add(
          this.add
            .text(0, 56, 'Cleared', {
              fontFamily: UI_FONT,
              fontSize: '12px',
              fontStyle: 'bold',
              color: '#00cccb',
            })
            .setOrigin(0.5),
        );
      }

      const zone = this.add.zone(0, 0, cardW, cardH).setInteractive({ useHandCursor: true });
      card.add(zone);
      zone.on('pointerdown', () => {
        sound.unlock();
        sound.playTap();
        this.selectedLevel = idx;
        refreshSelection();
        this.tweens.add({
          targets: card,
          scale: { from: 0.94, to: 1 },
          duration: 140,
          ease: 'Back.easeOut',
        });
      });
    });

    refreshSelection();

    const playBtn = createPillButton(
      this,
      width / 2,
      796,
      292,
      66,
      'PLAY LEVEL',
      0x34851c,
      0x1d540d,
      '#ffffff',
      () => {
        sound.playDock();
        this.cameras.main.fadeOut(160, 10, 16, 28);
        this.time.delayedCall(160, () => {
          this.scene.start(PIXEL_DRONES_SCENES.game, {
            levelIndex: this.selectedLevel,
            modeId: DEFAULT_MODE_ID,
          });
        });
      },
      '26px',
    );

    this.tweens.add({
      targets: playBtn,
      scale: { from: 1, to: 1.035 },
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.cameras.main.fadeIn(180, 10, 16, 28);
  }

  update(_time: number, delta: number): void {
    for (const drone of this.heroDrones) {
      drone.step(delta);
    }
    for (const tile of this.beltTiles) {
      tile.tilePositionY += delta * 0.04;
    }
  }
}
