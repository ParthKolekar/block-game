import Phaser from 'phaser';
import { BLOCK_GAMES } from '../games/registry';
import { sound } from '../shared/audio';
import { COLOR_KEYS, PALETTE, UI_FONT } from '../shared/palette';
import { getClearedLevelCount } from '../shared/storage';
import { createPillButton, drawBlueprintBackground } from '../shared/ui';
import { syncDocumentTitle, updateRoute } from '../shared/routing';

export class HubScene extends Phaser.Scene {
  private previewUpdaters: Array<(delta: number) => void> = [];

  constructor() {
    super('HubScene');
  }

  create(): void {
    const { width, height } = this.scale;
    this.previewUpdaters = [];

    drawBlueprintBackground(this, width, height);

    // Subtle decorative 7-color palette blocks strip at top
    const decoColors = [...COLOR_KEYS];
    const centerIdx = (decoColors.length - 1) / 2;
    decoColors.forEach((c, i) => {
      const bx = width / 2 + (i - centerIdx) * 38;
      const b = this.add.image(bx, 74, `block_${c}`).setDisplaySize(26, 26).setAlpha(0.92);
      this.tweens.add({
        targets: b,
        y: 68,
        delay: i * 110,
        duration: 1100,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    });

    // Collection title
    this.add
      .text(width / 2, 134, 'BLOCK', {
        fontFamily: UI_FONT,
        fontSize: '58px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#0f172a',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 186, 'GAMES', {
        fontFamily: UI_FONT,
        fontSize: '46px',
        fontStyle: 'bold',
        color: '#38bdf8',
        stroke: '#0f172a',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 232, 'A collection of mobile-friendly pixel block puzzles', {
        fontFamily: UI_FONT,
        fontSize: '15px',
        color: '#94a3b8',
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 286, `CHOOSE A GAME  ·  ${BLOCK_GAMES.length} AVAILABLE`, {
        fontFamily: UI_FONT,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#64748b',
        letterSpacing: 1.8,
      })
      .setOrigin(0.5);

    // Featured single-card layout when 1 game exists; 2-column grid when more are added
    if (BLOCK_GAMES.length === 1) {
      this.renderFeaturedCard(BLOCK_GAMES[0], width / 2, 516, 444, 396);
      this.renderComingSoonBanner(width / 2, 796, 444, 108);
    } else {
      const multiRow = BLOCK_GAMES.length > 2;
      const cardW = 228;
      const cardH = multiRow ? 268 : 304;
      const gapX = 20;
      const gapY = multiRow ? 18 : 20;
      const startX = width / 2 - cardW / 2 - gapX / 2;
      const startY = multiRow ? 464 : 488;

      BLOCK_GAMES.forEach((game, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const cx = startX + col * (cardW + gapX);
        const cy = startY + row * (cardH + gapY);
        this.renderGridCard(game, cx, cy, cardW, cardH);
      });
    }

    this.cameras.main.fadeIn(180, 10, 16, 28);
  }

  private renderFeaturedCard(
    game: (typeof BLOCK_GAMES)[number],
    cx: number,
    cy: number,
    cardW: number,
    cardH: number,
  ): void {
    const card = this.add.container(cx, cy);

    const bg = this.add.graphics();
    bg.fillStyle(0x131e33, 0.96);
    bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 26);
    bg.lineStyle(2.5, game.accentColor, 0.85);
    bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 26);
    card.add(bg);

    // Inner preview stage
    const stage = this.add.graphics();
    stage.fillStyle(0x0b1220, 0.92);
    stage.fillRoundedRect(-cardW / 2 + 22, -cardH / 2 + 22, cardW - 44, 186, 18);
    stage.lineStyle(1.5, 0x334155, 0.7);
    stage.strokeRoundedRect(-cardW / 2 + 22, -cardH / 2 + 22, cardW - 44, 186, 18);
    card.add(stage);

    const previewContainer = this.add.container(0, -cardH / 2 + 115);
    card.add(previewContainer);
    const previewHandle = game.drawPreview?.(this, previewContainer, cardW - 60, 166);
    if (previewHandle?.update) {
      this.previewUpdaters.push(previewHandle.update);
    }

    // Game Title
    card.add(
      this.add
        .text(0, 56, game.title, {
          fontFamily: UI_FONT,
          fontSize: '28px',
          fontStyle: 'bold',
          color: '#f8fafc',
        })
        .setOrigin(0.5),
    );

    // Progress summary (levels cleared)
    const cleared = getClearedLevelCount(game.id);
    const totalLevels = game.levelCount;
    const meta =
      cleared > 0 ? `${cleared} / ${totalLevels} levels cleared` : `${totalLevels} levels ready`;
    card.add(
      this.add
        .text(0, 92, meta, {
          fontFamily: UI_FONT,
          fontSize: '13px',
          color: cleared > 0 ? '#00cccb' : '#94a3b8',
        })
        .setOrigin(0.5),
    );

    const playBtn = createPillButton(
      this,
      0,
      152,
      268,
      54,
      'PLAY',
      0x22c55e,
      0x16a34a,
      '#052e16',
      () => this.launchGame(game),
      '22px',
    );
    card.add(playBtn);

    this.tweens.add({
      targets: playBtn,
      scale: { from: 1, to: 1.03 },
      duration: 950,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private renderGridCard(
    game: (typeof BLOCK_GAMES)[number],
    cx: number,
    cy: number,
    cardW: number,
    cardH: number,
  ): void {
    const card = this.add.container(cx, cy);
    const bg = this.add.graphics();
    bg.fillStyle(0x131e33, 0.96);
    bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 20);
    bg.lineStyle(2, game.accentColor, 0.85);
    bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 20);
    card.add(bg);

    const stageH = cardH - 120;
    const stage = this.add.graphics();
    stage.fillStyle(0x0b1220, 0.9);
    stage.fillRoundedRect(-cardW / 2 + 14, -cardH / 2 + 14, cardW - 28, stageH, 14);
    stage.lineStyle(1.2, 0x334155, 0.65);
    stage.strokeRoundedRect(-cardW / 2 + 14, -cardH / 2 + 14, cardW - 28, stageH, 14);
    card.add(stage);

    const previewContainer = this.add.container(0, -cardH / 2 + 14 + stageH / 2);
    if (BLOCK_GAMES.length > 2) previewContainer.setScale(0.88);
    card.add(previewContainer);
    const handle = game.drawPreview?.(this, previewContainer, cardW - 44, stageH - 16);
    if (handle?.update) this.previewUpdaters.push(handle.update);

    card.add(
      this.add
        .text(0, cardH / 2 - 74, game.title, {
          fontFamily: UI_FONT,
          fontSize: '20px',
          fontStyle: 'bold',
          color: '#f8fafc',
        })
        .setOrigin(0.5),
    );

    let statusText = 'Tap to play';
    let statusColor = '#ffb423';
    if (!game.endless) {
      const cleared = getClearedLevelCount(game.id);
      if (cleared > 0) {
        statusText = `${cleared}/${game.levelCount} cleared`;
        statusColor = '#00cccb';
      }
    }

    card.add(
      this.add
        .text(0, cardH / 2 - 38, statusText, {
          fontFamily: UI_FONT,
          fontSize: '13px',
          fontStyle: 'bold',
          color: statusColor,
        })
        .setOrigin(0.5),
    );

    const zone = this.add.zone(0, 0, cardW, cardH).setInteractive({ useHandCursor: true });
    card.add(zone);
    zone.on('pointerdown', () => this.launchGame(game));
  }

  private renderComingSoonBanner(cx: number, cy: number, w: number, h: number): void {
    const box = this.add.container(cx, cy);
    const bg = this.add.graphics();
    bg.fillStyle(0x0f172a, 0.55);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 20);
    bg.lineStyle(1.8, 0x334155, 0.85);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 20);
    box.add(bg);

    // Subtle colored plus icon dots
    COLOR_KEYS.slice(0, 3).forEach((key, i) => {
      box.add(this.add.circle(-16 + i * 16, -24, 4.5, PALETTE[key].color, 0.65));
    });

    box.add(
      this.add
        .text(0, 8, 'MORE BLOCK GAMES COMING SOON', {
          fontFamily: UI_FONT,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#64748b',
          letterSpacing: 1.4,
        })
        .setOrigin(0.5),
    );
  }

  private launchGame(target: (typeof BLOCK_GAMES)[number]): void {
    sound.unlock();
    sound.playDock();
    updateRoute(`/${target.id}`);
    syncDocumentTitle(target.title);
    this.cameras.main.fadeOut(160, 10, 16, 28);
    this.time.delayedCall(160, () => {
      this.scene.start(target.entrySceneKey);
    });
  }

  update(_time: number, delta: number): void {
    for (const fn of this.previewUpdaters) {
      fn(delta);
    }
  }
}
