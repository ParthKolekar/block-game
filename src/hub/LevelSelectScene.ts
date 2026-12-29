import Phaser from 'phaser';
import { sound } from '../shared/audio';
import { UI_FONT } from '../shared/palette';
import { navigateToHub } from '../shared/routing';
import { loadClearedLevels } from '../shared/storage';
import type { PixelLevelDefinition } from '../shared/types';
import {
  addMiniPixelGridImage,
  createIconButton,
  createPillButton,
  drawBlueprintBackground,
} from '../shared/ui';

export interface LevelSelectConfig {
  sceneKey: string;
  gameId: string;
  gameSceneKey: string;
  defaultModeId: string;
  title: string;
  titleColor: string;
  beltTextureKey: string;
  beltAlpha: number;
  levels: readonly PixelLevelDefinition[];
  accentColor: number;
  selectedCardFill: number;
  playButtonTopColor: number;
  playButtonBottomColor: number;
}

const LEVELS_PER_PAGE = 6;

/**
 * Shared paginated 3×2 level-select scene used by level-based games.
 * Subclasses supply their theme/levels config and implement `createShowcase()`.
 */
export abstract class LevelSelectScene extends Phaser.Scene {
  private readonly cfg: LevelSelectConfig;
  private selectedLevel = 0;
  private currentPage = 0;
  private beltTiles: Phaser.GameObjects.TileSprite[] = [];

  constructor(config: LevelSelectConfig) {
    super(config.sceneKey);
    this.cfg = config;
  }

  /** Render the decorative game showcase between the title and the level grid. */
  protected abstract createShowcase(): void;

  /** Optional per-frame animation hook for showcase objects. */
  protected updateShowcase(_delta: number): void {}

  create(): void {
    const { width, height } = this.scale;
    const { cfg } = this;
    this.beltTiles = [];
    this.currentPage = Math.floor(this.selectedLevel / LEVELS_PER_PAGE);

    drawBlueprintBackground(this, width, height);

    const beltPositions = [70, 170, 270, 370, 470];
    for (const bx of beltPositions) {
      const tile = this.add.tileSprite(bx, height - 110, 82, 260, cfg.beltTextureKey);
      tile.setAlpha(cfg.beltAlpha);
      this.beltTiles.push(tile);
    }

    createIconButton(this, 40, 44, 'home', () => {
      sound.playTap();
      navigateToHub(this);
    });

    this.add
      .text(width / 2, 164, cfg.title, {
        fontFamily: UI_FONT,
        fontSize: '64px',
        fontStyle: 'bold',
        color: cfg.titleColor,
        stroke: '#0f172a',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.createShowcase();

    const clearedLevels = loadClearedLevels(cfg.gameId);
    const totalPages = Math.ceil(cfg.levels.length / LEVELS_PER_PAGE);
    const hasPagination = totalPages > 1;

    this.add
      .text(width / 2, hasPagination ? 370 : 376, 'SELECT LEVEL', {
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

    const pageContainer = this.add.container(0, 0);
    let cardEntries: { idx: number; bg: Phaser.GameObjects.Graphics }[] = [];

    const refreshSelection = () => {
      for (const entry of cardEntries) {
        const isSelected = entry.idx === this.selectedLevel;
        entry.bg.clear();
        entry.bg.fillStyle(isSelected ? cfg.selectedCardFill : 0x162033, 0.96);
        entry.bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 16);
        entry.bg.lineStyle(
          isSelected ? 3 : 1.5,
          isSelected ? cfg.accentColor : 0x334155,
          isSelected ? 1 : 0.7,
        );
        entry.bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 16);
      }
    };

    const pageLabel = hasPagination
      ? this.add
          .text(width / 2, 748, '', {
            fontFamily: UI_FONT,
            fontSize: '14px',
            fontStyle: 'bold',
            color: '#cbd5e1',
          })
          .setOrigin(0.5)
      : null;

    const renderPage = () => {
      pageContainer.removeAll(true);
      cardEntries = [];

      const pageStart = this.currentPage * LEVELS_PER_PAGE;
      const slice = cfg.levels.slice(pageStart, pageStart + LEVELS_PER_PAGE);
      pageLabel?.setText(`${this.currentPage + 1} / ${totalPages}`);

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

        const preview = addMiniPixelGridImage(this, level, 74, 74, 0, -18, cfg.gameId);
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

    if (hasPagination) {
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

      makePageBtn(width / 2 - 74, '<', -1);
      makePageBtn(width / 2 + 74, '>', 1);
    }

    renderPage();

    const playBtn = createPillButton(
      this,
      width / 2,
      hasPagination ? 826 : 796,
      292,
      66,
      'PLAY LEVEL',
      cfg.playButtonTopColor,
      cfg.playButtonBottomColor,
      '#ffffff',
      () => {
        sound.playDock();
        this.cameras.main.fadeOut(160, 10, 16, 28);
        this.time.delayedCall(160, () => {
          this.scene.start(cfg.gameSceneKey, {
            levelIndex: this.selectedLevel,
            modeId: cfg.defaultModeId,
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
    this.updateShowcase(delta);
    for (const tile of this.beltTiles) {
      tile.tilePositionY += delta * 0.04;
    }
  }
}
