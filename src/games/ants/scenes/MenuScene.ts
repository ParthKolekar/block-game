import Phaser from 'phaser';
import { sound } from '../../../shared/audio';
import { COLOR_KEYS, UI_FONT } from '../../../shared/palette';
import { loadClearedLevels } from '../../../shared/storage';
import {
  addMiniPixelGridImage,
  createIconButton,
  createPillButton,
  drawBlueprintBackground,
} from '../../../shared/ui';
import { navigateToHub } from '../../../shared/routing';
import { ANT_LEVELS } from '../levels';
import { DEFAULT_ANT_MODE_ID } from '../modes';
import { ANTS_TEX } from '../textures';

export const ANTS_GAME_ID = 'ants';

export const ANTS_SCENES = {
  menu: 'ants:menu',
  game: 'ants:game',
  result: 'ants:result',
} as const;

const LEVELS_PER_PAGE = 6;

export class AntsMenuScene extends Phaser.Scene {
  private selectedLevel = 0;
  private currentPage = 0;
  private ants: { sprite: Phaser.GameObjects.Image; phase: number; speed: number }[] = [];
  private beltTiles: Phaser.GameObjects.TileSprite[] = [];

  constructor() {
    super(ANTS_SCENES.menu);
  }

  create(): void {
    const { width, height } = this.scale;
    this.ants = [];
    this.beltTiles = [];
    this.currentPage = Math.floor(this.selectedLevel / LEVELS_PER_PAGE);

    drawBlueprintBackground(this, width, height);

    const beltPositions = [70, 170, 270, 370, 470];
    for (const bx of beltPositions) {
      const tile = this.add.tileSprite(bx, height - 110, 82, 260, ANTS_TEX.beltTile);
      tile.setAlpha(0.32);
      this.beltTiles.push(tile);
    }

    createIconButton(this, 40, 44, 'home', () => {
      sound.playTap();
      navigateToHub(this);
    });

    this.add
      .text(width / 2, 164, 'ANTS', {
        fontFamily: UI_FONT,
        fontSize: '64px',
        fontStyle: 'bold',
        color: '#f46c46',
        stroke: '#0f172a',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    // Decorative anthill + scurrying showcase ants across all 7 accessible colors
    this.add.image(width / 2, 316, ANTS_TEX.anthill).setScale(0.76);
    const span = 62;
    const rowStartX = width / 2 - ((COLOR_KEYS.length - 1) * span) / 2;
    COLOR_KEYS.forEach((color, idx) => {
      const ant = this.add.image(rowStartX + idx * span, 280, ANTS_TEX.ant(color));
      ant.setScale(1.15);
      this.ants.push({ sprite: ant, phase: idx * 0.9, speed: 5 + (idx % 3) });
    });

    const clearedLevels = loadClearedLevels(ANTS_GAME_ID);
    this.add
      .text(width / 2, 370, 'SELECT LEVEL', {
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
    const totalPages = Math.ceil(ANT_LEVELS.length / LEVELS_PER_PAGE);

    const pageContainer = this.add.container(0, 0);
    let cardEntries: { idx: number; bg: Phaser.GameObjects.Graphics }[] = [];

    const refreshSelection = () => {
      for (const entry of cardEntries) {
        const isSelected = entry.idx === this.selectedLevel;
        entry.bg.clear();
        entry.bg.fillStyle(isSelected ? 0x2a1f18 : 0x162033, 0.96);
        entry.bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 16);
        entry.bg.lineStyle(
          isSelected ? 3 : 1.5,
          isSelected ? 0xf46c46 : 0x334155,
          isSelected ? 1 : 0.7,
        );
        entry.bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 16);
      }
    };

    const pageLabel = this.add
      .text(width / 2, 748, '', {
        fontFamily: UI_FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#cbd5e1',
      })
      .setOrigin(0.5);

    const renderPage = () => {
      pageContainer.removeAll(true);
      cardEntries = [];

      const pageStart = this.currentPage * LEVELS_PER_PAGE;
      const slice = ANT_LEVELS.slice(pageStart, pageStart + LEVELS_PER_PAGE);
      pageLabel.setText(`${this.currentPage + 1} / ${totalPages}`);

      slice.forEach((level, slotIdx) => {
        const idx = pageStart + slotIdx;
        const col = slotIdx % 3;
        const row = Math.floor(slotIdx / 3);
        const cx = startX + col * (cardW + gapX);
        const cy = startY + row * (cardH + gapY);

        const card = this.add.container(cx, cy);
        const bg = this.add.graphics();
        card.add(bg);
        cardEntries.push({ idx, bg });

        const preview = addMiniPixelGridImage(this, level, 74, 74, 0, -18, ANTS_GAME_ID);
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

        if (clearedLevels.has(level.id)) {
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

        pageContainer.add(card);
      });

      refreshSelection();
    };

    const makePageBtn = (x: number, symbol: string, delta: number) => {
      const btn = this.add.container(x, 748);
      const bg = this.add.graphics();
      bg.fillStyle(0x1e293b, 0.95);
      bg.fillRoundedRect(-26, -18, 52, 36, 10);
      bg.lineStyle(1.5, 0x475569, 0.8);
      bg.strokeRoundedRect(-26, -18, 52, 36, 10);
      btn.add(bg);
      btn.add(
        this.add
          .text(0, -1, symbol, {
            fontFamily: UI_FONT,
            fontSize: '20px',
            fontStyle: 'bold',
            color: '#f1f5f9',
          })
          .setOrigin(0.5),
      );
      const zone = this.add.zone(0, 0, 56, 40).setInteractive({ useHandCursor: true });
      btn.add(zone);
      zone.on('pointerdown', () => {
        sound.unlock();
        sound.playTap();
        this.currentPage = (this.currentPage + delta + totalPages) % totalPages;
        renderPage();
        this.tweens.add({
          targets: btn,
          scale: { from: 0.9, to: 1 },
          duration: 110,
          ease: 'Back.easeOut',
        });
      });
    };

    if (totalPages > 1) {
      makePageBtn(width / 2 - 74, '<', -1);
      makePageBtn(width / 2 + 74, '>', 1);
    }

    renderPage();

    const playBtn = createPillButton(
      this,
      width / 2,
      826,
      292,
      66,
      'PLAY LEVEL',
      0xf46c46,
      0xb84323,
      '#ffffff',
      () => {
        sound.playDock();
        this.cameras.main.fadeOut(160, 10, 16, 28);
        this.time.delayedCall(160, () => {
          this.scene.start(ANTS_SCENES.game, {
            levelIndex: this.selectedLevel,
            modeId: DEFAULT_ANT_MODE_ID,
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
    const dt = delta / 1000;
    for (const a of this.ants) {
      a.phase += dt * a.speed;
      a.sprite.rotation = Math.sin(a.phase * 1.4) * 0.22;
      a.sprite.y = 280 + Math.sin(a.phase) * 4;
    }
    for (const tile of this.beltTiles) {
      tile.tilePositionY += delta * 0.04;
    }
  }
}
