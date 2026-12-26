import Phaser from 'phaser';
import { sound } from '../../../shared/audio';
import { computeExposedCells, computeExposedCells8, SHARED_LEVELS } from '../../../shared/levels';
import {
  COLOR_KEYS,
  createEmptyColorCounts,
  drawColorGlyph,
  PALETTE,
  UI_FONT,
} from '../../../shared/palette';
import { markLevelCleared } from '../../../shared/storage';
import type { ColorKey } from '../../../shared/types';
import { createIconButton, drawBlueprintBackground } from '../../../shared/ui';
import { ANT_GRID_SIZE, buildAntLevelInstance } from '../generator';
import { DEFAULT_ANT_MODE_ID, getAntMode } from '../modes';
import { ColonyBlockSprite } from '../objects/ColonyBlockSprite';
import { findEdgeCardinalPath, findReturnToBorderPath, type GridPoint } from '../pathfinding';
import { PIXEL_ANTS_TEX } from '../textures';
import type {
  AntGameSceneData,
  AntLevelInstance,
  AntModeConfig,
  AntResultSceneData,
} from '../types';
import { PIXEL_ANTS_GAME_ID, PIXEL_ANTS_SCENES } from './MenuScene';

interface SlotState {
  index: number;
  x: number;
  y: number;
  baseBg: Phaser.GameObjects.Graphics;
  colony: ColonyBlockSprite | null;
  arriving: boolean;
  despawning: boolean;
  cooldownMs: number;
  antsInFlight: number;
  priorityCell: number | null;
}

interface BeltVisual {
  index: number;
  x: number;
  tile: Phaser.GameObjects.TileSprite;
  queue: ColonyBlockSprite[];
  overflowText: Phaser.GameObjects.Text;
}

interface DragState {
  beltIndex: number;
  colony: ColonyBlockSprite;
  startX: number;
  startY: number;
  pointerStartX: number;
  pointerStartY: number;
  isDragging: boolean;
  hoveredSlotIndex: number | null;
}

interface WorldPoint {
  x: number;
  y: number;
}

interface AntEntity {
  color: ColorKey;
  sprite: Phaser.GameObjects.Image;
  crumb: Phaser.GameObjects.Rectangle | null;
  slotIndex: number;
  targetRow: number;
  targetCol: number;
  targetIdx: number;
  standRow: number;
  standCol: number;
  state: 'march' | 'eat' | 'return';
  waypoints: WorldPoint[];
  segIndex: number;
  segProgress: number;
  segLength: number;
  heading: number;
  totalDist: number;
  traveledDist: number;
  eatTimer: number;
  wigglePhase: number;
}

// Portrait 540x960 layout with the sculpted anthill clearly between the 32x32 grid and conveyor belts
const BOARD_RECT = { x: 64, y: 66, w: 412, h: 404 };
const COLOR_STRIP_Y = 486;
const ANTHILL_POS = { x: 270, y: 540 };
const SLOT_ROW_Y = 626;
const SLOT_SIZE = { w: 86, h: 80 };
const BELT_TOP_Y = 684;
const BELT_HEIGHT = 262;
const BELT_WIDTH = 86;
const BELT_ITEM_GAP = 68;
const MAX_VISIBLE_BELT_ITEMS = 3;

const BOARD_TEX_KEY = 'pa_live_board_canvas';
const HINT_TEX_KEY = 'pa_live_hint_canvas';

export class PixelAntsGameScene extends Phaser.Scene {
  private levelIndex = 0;
  private modeId = DEFAULT_ANT_MODE_ID;
  private mode!: AntModeConfig;
  private level!: AntLevelInstance;

  private rows = ANT_GRID_SIZE;
  private cols = ANT_GRID_SIZE;
  private grid: (ColorKey | null)[][] = [];
  private reservedCells = new Uint8Array(ANT_GRID_SIZE * ANT_GRID_SIZE);
  private exposedMatrix: boolean[][] = [];
  private exposedDirty = true;
  private hintDirty = true;
  private lastActiveColorMask = -1;

  private exposedByColor: Record<ColorKey, number[]> = {
    coral: [],
    amber: [],
    green: [],
    teal: [],
    blue: [],
    purple: [],
    pink: [],
  };

  private boardOriginX = 0;
  private boardOriginY = 0;
  private cellSize = 12;
  private boardTex!: Phaser.Textures.CanvasTexture;
  private hintTex!: Phaser.Textures.CanvasTexture;
  private hintImage!: Phaser.GameObjects.Image;
  private boardTexNeedsRefresh = false;

  private slots: SlotState[] = [];
  private belts: BeltVisual[] = [];
  private ants: AntEntity[] = [];
  private dragState: DragState | null = null;

  private progressFill!: Phaser.GameObjects.Graphics;
  private progressText!: Phaser.GameObjects.Text;
  private antCapFill!: Phaser.GameObjects.Graphics;
  private antCapText!: Phaser.GameObjects.Text;
  private anthillImage!: Phaser.GameObjects.Image;
  private colorCountTexts = new Map<ColorKey, Phaser.GameObjects.Text>();
  private colorRemaining: Record<ColorKey, number> = createEmptyColorCounts();

  private remainingTotal = 0;
  private blocksEaten = 0;
  private coloniesDeployed = 0;
  private startTimeMs = 0;
  private gameOver = false;
  private jamTimerMs = 0;
  private pulsePhase = 0;
  private particleEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor() {
    super(PIXEL_ANTS_SCENES.game);
  }

  private pack(row: number, col: number): number {
    return row * this.cols + col;
  }

  init(data: AntGameSceneData): void {
    this.levelIndex = Math.max(0, Math.min(SHARED_LEVELS.length - 1, data?.levelIndex ?? 0));
    this.modeId = data?.modeId ?? DEFAULT_ANT_MODE_ID;
    this.mode = getAntMode(this.modeId);
  }

  create(): void {
    const { width, height } = this.scale;

    this.colorCountTexts.clear();
    this.slots = [];
    this.belts = [];
    this.ants = [];
    this.dragState = null;
    this.blocksEaten = 0;
    this.coloniesDeployed = 0;
    this.gameOver = false;
    this.jamTimerMs = 0;
    this.exposedDirty = true;
    this.hintDirty = true;
    this.lastActiveColorMask = -1;
    this.boardTexNeedsRefresh = false;
    this.startTimeMs = this.time.now;

    this.level = buildAntLevelInstance(this.levelIndex, this.mode.beltCount);
    this.rows = this.level.rows;
    this.cols = this.level.cols;
    this.grid = this.level.cells.map((r) => [...r]);
    this.reservedCells = new Uint8Array(this.rows * this.cols);
    this.colorRemaining = { ...this.level.colorCounts };
    this.remainingTotal = this.level.totalBlocks;

    drawBlueprintBackground(this, width, height);
    this.createHud();
    this.createBoard();
    this.createColorStrip();
    this.createAnthill();
    this.drawSlotDeck(width);
    this.createSlots();
    this.createBelts();

    this.particleEmitter = this.add.particles(0, 0, 'particle_px', {
      emitting: false,
      lifespan: { min: 180, max: 360 },
      speed: { min: 35, max: 130 },
      angle: { min: 0, max: 360 },
      scale: { start: 0.55, end: 0 },
      gravityY: 280,
      alpha: { start: 0.95, end: 0 },
    });
    this.particleEmitter.setDepth(48);

    this.input.on('pointermove', this.handlePointerMove, this);
    this.input.on('pointerup', this.handlePointerUp, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off('pointermove', this.handlePointerMove, this);
      this.input.off('pointerup', this.handlePointerUp, this);
    });

    this.refreshExposedMatrix();
    this.refreshSlotVisuals();
    this.refreshBeltReadyStates();
    this.updateAntCapMeter();
    this.cameras.main.fadeIn(180, 10, 16, 28);
  }

  private createHud(): void {
    const { width } = this.scale;

    createIconButton(this, 38, 34, 'back', () => {
      sound.playTap();
      this.scene.start(PIXEL_ANTS_SCENES.menu);
    });

    this.add
      .text(width / 2 - 12, 20, `${this.levelIndex + 1}. ${this.level.definition.name}`, {
        fontFamily: UI_FONT,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0.5);

    const barX = width / 2 - 140;
    const barY = 39;
    const barW = 256;
    const barH = 15;
    const barBg = this.add.graphics();
    barBg.fillStyle(0x0f172a, 0.95);
    barBg.fillRoundedRect(barX, barY, barW, barH, 7.5);
    barBg.lineStyle(1.4, 0x334155, 0.8);
    barBg.strokeRoundedRect(barX, barY, barW, barH, 7.5);

    this.progressFill = this.add.graphics();
    this.progressText = this.add
      .text(barX + barW / 2, barY + barH / 2, `0 / ${this.level.totalBlocks}`, {
        fontFamily: UI_FONT,
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#0f172a',
        strokeThickness: 2,
      })
      .setOrigin(0.5);
    this.updateProgressBar();

    createIconButton(this, width - 88, 34, 'restart', () => {
      sound.playTap();
      this.scene.restart({ levelIndex: this.levelIndex, modeId: this.modeId });
    });

    const muteBtn = createIconButton(
      this,
      width - 38,
      34,
      sound.isMuted() ? 'muted' : 'sound',
      () => {
        const nowMuted = sound.toggleMute();
        muteBtn.redraw(nowMuted ? 'muted' : 'sound');
        if (!nowMuted) sound.playTap();
      },
    );
  }

  private updateProgressBar(): void {
    const { width } = this.scale;
    const barX = width / 2 - 140;
    const barY = 39;
    const barW = 256;
    const barH = 15;
    const ratio = this.level.totalBlocks > 0 ? this.blocksEaten / this.level.totalBlocks : 1;

    this.progressFill.clear();
    if (ratio > 0) {
      this.progressFill.fillStyle(0xf46c46, 1);
      this.progressFill.fillRoundedRect(
        barX + 2,
        barY + 2,
        Math.max(8, (barW - 4) * ratio),
        barH - 4,
        6,
      );
      this.progressFill.fillStyle(0xffd87a, 0.25);
      this.progressFill.fillRoundedRect(
        barX + 4,
        barY + 3,
        Math.max(4, (barW - 8) * ratio),
        4,
        2,
      );
    }
    this.progressText.setText(`${this.blocksEaten} / ${this.level.totalBlocks}`);
  }

  private createBoard(): void {
    const { x, y, w, h } = BOARD_RECT;
    const boardBg = this.add.graphics();
    boardBg.fillStyle(0x0a101d, 0.96);
    boardBg.fillRoundedRect(x, y, w, h, 18);
    boardBg.lineStyle(2, 0x334155, 0.85);
    boardBg.strokeRoundedRect(x, y, w, h, 18);

    const pad = 16;
    this.cellSize = Math.floor(Math.min((w - pad * 2) / this.cols, (h - pad * 2) / this.rows));
    const gridW = this.cellSize * this.cols;
    const gridH = this.cellSize * this.rows;
    this.boardOriginX = Math.floor(x + (w - gridW) / 2);
    this.boardOriginY = Math.floor(y + (h - gridH) / 2);

    // Visible 1-cell outer marching track around all 4 edges of the 32x32 image
    boardBg.fillStyle(0x1f1915, 0.9);
    boardBg.fillRect(
      this.boardOriginX - this.cellSize,
      this.boardOriginY - this.cellSize,
      gridW + this.cellSize * 2,
      gridH + this.cellSize * 2,
    );
    boardBg.lineStyle(1, 0x6b523f, 0.45);
    boardBg.strokeRect(
      this.boardOriginX - this.cellSize,
      this.boardOriginY - this.cellSize,
      gridW + this.cellSize * 2,
      gridH + this.cellSize * 2,
    );

    boardBg.fillStyle(0x131d30, 0.72);
    boardBg.fillRect(this.boardOriginX, this.boardOriginY, gridW, gridH);

    if (this.textures.exists(BOARD_TEX_KEY)) this.textures.remove(BOARD_TEX_KEY);
    const createdBoard = this.textures.createCanvas(BOARD_TEX_KEY, gridW, gridH);
    if (!createdBoard) throw new Error('Failed to create ant board CanvasTexture');
    this.boardTex = createdBoard;
    this.boardTex.setFilter(1);

    const ctx = this.boardTex.getContext();
    const cs = this.cellSize;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const color = this.grid[r][c];
        if (!color) continue;
        const entry = PALETTE[color];
        const px = c * cs;
        const py = r * cs;
        ctx.fillStyle = entry.hex;
        ctx.fillRect(px, py, cs, cs);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(px, py, cs, 2);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(px, py + cs - 2, cs, 2);
        ctx.fillRect(px + cs - 2, py, 2, cs);
      }
    }
    this.boardTex.refresh();

    this.add
      .image(this.boardOriginX + gridW / 2, this.boardOriginY + gridH / 2, BOARD_TEX_KEY)
      .setDepth(14);

    if (this.textures.exists(HINT_TEX_KEY)) this.textures.remove(HINT_TEX_KEY);
    const createdHint = this.textures.createCanvas(HINT_TEX_KEY, this.cols, this.rows);
    if (!createdHint) throw new Error('Failed to create ant hint CanvasTexture');
    this.hintTex = createdHint;
    this.hintTex.setFilter(1);
    this.hintImage = this.add
      .image(this.boardOriginX + gridW / 2, this.boardOriginY + gridH / 2, HINT_TEX_KEY)
      .setDisplaySize(gridW, gridH)
      .setDepth(20);

    const boardZone = this.add
      .zone(this.boardOriginX + gridW / 2, this.boardOriginY + gridH / 2, gridW, gridH)
      .setInteractive({ useHandCursor: true })
      .setDepth(24);
    boardZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      const col = Math.floor((pointer.x - this.boardOriginX) / this.cellSize);
      const row = Math.floor((pointer.y - this.boardOriginY) / this.cellSize);
      if (row >= 0 && row < this.rows && col >= 0 && col < this.cols) {
        this.handleBlockTap(row, col);
      }
    });
  }

  private createColorStrip(): void {
    const activeColors = COLOR_KEYS.filter((c) => this.level.colorCounts[c] > 0);
    const pillW = 68;
    const gap = 6;
    const totalW = activeColors.length * pillW + (activeColors.length - 1) * gap;
    const startX = this.scale.width / 2 - totalW / 2 + pillW / 2;

    activeColors.forEach((color, idx) => {
      const px = startX + idx * (pillW + gap);
      const entry = PALETTE[color];
      const pill = this.add.container(px, COLOR_STRIP_Y);

      const bg = this.add.graphics();
      bg.fillStyle(0x0f172a, 0.92);
      bg.fillRoundedRect(-pillW / 2, -12, pillW, 24, 12);
      bg.lineStyle(1.3, entry.color, 0.72);
      bg.strokeRoundedRect(-pillW / 2, -12, pillW, 24, 12);
      pill.add(bg);

      const glyphGfx = this.add.graphics();
      drawColorGlyph(glyphGfx, entry.glyph, -18, 0, 6.8, entry.color, 1);
      pill.add(glyphGfx);

      const txt = this.add
        .text(8, 0, String(this.colorRemaining[color]), {
          fontFamily: UI_FONT,
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#f8fafc',
        })
        .setOrigin(0.5);
      pill.add(txt);
      this.colorCountTexts.set(color, txt);
    });
  }

  private createAnthill(): void {
    // Subtle earthy runway connecting the anthill between belts and grid
    const runway = this.add.graphics().setDepth(4);
    runway.fillStyle(0x2a1d14, 0.55);
    runway.fillRoundedRect(14, ANTHILL_POS.y - 36, this.scale.width - 28, 72, 22);
    runway.lineStyle(1.4, 0x6b442a, 0.65);
    runway.strokeRoundedRect(14, ANTHILL_POS.y - 36, this.scale.width - 28, 72, 22);

    this.anthillImage = this.add
      .image(ANTHILL_POS.x, ANTHILL_POS.y, PIXEL_ANTS_TEX.anthill)
      .setDepth(18);

    // Compact Active Ants capacity gauge on the right side of the anthill band
    this.add
      .text(86, ANTHILL_POS.y - 12, 'ACTIVE ANTS', {
        fontFamily: UI_FONT,
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#cbd5e1',
        letterSpacing: 1.1,
      })
      .setOrigin(0.5)
      .setDepth(22);

    const meterBg = this.add.graphics().setDepth(21);
    meterBg.fillStyle(0x0f172a, 0.92);
    meterBg.fillRoundedRect(32, ANTHILL_POS.y + 1, 108, 16, 8);
    meterBg.lineStyle(1.3, 0x6b442a, 0.85);
    meterBg.strokeRoundedRect(32, ANTHILL_POS.y + 1, 108, 16, 8);

    this.antCapFill = this.add.graphics().setDepth(22);
    this.antCapText = this.add
      .text(86, ANTHILL_POS.y + 9, `0 / ${this.mode.maxActiveAnts}`, {
        fontFamily: UI_FONT,
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#f8fafc',
        stroke: '#0f172a',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(23);

    // Right side label
    this.add
      .text(454, ANTHILL_POS.y, 'ANTHILL', {
        fontFamily: UI_FONT,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ffd87a',
        letterSpacing: 1.1,
      })
      .setOrigin(0.5)
      .setDepth(22);
  }

  private updateAntCapMeter(): void {
    const count = this.ants.length;
    const cap = this.mode.maxActiveAnts;
    const ratio = Math.min(1, count / cap);

    let fillColor = 0x00cccb;
    if (ratio >= 1) fillColor = 0xe52d6d;
    else if (ratio >= 0.72) fillColor = 0xffb423;

    this.antCapFill.clear();
    if (ratio > 0) {
      this.antCapFill.fillStyle(fillColor, 1);
      this.antCapFill.fillRoundedRect(34, ANTHILL_POS.y + 3, Math.max(8, 104 * ratio), 12, 6);
    }
    this.antCapText.setText(`${count} / ${cap}`);
  }

  private drawSlotDeck(width: number): void {
    const g = this.add.graphics();
    g.fillStyle(0x0d1526, 0.85);
    g.fillRoundedRect(14, SLOT_ROW_Y - 46, width - 28, 92, 20);
    g.lineStyle(1.5, 0x334155, 0.65);
    g.strokeRoundedRect(14, SLOT_ROW_Y - 46, width - 28, 92, 20);
  }

  private createSlots(): void {
    const count = this.mode.slotCount;
    const gap = 14;
    const totalW = count * SLOT_SIZE.w + (count - 1) * gap;
    const startX = this.scale.width / 2 - totalW / 2 + SLOT_SIZE.w / 2;

    for (let i = 0; i < count; i++) {
      const sx = startX + i * (SLOT_SIZE.w + gap);
      const baseBg = this.add.graphics().setDepth(8);

      this.add
        .text(sx, SLOT_ROW_Y + 31, `${i + 1}`, {
          fontFamily: UI_FONT,
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#475569',
        })
        .setOrigin(0.5)
        .setDepth(9);

      this.slots.push({
        index: i,
        x: sx,
        y: SLOT_ROW_Y,
        baseBg,
        colony: null,
        arriving: false,
        despawning: false,
        cooldownMs: 0,
        antsInFlight: 0,
        priorityCell: null,
      });
    }
  }

  private createBelts(): void {
    const count = this.mode.beltCount;
    const gap = 14;
    const totalW = count * BELT_WIDTH + (count - 1) * gap;
    const startX = this.scale.width / 2 - totalW / 2 + BELT_WIDTH / 2;

    for (let i = 0; i < count; i++) {
      const bx = startX + i * (BELT_WIDTH + gap);

      const frame = this.add.graphics().setDepth(2);
      frame.fillStyle(0x0f0c0a, 0.96);
      frame.fillRoundedRect(
        bx - BELT_WIDTH / 2 - 3,
        BELT_TOP_Y - 4,
        BELT_WIDTH + 6,
        BELT_HEIGHT + 8,
        16,
      );
      frame.lineStyle(2, 0x523c2d, 0.85);
      frame.strokeRoundedRect(
        bx - BELT_WIDTH / 2 - 3,
        BELT_TOP_Y - 4,
        BELT_WIDTH + 6,
        BELT_HEIGHT + 8,
        16,
      );

      const tile = this.add
        .tileSprite(
          bx,
          BELT_TOP_Y + BELT_HEIGHT / 2,
          BELT_WIDTH - 4,
          BELT_HEIGHT - 6,
          PIXEL_ANTS_TEX.beltTile,
        )
        .setDepth(4);

      const lip = this.add.graphics().setDepth(6);
      lip.fillStyle(0xffb423, 0.28);
      lip.fillRoundedRect(bx - 30, BELT_TOP_Y - 2, 60, 5, 2.5);

      const overflowText = this.add
        .text(bx, BELT_TOP_Y + BELT_HEIGHT - 16, '', {
          fontFamily: UI_FONT,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffd87a',
          backgroundColor: '#1a120d',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(0.5)
        .setDepth(26);

      const queue: ColonyBlockSprite[] = [];
      const specs = this.level.belts[i] ?? [];
      specs.forEach((spec, posIdx) => {
        const dy = this.beltItemY(posIdx);
        const col = new ColonyBlockSprite(this, bx, dy, spec);
        col.setDepth(20 - posIdx * 0.2);
        col.setVisible(posIdx < MAX_VISIBLE_BELT_ITEMS);
        col.setAlpha(posIdx === 0 ? 1 : Math.max(0.45, 0.85 - posIdx * 0.16));
        col.setScale(posIdx === 0 ? 0.92 : Math.max(0.68, 0.82 - posIdx * 0.06));
        this.bindColonyInput(col);
        queue.push(col);
      });

      this.belts.push({ index: i, x: bx, tile, queue, overflowText });
      this.updateBeltOverflow(i);
    }
  }

  private beltItemY(posIdx: number): number {
    return BELT_TOP_Y + 42 + posIdx * BELT_ITEM_GAP;
  }

  private updateBeltOverflow(beltIndex: number): void {
    const belt = this.belts[beltIndex];
    const extra = belt.queue.length - MAX_VISIBLE_BELT_ITEMS;
    if (extra > 0) {
      belt.overflowText.setText(`+${extra}`);
      belt.overflowText.setVisible(true);
    } else {
      belt.overflowText.setVisible(false);
    }
  }

  private bindColonyInput(colony: ColonyBlockSprite): void {
    colony.hitArea.setInteractive({ useHandCursor: true });
    colony.hitArea.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.gameOver || this.dragState) return;
      sound.unlock();

      const found = this.findColonyInBelts(colony);
      if (!found) return;
      if (found.posIdx !== 0) {
        sound.playError();
        this.tweens.add({
          targets: colony,
          x: colony.x + 4,
          duration: 45,
          yoyo: true,
          repeat: 2,
        });
        return;
      }

      if (!this.getFirstEmptySlot()) {
        sound.playError();
        this.pulseSlotsFullWarning();
        return;
      }

      sound.playTap();
      this.dragState = {
        beltIndex: found.beltIndex,
        colony,
        startX: colony.x,
        startY: colony.y,
        pointerStartX: pointer.x,
        pointerStartY: pointer.y,
        isDragging: false,
        hoveredSlotIndex: null,
      };
    });
  }

  private findColonyInBelts(colony: ColonyBlockSprite): { beltIndex: number; posIdx: number } | null {
    for (let bi = 0; bi < this.belts.length; bi++) {
      const idx = this.belts[bi].queue.indexOf(colony);
      if (idx !== -1) return { beltIndex: bi, posIdx: idx };
    }
    return null;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragState || this.gameOver || !this.mode.allowDragToSlot) return;
    const dist = Math.hypot(
      pointer.x - this.dragState.pointerStartX,
      pointer.y - this.dragState.pointerStartY,
    );
    if (!this.dragState.isDragging && dist > 16) {
      this.dragState.isDragging = true;
      this.dragState.colony.setDepth(60);
      this.dragState.colony.setScale(0.98);
    }
    if (this.dragState.isDragging) {
      this.dragState.colony.setPosition(pointer.x, pointer.y);
      this.dragState.hoveredSlotIndex = this.findClosestEmptySlotIndex(pointer.x, pointer.y, 76);
      this.refreshSlotVisuals();
    }
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.dragState) return;
    const state = this.dragState;
    this.dragState = null;

    if (this.gameOver) {
      this.returnColonyToBelt(state);
      return;
    }

    if (!state.isDragging) {
      const slot = this.getFirstEmptySlot();
      if (slot) this.deployColonyToSlot(state.beltIndex, state.colony, slot);
      else {
        sound.playError();
        this.pulseSlotsFullWarning();
      }
      this.refreshSlotVisuals();
      return;
    }

    const slotIdx = this.findClosestEmptySlotIndex(pointer.x, pointer.y, 82);
    if (slotIdx !== null) {
      this.deployColonyToSlot(state.beltIndex, state.colony, this.slots[slotIdx]);
    } else {
      this.returnColonyToBelt(state);
    }
    this.refreshSlotVisuals();
  }

  private returnColonyToBelt(state: DragState): void {
    state.colony.setDepth(20);
    this.tweens.add({
      targets: state.colony,
      x: state.startX,
      y: state.startY,
      scale: 0.92,
      duration: 180,
      ease: 'Back.easeOut',
    });
  }

  private getFirstEmptySlot(): SlotState | null {
    for (const slot of this.slots) {
      if (!slot.colony && !slot.arriving) return slot;
    }
    return null;
  }

  private findClosestEmptySlotIndex(x: number, y: number, maxDist: number): number | null {
    let bestIdx: number | null = null;
    let bestDist = maxDist;
    for (const slot of this.slots) {
      if (slot.colony || slot.arriving) continue;
      const d = Math.hypot(x - slot.x, y - slot.y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = slot.index;
      }
    }
    return bestIdx;
  }

  private pulseSlotsFullWarning(): void {
    for (const slot of this.slots) {
      this.tweens.add({
        targets: slot.baseBg,
        alpha: { from: 0.5, to: 1 },
        duration: 110,
        yoyo: true,
        repeat: 1,
      });
    }
  }

  private deployColonyToSlot(beltIndex: number, colony: ColonyBlockSprite, slot: SlotState): void {
    const belt = this.belts[beltIndex];
    const qIdx = belt.queue.indexOf(colony);
    if (qIdx === -1) return;

    belt.queue.splice(qIdx, 1);
    colony.hitArea.disableInteractive();
    colony.setReadyHighlight(false);
    colony.setDepth(38);
    colony.setAlpha(1);

    slot.colony = colony;
    slot.arriving = true;
    slot.despawning = false;
    slot.cooldownMs = 100;
    slot.priorityCell = null;
    this.coloniesDeployed++;
    this.jamTimerMs = 0;

    sound.playDock();

    this.tweens.add({
      targets: colony,
      x: slot.x,
      y: slot.y - 2,
      scale: 0.9,
      duration: 190,
      ease: 'Back.easeOut',
      onComplete: () => {
        slot.arriving = false;
        colony.setDepth(30);
        this.refreshSlotVisuals();
      },
    });

    belt.queue.forEach((other, posIdx) => {
      const targetY = this.beltItemY(posIdx);
      const isVisible = posIdx < MAX_VISIBLE_BELT_ITEMS;
      other.setVisible(isVisible);
      other.setDepth(20 - posIdx * 0.2);
      if (isVisible) {
        this.tweens.add({
          targets: other,
          y: targetY,
          alpha: posIdx === 0 ? 1 : Math.max(0.45, 0.85 - posIdx * 0.16),
          scale: posIdx === 0 ? 0.92 : Math.max(0.68, 0.82 - posIdx * 0.06),
          duration: 190,
          ease: 'Cubic.easeOut',
        });
      } else {
        other.setPosition(belt.x, targetY);
      }
    });

    this.updateBeltOverflow(beltIndex);
    this.refreshBeltReadyStates();
    this.refreshSlotVisuals();
  }

  private handleBlockTap(row: number, col: number): void {
    if (this.gameOver || !this.mode.allowManualTarget) return;
    const color = this.grid[row][col];
    if (!color) return;

    const idx = this.pack(row, col);
    if (this.reservedCells[idx]) return;
    if (!this.isCellTargetable(row, col)) return;

    const matching = this.slots.filter(
      (s) => s.colony && !s.despawning && s.colony.color === color,
    );
    if (matching.length === 0) return;

    matching.sort((a, b) => a.cooldownMs - b.cooldownMs);
    matching[0].priorityCell = idx;
    sound.playTap();
  }

  private cellToWorld(row: number, col: number): { px: number; py: number } {
    return {
      px: this.boardOriginX + (col + 0.5) * this.cellSize,
      py: this.boardOriginY + (row + 0.5) * this.cellSize,
    };
  }

  private refreshExposedMatrix(): void {
    this.exposedMatrix =
      this.mode.targetingRule === 'exposed-8'
        ? computeExposedCells8(this.grid)
        : computeExposedCells(this.grid);
    this.exposedDirty = false;
    this.hintDirty = true;

    for (const c of COLOR_KEYS) this.exposedByColor[c].length = 0;

    if (this.mode.targetingRule === 'any') {
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const color = this.grid[r][c];
          if (color) this.exposedByColor[color].push(this.pack(r, c));
        }
      }
    } else if (this.mode.targetingRule === 'bottom') {
      for (let c = 0; c < this.cols; c++) {
        for (let r = this.rows - 1; r >= 0; r--) {
          const color = this.grid[r][c];
          if (color) {
            this.exposedByColor[color].push(this.pack(r, c));
            break;
          }
        }
      }
    } else {
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const color = this.grid[r][c];
          if (color && this.exposedMatrix[r][c]) {
            this.exposedByColor[color].push(this.pack(r, c));
          }
        }
      }
    }
  }

  private isCellTargetable(row: number, col: number): boolean {
    if (!this.grid[row]?.[col]) return false;
    if (this.mode.targetingRule === 'any') return true;
    if (this.mode.targetingRule === 'bottom') {
      for (let r = this.rows - 1; r > row; r--) {
        if (this.grid[r][col] !== null) return false;
      }
      return true;
    }
    return Boolean(this.exposedMatrix[row]?.[col]);
  }

  private compressWaypoints(points: WorldPoint[]): WorldPoint[] {
    if (points.length <= 2) return points;
    const out: WorldPoint[] = [points[0]];
    for (let i = 1; i < points.length - 1; i++) {
      const prev = out[out.length - 1];
      const cur = points[i];
      const next = points[i + 1];
      const sameX = Math.abs(prev.x - cur.x) < 0.5 && Math.abs(cur.x - next.x) < 0.5;
      const sameY = Math.abs(prev.y - cur.y) < 0.5 && Math.abs(cur.y - next.y) < 0.5;
      if (Math.abs(prev.x - cur.x) < 0.5 && Math.abs(prev.y - cur.y) < 0.5) continue;
      if (!sameX && !sameY) out.push(cur);
    }
    const last = points[points.length - 1];
    const tail = out[out.length - 1];
    if (Math.abs(tail.x - last.x) >= 0.5 || Math.abs(tail.y - last.y) >= 0.5) {
      out.push(last);
    }
    return out;
  }

  private gridPathToWorld(gridPath: GridPoint[]): WorldPoint[] {
    return gridPath.map((p) => {
      const { px, py } = this.cellToWorld(p.row, p.col);
      return { x: px, y: py };
    });
  }

  private computePathLength(points: WorldPoint[]): number {
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    }
    return Math.max(1, total);
  }

  private findTargetForColony(
    slot: SlotState,
  ): { row: number; col: number; idx: number; gridPath: GridPoint[] } | null {
    const colony = slot.colony;
    if (!colony) return null;

    const entryCol = Math.max(
      -1,
      Math.min(this.cols, Math.floor((slot.x - this.boardOriginX) / this.cellSize)),
    );

    if (slot.priorityCell !== null && !this.reservedCells[slot.priorityCell]) {
      const pr = Math.floor(slot.priorityCell / this.cols);
      const pc = slot.priorityCell % this.cols;
      if (this.grid[pr]?.[pc] === colony.color && this.isCellTargetable(pr, pc)) {
        const path = findEdgeCardinalPath(this.grid, pr, pc, this.rows, entryCol);
        if (path) {
          const idx = slot.priorityCell;
          slot.priorityCell = null;
          return { row: pr, col: pc, idx, gridPath: path };
        }
      }
      slot.priorityCell = null;
    }

    // Score exposed matching cells by proximity to the outer board edges (and slot)
    const candidates = this.exposedByColor[colony.color];
    const scored: { row: number; col: number; idx: number; score: number }[] = [];

    for (let i = 0; i < candidates.length; i++) {
      const idx = candidates[i];
      if (this.reservedCells[idx]) continue;
      const r = Math.floor(idx / this.cols);
      const c = idx % this.cols;
      if (this.grid[r][c] !== colony.color) continue;
      const { px, py } = this.cellToWorld(r, c);
      const d2 = (px - slot.x) ** 2 + (py - slot.y) ** 2;
      scored.push({ row: r, col: c, idx, score: d2 });
    }

    scored.sort((a, b) => a.score - b.score);

    for (let i = 0; i < scored.length; i++) {
      const cand = scored[i];
      const path = findEdgeCardinalPath(this.grid, cand.row, cand.col, this.rows, entryCol);
      if (path) {
        return { row: cand.row, col: cand.col, idx: cand.idx, gridPath: path };
      }
    }

    return null;
  }

  private spawnAntFromSlot(
    slot: SlotState,
    target: { row: number; col: number; idx: number; gridPath: GridPoint[] },
  ): void {
    const colony = slot.colony;
    if (!colony) return;

    this.reservedCells[target.idx] = 1;
    const remaining = colony.spec.antsLeft - 1;
    colony.updateCount(remaining);
    slot.cooldownMs = this.mode.spawnIntervalMs;
    slot.antsInFlight++;

    const startX = slot.x;
    const startY = slot.y - 26;
    const boardPoints = this.gridPathToWorld(target.gridPath);
    const entryWorld = boardPoints[0];

    // Strict cardinal lead-in from colony pad up to the outer marching border
    const rawWaypoints: WorldPoint[] = [
      { x: startX, y: startY },
      { x: startX, y: entryWorld.y },
      { x: entryWorld.x, y: entryWorld.y },
      ...boardPoints.slice(1),
    ];
    const waypoints = this.compressWaypoints(rawWaypoints);
    const standPoint = target.gridPath[target.gridPath.length - 1];
    const firstSegLen =
      waypoints.length >= 2
        ? Math.hypot(waypoints[1].x - waypoints[0].x, waypoints[1].y - waypoints[0].y)
        : 1;

    const sprite = this.add.image(startX, startY, PIXEL_ANTS_TEX.ant(colony.color));
    sprite.setScale(0.82);
    sprite.setDepth(36);

    this.ants.push({
      color: colony.color,
      sprite,
      crumb: null,
      slotIndex: slot.index,
      targetRow: target.row,
      targetCol: target.col,
      targetIdx: target.idx,
      standRow: standPoint.row,
      standCol: standPoint.col,
      state: 'march',
      waypoints,
      segIndex: 0,
      segProgress: 0,
      segLength: Math.max(1, firstSegLen),
      heading: 0,
      totalDist: this.computePathLength(waypoints),
      traveledDist: 0,
      eatTimer: this.mode.eatDurationMs,
      wigglePhase: Math.random() * Math.PI * 2,
    });

    this.updateAntCapMeter();
    sound.playShoot();

    if (remaining <= 0) {
      this.despawnColonyBlock(slot, 120);
    }
  }

  private finishEatingBlock(ant: AntEntity): void {
    const color = this.grid[ant.targetRow]?.[ant.targetCol];
    if (color) {
      const palette = PALETTE[color];
      const { px, py } = this.cellToWorld(ant.targetRow, ant.targetCol);

      this.grid[ant.targetRow][ant.targetCol] = null;
      this.reservedCells[ant.targetIdx] = 0;
      this.exposedDirty = true;

      const ctx = this.boardTex.getContext();
      ctx.clearRect(
        ant.targetCol * this.cellSize,
        ant.targetRow * this.cellSize,
        this.cellSize,
        this.cellSize,
      );
      this.boardTexNeedsRefresh = true;

      this.remainingTotal = Math.max(0, this.remainingTotal - 1);
      this.blocksEaten++;
      this.colorRemaining[color] = Math.max(0, this.colorRemaining[color] - 1);
      const countTxt = this.colorCountTexts.get(color);
      if (countTxt) countTxt.setText(String(this.colorRemaining[color]));
      this.updateProgressBar();

      this.particleEmitter.setParticleTint(palette.color);
      this.particleEmitter.explode(4, px, py);
      sound.playBlockPop();

      const crumb = this.add.rectangle(ant.sprite.x, ant.sprite.y, 6.5, 6.5, palette.color, 1);
      crumb.setStrokeStyle(1, 0x0f172a, 0.7);
      crumb.setDepth(37);
      ant.crumb = crumb;
    } else {
      this.reservedCells[ant.targetIdx] = 0;
    }

    // Strictly cardinal return path hugging the board edges back to the central anthill
    const exitCol = Math.max(
      0,
      Math.min(this.cols - 1, Math.floor((ANTHILL_POS.x - this.boardOriginX) / this.cellSize)),
    );
    const returnGrid = findReturnToBorderPath(
      this.grid,
      ant.standRow,
      ant.standCol,
      this.rows,
      exitCol,
    );
    const exitWorld = this.cellToWorld(this.rows, exitCol);
    const anthillTarget = { x: ANTHILL_POS.x, y: ANTHILL_POS.y - 6 };

    const rawReturn: WorldPoint[] = returnGrid
      ? [
          ...this.gridPathToWorld(returnGrid),
          { x: ANTHILL_POS.x, y: exitWorld.py },
          anthillTarget,
        ]
      : [
          { x: ant.sprite.x, y: ant.sprite.y },
          { x: ant.sprite.x, y: exitWorld.py },
          { x: ANTHILL_POS.x, y: exitWorld.py },
          anthillTarget,
        ];

    const waypoints = this.compressWaypoints(rawReturn);
    ant.state = 'return';
    ant.waypoints = waypoints;
    ant.segIndex = 0;
    ant.segProgress = 0;
    ant.segLength =
      waypoints.length >= 2
        ? Math.max(1, Math.hypot(waypoints[1].x - waypoints[0].x, waypoints[1].y - waypoints[0].y))
        : 1;
    ant.totalDist = this.computePathLength(waypoints);
    ant.traveledDist = 0;

    if (this.remainingTotal === 0 && !this.gameOver) {
      this.triggerVictory();
    }
  }

  private despawnAntAtAnthill(ant: AntEntity, index: number): void {
    const slot = this.slots[ant.slotIndex];
    if (slot) slot.antsInFlight = Math.max(0, slot.antsInFlight - 1);

    // Subtle anthill gulp bounce
    this.tweens.add({
      targets: this.anthillImage,
      scaleX: 1.04,
      scaleY: 0.96,
      duration: 75,
      yoyo: true,
      ease: 'Quad.easeOut',
    });

    if (ant.crumb) {
      ant.crumb.destroy();
      ant.crumb = null;
    }
    ant.sprite.destroy();
    this.ants.splice(index, 1);
    this.updateAntCapMeter();
  }

  private despawnColonyBlock(slot: SlotState, delayMs = 0): void {
    const colony = slot.colony;
    if (!colony || slot.despawning) return;
    slot.despawning = true;

    this.time.delayedCall(delayMs, () => {
      const palette = PALETTE[colony.color];
      sound.playDespawn();

      const ring = this.add
        .image(colony.x, colony.y, 'ring')
        .setTint(palette.light)
        .setScale(0.35)
        .setDepth(44);
      this.tweens.add({
        targets: ring,
        scale: 1.25,
        alpha: 0,
        duration: 240,
        ease: 'Cubic.easeOut',
        onComplete: () => ring.destroy(),
      });

      this.tweens.add({
        targets: colony,
        scale: 0,
        alpha: 0,
        duration: 150,
        ease: 'Back.easeIn',
        onComplete: () => {
          colony.destroy();
          slot.colony = null;
          slot.despawning = false;
          slot.arriving = false;
          slot.priorityCell = null;
          this.refreshBeltReadyStates();
          this.refreshSlotVisuals();
        },
      });
    });
  }

  private refreshBeltReadyStates(): void {
    const hasEmpty = Boolean(this.getFirstEmptySlot());
    for (const belt of this.belts) {
      belt.queue.forEach((colony, idx) => {
        colony.setReadyHighlight(idx === 0 && hasEmpty && !this.gameOver);
      });
    }
  }

  private refreshSlotVisuals(): void {
    const allFull = this.slots.every((s) => s.colony !== null);
    const isJamRisk = allFull && this.jamTimerMs > 180;

    for (const slot of this.slots) {
      const bg = slot.baseBg;
      bg.clear();

      const isHover = this.dragState?.hoveredSlotIndex === slot.index;
      let strokeColor = 0x334155;
      let strokeAlpha = 0.85;
      let fillColor = 0x162033;
      let strokeWidth = 2;

      if (isHover) {
        strokeColor = 0xffb423;
        strokeAlpha = 1;
        fillColor = 0x2c2017;
        strokeWidth = 3.5;
      } else if (slot.colony) {
        const entry = PALETTE[slot.colony.color];
        if (isJamRisk) {
          strokeColor = 0xe52d6d;
          strokeAlpha = 0.95;
          fillColor = 0x2c141d;
          strokeWidth = 3;
        } else {
          strokeColor = entry.color;
          strokeAlpha = 0.85;
          fillColor = 0x1a263d;
          strokeWidth = 2.6;
        }
      }

      bg.fillStyle(fillColor, 0.95);
      bg.fillRoundedRect(
        slot.x - SLOT_SIZE.w / 2,
        slot.y - SLOT_SIZE.h / 2,
        SLOT_SIZE.w,
        SLOT_SIZE.h,
        15,
      );
      bg.lineStyle(strokeWidth, strokeColor, strokeAlpha);
      bg.strokeRoundedRect(
        slot.x - SLOT_SIZE.w / 2,
        slot.y - SLOT_SIZE.h / 2,
        SLOT_SIZE.w,
        SLOT_SIZE.h,
        15,
      );

      if (!slot.colony) {
        bg.lineStyle(1.8, isHover ? 0xffd87a : 0x475569, isHover ? 0.9 : 0.45);
        bg.strokeRoundedRect(slot.x - 21, slot.y - 21, 42, 42, 9);
      }
    }
  }

  private getActiveColorMask(): number {
    let mask = 0;
    for (const slot of this.slots) {
      if (slot.colony && !slot.despawning && slot.colony.spec.antsLeft > 0) {
        const bit = COLOR_KEYS.indexOf(slot.colony.color);
        if (bit >= 0) mask |= 1 << bit;
      }
    }
    return mask;
  }

  private refreshHintOverlay(mask: number): void {
    const ctx = this.hintTex.getContext();
    ctx.clearRect(0, 0, this.cols, this.rows);

    if (mask !== 0 && !this.gameOver) {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < COLOR_KEYS.length; i++) {
        if ((mask & (1 << i)) === 0) continue;
        const list = this.exposedByColor[COLOR_KEYS[i]];
        for (let k = 0; k < list.length; k++) {
          const idx = list[k];
          ctx.fillRect(idx % this.cols, Math.floor(idx / this.cols), 1, 1);
        }
      }
    }

    this.hintTex.refresh();
    this.lastActiveColorMask = mask;
    this.hintDirty = false;
  }

  private triggerVictory(): void {
    this.gameOver = true;
    sound.playWin();

    const cx = BOARD_RECT.x + BOARD_RECT.w / 2;
    const cy = BOARD_RECT.y + BOARD_RECT.h / 2;
    COLOR_KEYS.forEach((color, idx) => {
      this.time.delayedCall(idx * 80, () => {
        this.particleEmitter.setParticleTint(PALETTE[color].color);
        this.particleEmitter.explode(14, cx + (idx - 3) * 44, cy + (idx % 2 === 0 ? -36 : 24));
      });
    });

    markLevelCleared(PIXEL_ANTS_GAME_ID, this.level.definition.id);

    const payload: AntResultSceneData = {
      victory: true,
      levelIndex: this.levelIndex,
      modeId: this.modeId,
      blocksEaten: this.blocksEaten,
      totalBlocks: this.level.totalBlocks,
      coloniesDeployed: this.coloniesDeployed,
      elapsedMs: this.time.now - this.startTimeMs,
    };

    this.time.delayedCall(620, () => {
      this.scene.launch(PIXEL_ANTS_SCENES.result, payload);
    });
  }

  private triggerJam(): void {
    this.gameOver = true;
    sound.playJam();
    this.refreshSlotVisuals();

    const payload: AntResultSceneData = {
      victory: false,
      levelIndex: this.levelIndex,
      modeId: this.modeId,
      blocksEaten: this.blocksEaten,
      totalBlocks: this.level.totalBlocks,
      coloniesDeployed: this.coloniesDeployed,
      elapsedMs: this.time.now - this.startTimeMs,
    };

    this.time.delayedCall(450, () => {
      this.scene.launch(PIXEL_ANTS_SCENES.result, payload);
    });
  }

  private hasAnyValidBeltTarget(): boolean {
    const validColors = new Set<ColorKey>();
    for (const color of COLOR_KEYS) {
      if (this.exposedByColor[color].length > 0) validColors.add(color);
    }
    if (validColors.size === 0) return false;
    for (const belt of this.belts) {
      for (const colony of belt.queue) {
        if (validColors.has(colony.color)) return true;
      }
    }
    return false;
  }

  update(_time: number, delta: number): void {
    const dt = delta / 1000;
    this.pulsePhase += dt;

    for (const belt of this.belts) {
      belt.tile.tilePositionY += delta * 0.045;
    }

    if (this.boardTexNeedsRefresh) {
      this.boardTex.refresh();
      this.boardTexNeedsRefresh = false;
    }

    if (this.exposedDirty) {
      this.refreshExposedMatrix();
    }

    // 1. Update all live ants moving strictly cardinally along edge highways & empty cells
    for (let i = this.ants.length - 1; i >= 0; i--) {
      const ant = this.ants[i];
      ant.wigglePhase += dt * 18;

      if (ant.state === 'march' || ant.state === 'return') {
        const speed = ant.state === 'return' ? this.mode.antSpeed * 1.08 : this.mode.antSpeed;
        let moveLeft = speed * dt;
        ant.traveledDist += moveLeft;

        while (moveLeft > 0 && ant.segIndex < ant.waypoints.length - 1) {
          const remainingOnSeg = ant.segLength - ant.segProgress;
          if (moveLeft >= remainingOnSeg) {
            moveLeft -= remainingOnSeg;
            ant.segIndex++;
            ant.segProgress = 0;
            if (ant.segIndex < ant.waypoints.length - 1) {
              const a = ant.waypoints[ant.segIndex];
              const b = ant.waypoints[ant.segIndex + 1];
              ant.segLength = Math.max(0.5, Math.hypot(b.x - a.x, b.y - a.y));
            }
          } else {
            ant.segProgress += moveLeft;
            moveLeft = 0;
          }
        }

        if (ant.segIndex >= ant.waypoints.length - 1) {
          const endPt = ant.waypoints[ant.waypoints.length - 1];
          ant.sprite.setPosition(endPt.x, endPt.y);
          if (ant.state === 'march') {
            ant.state = 'eat';
            // Turn ant directly toward target block (supports diagonal & cardinal eating!)
            const targetWorld = this.cellToWorld(ant.targetRow, ant.targetCol);
            ant.heading = Math.atan2(targetWorld.py - endPt.y, targetWorld.px - endPt.x) + Math.PI / 2;
            ant.sprite.rotation = ant.heading;
          } else {
            this.despawnAntAtAnthill(ant, i);
          }
          continue;
        }

        const p0 = ant.waypoints[ant.segIndex];
        const p1 = ant.waypoints[ant.segIndex + 1];
        const frac = ant.segLength > 0 ? ant.segProgress / ant.segLength : 1;
        const x = p0.x + (p1.x - p0.x) * frac;
        const y = p0.y + (p1.y - p0.y) * frac;

        // Crisp cardinal heading (N/E/S/W) with subtle marching wiggle
        const heading = Math.atan2(p1.y - p0.y, p1.x - p0.x) + Math.PI / 2;
        ant.heading = heading;
        ant.sprite.setPosition(x, y);
        ant.sprite.rotation = heading + Math.sin(ant.wigglePhase) * 0.1;

        if (ant.crumb) {
          const fwdX = Math.sin(heading);
          const fwdY = -Math.cos(heading);
          ant.crumb.setPosition(x + fwdX * 8, y + fwdY * 8);
        }

        if (ant.state === 'return') {
          const distLeft = ant.totalDist - ant.traveledDist;
          if (distLeft < 34) {
            const shrink = Math.max(0.25, distLeft / 34);
            ant.sprite.setScale(0.82 * shrink);
            ant.crumb?.setScale(shrink);
          }
        }
      } else if (ant.state === 'eat') {
        ant.eatTimer -= delta;
        ant.sprite.rotation = ant.heading + Math.sin(ant.wigglePhase * 1.8) * 0.2;
        if (ant.eatTimer <= 0) {
          this.finishEatingBlock(ant);
        }
      }
    }

    if (this.gameOver) return;

    // 2. Spawn new ants from active colony blocks while respecting maxActiveAnts cap
    const canSpawnMore = this.ants.length < this.mode.maxActiveAnts;
    let anySlotActive = false;
    let occupiedCount = 0;

    for (const slot of this.slots) {
      const colony = slot.colony;
      if (!colony) continue;
      occupiedCount++;

      if (slot.arriving || slot.despawning) {
        anySlotActive = true;
        continue;
      }

      if (this.colorRemaining[colony.color] === 0 && slot.antsInFlight === 0) {
        this.despawnColonyBlock(slot, 60);
        anySlotActive = true;
        continue;
      }

      const target = this.findTargetForColony(slot);
      if (target) {
        anySlotActive = true;
        if (canSpawnMore && this.ants.length < this.mode.maxActiveAnts) {
          colony.setStatus('active');
          slot.cooldownMs -= delta;
          if (slot.cooldownMs <= 0 && colony.spec.antsLeft > 0) {
            this.spawnAntFromSlot(slot, target);
          }
        } else {
          colony.setStatus('capped');
        }
      } else if (slot.antsInFlight > 0) {
        anySlotActive = true;
        colony.setStatus('active');
      } else {
        colony.setStatus(
          occupiedCount === this.mode.slotCount && this.jamTimerMs > 180 ? 'jammed' : 'waiting',
        );
      }
    }

    // 3. Deadlock detection: no active/returning ants and either all 5 pads are filled
    // with no valid exposed target, or no remaining conveyor colony has a valid target.
    const allSlotsFull = occupiedCount === this.mode.slotCount;
    const isDeadlock =
      !anySlotActive &&
      this.ants.length === 0 &&
      this.remainingTotal > 0 &&
      (allSlotsFull || !this.hasAnyValidBeltTarget());

    if (isDeadlock) {
      this.jamTimerMs += delta;
      if (this.jamTimerMs > 180) this.refreshSlotVisuals();
      if (this.jamTimerMs >= 950) this.triggerJam();
    } else if (this.jamTimerMs > 0) {
      this.jamTimerMs = 0;
      this.refreshSlotVisuals();
    }

    const activeMask = this.getActiveColorMask();
    if (this.hintDirty || activeMask !== this.lastActiveColorMask) {
      this.refreshHintOverlay(activeMask);
    }
    this.hintImage.setAlpha(0.14 + 0.12 * Math.sin(this.pulsePhase * 4.8));
  }
}
