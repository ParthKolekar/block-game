import Phaser from 'phaser';
import { RESULT_SCENE_KEY, type ResultAction, type ResultSceneData } from '../../../hub/ResultScene';
import { sound } from '../../../shared/audio';
import { computeExposedCells } from '../../../shared/levels';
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
import { buildDroneLevelInstance } from '../generator';
import { DRONE_LEVELS } from '../levels';
import { DEFAULT_MODE_ID, getGameMode } from '../modes';
import { DroneSprite } from '../objects/DroneSprite';
import { DRONES_TEX } from '../textures';
import type {
  DroneGameSceneData,
  DroneLevelInstance,
  GameModeConfig,
} from '../types';
import { DRONES_GAME_ID, DRONES_SCENES } from './MenuScene';

interface SlotState {
  index: number;
  x: number;
  y: number;
  baseBg: Phaser.GameObjects.Graphics;
  drone: DroneSprite | null;
  arriving: boolean;
  despawning: boolean;
  cooldownMs: number;
  shotsInFlight: number;
  priorityCell: number | null;
}

interface BeltVisual {
  index: number;
  x: number;
  tile: Phaser.GameObjects.TileSprite;
  queue: DroneSprite[];
  overflowText: Phaser.GameObjects.Text;
}

interface DragState {
  beltIndex: number;
  drone: DroneSprite;
  startX: number;
  startY: number;
  pointerStartX: number;
  pointerStartY: number;
  isDragging: boolean;
  hoveredSlotIndex: number | null;
}

// Portrait 540x960 layout tailored for a crisp 64x64 board (7px integer cell size = 448x448px!)
const BOARD_RECT = { x: 34, y: 66, w: 472, h: 468 };
const COLOR_STRIP_Y = 556;
const SLOT_ROW_Y = 626;
const SLOT_SIZE = { w: 86, h: 82 };
const BELT_TOP_Y = 684;
const BELT_HEIGHT = 262;
const BELT_WIDTH = 86;
const BELT_DRONE_GAP = 68;
const MAX_VISIBLE_BELT_DRONES = 3;

const BOARD_TEX_KEY = 'drones_live_board_canvas';
const HINT_TEX_KEY = 'drones_live_hint_canvas';

/**
 * High-performance Drones gameplay scene.
 * Renders the 64x64 pixel image (4,096 cells) onto a single Phaser CanvasTexture
 * updated in O(1) per destroyed pixel, with a cached CanvasTexture overlay for
 * exposed targetable block highlights.
 */
export class DronesGameScene extends Phaser.Scene {
  private levelIndex = 0;
  private modeId = DEFAULT_MODE_ID;
  private mode!: GameModeConfig;
  private level!: DroneLevelInstance;

  private rows = 64;
  private cols = 64;
  private grid: (ColorKey | null)[][] = [];
  private reservedCells = new Uint8Array(64 * 64);
  private exposedMatrix: boolean[][] = [];
  private exposedDirty = true;
  private hintDirty = true;
  private lastDockedColorMask = 0;

  // Exposed cells grouped per color (packed index = r * cols + c) for fast targeting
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
  private cellSize = 7;
  private boardTex!: Phaser.Textures.CanvasTexture;
  private hintTex!: Phaser.Textures.CanvasTexture;
  private hintImage!: Phaser.GameObjects.Image;

  private slots: SlotState[] = [];
  private belts: BeltVisual[] = [];
  private dragState: DragState | null = null;
  private beamGfx!: Phaser.GameObjects.Graphics;

  private progressFill!: Phaser.GameObjects.Graphics;
  private progressText!: Phaser.GameObjects.Text;
  private colorCountTexts = new Map<ColorKey, Phaser.GameObjects.Text>();
  private colorRemaining: Record<ColorKey, number> = createEmptyColorCounts();

  private remainingTotal = 0;
  private blocksCleared = 0;
  private dronesDeployed = 0;
  private activeProjectiles = 0;
  private startTimeMs = 0;
  private gameOver = false;
  private jamTimerMs = 0;
  private pulsePhase = 0;
  private boardTexNeedsRefresh = false;
  private lastShakeMs = 0;

  private activeBeams: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    color: number;
    life: number;
    maxLife: number;
  }[] = [];

  private particleEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor() {
    super(DRONES_SCENES.game);
  }

  private pack(row: number, col: number): number {
    return row * this.cols + col;
  }

  init(data: DroneGameSceneData): void {
    this.levelIndex = Math.max(0, Math.min(DRONE_LEVELS.length - 1, data?.levelIndex ?? 0));
    this.modeId = data?.modeId ?? DEFAULT_MODE_ID;
    this.mode = getGameMode(this.modeId);
  }

  create(): void {
    const { width, height } = this.scale;

    this.colorCountTexts.clear();
    this.slots = [];
    this.belts = [];
    this.dragState = null;
    this.activeBeams = [];
    this.blocksCleared = 0;
    this.dronesDeployed = 0;
    this.activeProjectiles = 0;
    this.gameOver = false;
    this.jamTimerMs = 0;
    this.exposedDirty = true;
    this.hintDirty = true;
    this.lastDockedColorMask = -1;
    this.boardTexNeedsRefresh = false;
    this.lastShakeMs = 0;
    this.startTimeMs = this.time.now;

    this.level = buildDroneLevelInstance(this.levelIndex, this.mode.beltCount);
    this.rows = this.level.rows;
    this.cols = this.level.cols;
    this.grid = this.level.cells.map((r) => [...r]);
    this.reservedCells = new Uint8Array(this.rows * this.cols);
    this.colorRemaining = { ...this.level.colorCounts };
    this.remainingTotal = this.level.totalBlocks;

    drawBlueprintBackground(this, width, height);
    this.drawSlotDeck(width);
    this.createHud();
    this.createBoard();
    this.createColorStrip();
    this.createSlots();
    this.createBelts();

    this.particleEmitter = this.add.particles(0, 0, 'particle_px', {
      emitting: false,
      lifespan: { min: 200, max: 390 },
      speed: { min: 50, max: 170 },
      angle: { min: 0, max: 360 },
      scale: { start: 0.72, end: 0 },
      gravityY: 360,
      rotate: { min: -160, max: 160 },
      alpha: { start: 0.95, end: 0 },
    });
    this.particleEmitter.setDepth(45);

    this.beamGfx = this.add.graphics().setDepth(35);

    this.input.on('pointermove', this.handlePointerMove, this);
    this.input.on('pointerup', this.handlePointerUp, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off('pointermove', this.handlePointerMove, this);
      this.input.off('pointerup', this.handlePointerUp, this);
    });

    this.refreshExposedMatrix();
    this.refreshSlotVisuals();
    this.refreshBeltReadyStates();
    this.cameras.main.fadeIn(180, 10, 16, 28);
  }

  private drawSlotDeck(width: number): void {
    const g = this.add.graphics();
    g.fillStyle(0x0d1526, 0.85);
    g.fillRoundedRect(14, SLOT_ROW_Y - 49, width - 28, 98, 20);
    g.lineStyle(1.5, 0x334155, 0.65);
    g.strokeRoundedRect(14, SLOT_ROW_Y - 49, width - 28, 98, 20);
  }

  private createHud(): void {
    const { width } = this.scale;

    createIconButton(this, 38, 34, 'back', () => {
      sound.playTap();
      this.scene.start(DRONES_SCENES.menu);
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
    const ratio = this.level.totalBlocks > 0 ? this.blocksCleared / this.level.totalBlocks : 1;

    this.progressFill.clear();
    if (ratio > 0) {
      this.progressFill.fillStyle(0x00cccb, 1);
      this.progressFill.fillRoundedRect(
        barX + 2,
        barY + 2,
        Math.max(8, (barW - 4) * ratio),
        barH - 4,
        6,
      );
      this.progressFill.fillStyle(0xffffff, 0.25);
      this.progressFill.fillRoundedRect(
        barX + 4,
        barY + 3,
        Math.max(4, (barW - 8) * ratio),
        4,
        2,
      );
    }

    this.progressText.setText(`${this.blocksCleared} / ${this.level.totalBlocks}`);
  }

  private createBoard(): void {
    const { x, y, w, h } = BOARD_RECT;

    const boardBg = this.add.graphics();
    boardBg.fillStyle(0x0a101d, 0.96);
    boardBg.fillRoundedRect(x, y, w, h, 18);
    boardBg.lineStyle(2, 0x334155, 0.85);
    boardBg.strokeRoundedRect(x, y, w, h, 18);

    const pad = 10;
    this.cellSize = Math.floor(Math.min((w - pad * 2) / this.cols, (h - pad * 2) / this.rows));
    const gridW = this.cellSize * this.cols;
    const gridH = this.cellSize * this.rows;
    this.boardOriginX = Math.floor(x + (w - gridW) / 2);
    this.boardOriginY = Math.floor(y + (h - gridH) / 2);

    // Subtle dark backing canvas behind the pixel art
    boardBg.fillStyle(0x131d30, 0.72);
    boardBg.fillRect(this.boardOriginX, this.boardOriginY, gridW, gridH);

    // Create / reset live board CanvasTexture (448x448)
    if (this.textures.exists(BOARD_TEX_KEY)) {
      this.textures.remove(BOARD_TEX_KEY);
    }
    const createdBoard = this.textures.createCanvas(BOARD_TEX_KEY, gridW, gridH);
    if (!createdBoard) {
      throw new Error('Failed to create live board CanvasTexture');
    }
    this.boardTex = createdBoard;
    this.boardTex.setFilter(1); // NEAREST

    const ctx = this.boardTex.getContext();
    ctx.clearRect(0, 0, gridW, gridH);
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
        // Subtle pixel bevel for tactile blocky feel
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(px, py, cs, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(px, py + cs - 1, cs, 1);
        ctx.fillRect(px + cs - 1, py, 1, cs);
      }
    }
    this.boardTex.refresh();

    this.add
      .image(this.boardOriginX + gridW / 2, this.boardOriginY + gridH / 2, BOARD_TEX_KEY)
      .setDepth(15);

    // Cached exposed-target highlight overlay CanvasTexture (64x64 scaled to gridW x gridH)
    if (this.textures.exists(HINT_TEX_KEY)) {
      this.textures.remove(HINT_TEX_KEY);
    }
    const createdHint = this.textures.createCanvas(HINT_TEX_KEY, this.cols, this.rows);
    if (!createdHint) {
      throw new Error('Failed to create live hint CanvasTexture');
    }
    this.hintTex = createdHint;
    this.hintTex.setFilter(1);
    this.hintImage = this.add
      .image(this.boardOriginX + gridW / 2, this.boardOriginY + gridH / 2, HINT_TEX_KEY)
      .setDisplaySize(gridW, gridH)
      .setDepth(22);

    // Single interactive hit zone over the entire board for manual priority tapping
    const boardZone = this.add
      .zone(this.boardOriginX + gridW / 2, this.boardOriginY + gridH / 2, gridW, gridH)
      .setInteractive({ useHandCursor: true })
      .setDepth(25);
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
      bg.fillRoundedRect(-pillW / 2, -13, pillW, 26, 13);
      bg.lineStyle(1.4, entry.color, 0.72);
      bg.strokeRoundedRect(-pillW / 2, -13, pillW, 26, 13);
      pill.add(bg);

      const glyphGfx = this.add.graphics();
      drawColorGlyph(glyphGfx, entry.glyph, -18, 0, 7.2, entry.color, 1);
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

  private createSlots(): void {
    const count = this.mode.slotCount;
    const gap = 14;
    const totalW = count * SLOT_SIZE.w + (count - 1) * gap;
    const startX = this.scale.width / 2 - totalW / 2 + SLOT_SIZE.w / 2;

    for (let i = 0; i < count; i++) {
      const sx = startX + i * (SLOT_SIZE.w + gap);
      const baseBg = this.add.graphics().setDepth(8);

      this.add
        .text(sx, SLOT_ROW_Y + 32, `${i + 1}`, {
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
        drone: null,
        arriving: false,
        despawning: false,
        cooldownMs: 0,
        shotsInFlight: 0,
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
      frame.fillStyle(0x0a0f1c, 0.96);
      frame.fillRoundedRect(
        bx - BELT_WIDTH / 2 - 3,
        BELT_TOP_Y - 4,
        BELT_WIDTH + 6,
        BELT_HEIGHT + 8,
        16,
      );
      frame.lineStyle(2, 0x334155, 0.75);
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
          DRONES_TEX.beltTile,
        )
        .setDepth(4);

      const lip = this.add.graphics().setDepth(6);
      lip.fillStyle(0x00cccb, 0.28);
      lip.fillRoundedRect(bx - 30, BELT_TOP_Y - 2, 60, 5, 2.5);

      const overflowText = this.add
        .text(bx, BELT_TOP_Y + BELT_HEIGHT - 16, '', {
          fontFamily: UI_FONT,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#cbd5e1',
          backgroundColor: '#0f172a',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(0.5)
        .setDepth(26);

      const queue: DroneSprite[] = [];
      const specs = this.level.belts[i] ?? [];
      specs.forEach((spec, posIdx) => {
        const dy = this.beltDroneY(posIdx);
        const drone = new DroneSprite(this, bx, dy, spec);
        drone.setDepth(20 - posIdx * 0.2);
        drone.setVisible(posIdx < MAX_VISIBLE_BELT_DRONES);
        drone.setAlpha(posIdx === 0 ? 1 : Math.max(0.45, 0.85 - posIdx * 0.16));
        drone.setBaseScale(posIdx === 0 ? 0.88 : Math.max(0.64, 0.78 - posIdx * 0.06));
        drone.setRotorSpeed(posIdx === 0 ? 0.18 : 0.06);
        this.bindBeltDroneInput(drone);
        queue.push(drone);
      });

      this.belts.push({
        index: i,
        x: bx,
        tile,
        queue,
        overflowText,
      });

      this.updateBeltOverflow(i);
    }
  }

  private beltDroneY(posIdx: number): number {
    return BELT_TOP_Y + 42 + posIdx * BELT_DRONE_GAP;
  }

  private updateBeltOverflow(beltIndex: number): void {
    const belt = this.belts[beltIndex];
    const extra = belt.queue.length - MAX_VISIBLE_BELT_DRONES;
    if (extra > 0) {
      belt.overflowText.setText(`+${extra}`);
      belt.overflowText.setVisible(true);
    } else {
      belt.overflowText.setVisible(false);
    }
  }

  private bindBeltDroneInput(drone: DroneSprite): void {
    drone.hitArea.setInteractive({ useHandCursor: true });
    drone.hitArea.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.gameOver || this.dragState) return;
      sound.unlock();

      const found = this.findDroneInBelts(drone);
      if (!found) return;
      if (this.mode.beltPickRule === 'front-only' && found.posIdx !== 0) {
        sound.playError();
        this.tweens.add({
          targets: drone,
          x: drone.x + 4,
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
        drone,
        startX: drone.x,
        startY: drone.y,
        pointerStartX: pointer.x,
        pointerStartY: pointer.y,
        isDragging: false,
        hoveredSlotIndex: null,
      };
    });
  }

  private findDroneInBelts(drone: DroneSprite): { beltIndex: number; posIdx: number } | null {
    for (let bi = 0; bi < this.belts.length; bi++) {
      const idx = this.belts[bi].queue.indexOf(drone);
      if (idx !== -1) return { beltIndex: bi, posIdx: idx };
    }
    return null;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragState || this.gameOver) return;
    if (!this.mode.allowDragToSlot) return;

    const dx = pointer.x - this.dragState.pointerStartX;
    const dy = pointer.y - this.dragState.pointerStartY;
    const dist = Math.hypot(dx, dy);

    if (!this.dragState.isDragging && dist > 16) {
      this.dragState.isDragging = true;
      this.dragState.drone.setDepth(60);
      this.dragState.drone.setBaseScale(0.95);
    }

    if (this.dragState.isDragging) {
      this.dragState.drone.setPosition(pointer.x, pointer.y);
      this.dragState.hoveredSlotIndex = this.findClosestEmptySlotIndex(pointer.x, pointer.y, 76);
      this.refreshSlotVisuals();
    }
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.dragState) return;
    const state = this.dragState;
    this.dragState = null;

    if (this.gameOver) {
      this.returnDroneToBelt(state);
      return;
    }

    if (!state.isDragging) {
      const slot = this.getFirstEmptySlot();
      if (slot) {
        this.deployDroneToSlot(state.beltIndex, state.drone, slot);
      } else {
        sound.playError();
        this.pulseSlotsFullWarning();
      }
      this.refreshSlotVisuals();
      return;
    }

    const slotIdx = this.findClosestEmptySlotIndex(pointer.x, pointer.y, 82);
    if (slotIdx !== null) {
      this.deployDroneToSlot(state.beltIndex, state.drone, this.slots[slotIdx]);
    } else {
      this.returnDroneToBelt(state);
    }
    this.refreshSlotVisuals();
  }

  private returnDroneToBelt(state: DragState): void {
    state.drone.setDepth(20);
    this.tweens.add({
      targets: state.drone,
      x: state.startX,
      y: state.startY,
      scale: 0.88,
      duration: 180,
      ease: 'Back.easeOut',
    });
  }

  private getFirstEmptySlot(): SlotState | null {
    for (const slot of this.slots) {
      if (!slot.drone && !slot.arriving) return slot;
    }
    return null;
  }

  private findClosestEmptySlotIndex(x: number, y: number, maxDist: number): number | null {
    let bestIdx: number | null = null;
    let bestDist = maxDist;
    for (const slot of this.slots) {
      if (slot.drone || slot.arriving) continue;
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

  private deployDroneToSlot(beltIndex: number, drone: DroneSprite, slot: SlotState): void {
    const belt = this.belts[beltIndex];
    const qIdx = belt.queue.indexOf(drone);
    if (qIdx === -1) return;

    belt.queue.splice(qIdx, 1);
    drone.hitArea.disableInteractive();
    drone.setReadyHighlight(false);
    drone.setDepth(38);
    drone.setAlpha(1);

    slot.drone = drone;
    slot.arriving = true;
    slot.despawning = false;
    slot.cooldownMs = 75;
    slot.priorityCell = null;
    this.dronesDeployed++;
    this.jamTimerMs = 0;

    sound.playDock();

    this.tweens.add({
      targets: drone,
      x: slot.x,
      y: slot.y - 3,
      scale: 0.88,
      duration: 190,
      ease: 'Back.easeOut',
      onComplete: () => {
        slot.arriving = false;
        drone.setDepth(30);
        this.refreshSlotVisuals();
      },
    });

    belt.queue.forEach((other, posIdx) => {
      const targetY = this.beltDroneY(posIdx);
      const isVisible = posIdx < MAX_VISIBLE_BELT_DRONES;
      other.setVisible(isVisible);
      other.setDepth(20 - posIdx * 0.2);
      other.setRotorSpeed(posIdx === 0 ? 0.18 : 0.06);
      if (isVisible) {
        this.tweens.add({
          targets: other,
          y: targetY,
          alpha: posIdx === 0 ? 1 : Math.max(0.45, 0.85 - posIdx * 0.16),
          scale: posIdx === 0 ? 0.88 : Math.max(0.64, 0.78 - posIdx * 0.06),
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

    const matchingSlots = this.slots.filter(
      (s) => s.drone && !s.despawning && s.drone.color === color,
    );
    if (matchingSlots.length === 0) return;

    matchingSlots.sort((a, b) => a.cooldownMs - b.cooldownMs);
    matchingSlots[0].priorityCell = idx;
    sound.playTap();
  }

  private cellToWorld(row: number, col: number): { px: number; py: number } {
    return {
      px: this.boardOriginX + (col + 0.5) * this.cellSize,
      py: this.boardOriginY + (row + 0.5) * this.cellSize,
    };
  }

  private refreshExposedMatrix(): void {
    this.exposedMatrix = computeExposedCells(this.grid);
    this.exposedDirty = false;
    this.hintDirty = true;

    for (const c of COLOR_KEYS) {
      this.exposedByColor[c].length = 0;
    }

    if (this.mode.targetingRule === 'exposed') {
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const color = this.grid[r][c];
          if (color && this.exposedMatrix[r][c]) {
            this.exposedByColor[color].push(this.pack(r, c));
          }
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
          if (color) this.exposedByColor[color].push(this.pack(r, c));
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

  private findTargetForDrone(slot: SlotState): { row: number; col: number; idx: number } | null {
    const drone = slot.drone;
    if (!drone) return null;

    if (slot.priorityCell !== null && !this.reservedCells[slot.priorityCell]) {
      const pr = Math.floor(slot.priorityCell / this.cols);
      const pc = slot.priorityCell % this.cols;
      if (this.grid[pr]?.[pc] === drone.color && this.isCellTargetable(pr, pc)) {
        const idx = slot.priorityCell;
        slot.priorityCell = null;
        return { row: pr, col: pc, idx };
      }
      slot.priorityCell = null;
    }

    const candidates = this.exposedByColor[drone.color];
    let bestIdx = -1;
    let bestRow = 0;
    let bestCol = 0;
    let bestScore = Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const idx = candidates[i];
      if (this.reservedCells[idx]) continue;
      const r = Math.floor(idx / this.cols);
      const c = idx % this.cols;
      if (this.grid[r][c] !== drone.color) continue;

      const { px, py } = this.cellToWorld(r, c);
      let score: number;
      if (this.mode.targetingRule === 'bottom') {
        // Shoot lowest-row block first so the image peels cleanly from bottom to top
        score = (this.rows - r) * 1000 + Math.abs(px - slot.x);
      } else {
        const dx = px - slot.x;
        const dy = py - slot.y;
        score = dx * dx + dy * dy;
      }
      if (score < bestScore) {
        bestScore = score;
        bestIdx = idx;
        bestRow = r;
        bestCol = c;
      }
    }

    if (bestIdx === -1) return null;
    return { row: bestRow, col: bestCol, idx: bestIdx };
  }

  private fireFromSlot(
    slot: SlotState,
    target: { row: number; col: number; idx: number },
  ): void {
    const drone = slot.drone;
    if (!drone) return;

    this.reservedCells[target.idx] = 1;
    const palette = PALETTE[drone.color];
    const remainingAmmo = drone.spec.ammo - 1;
    drone.updateAmmo(remainingAmmo);
    drone.playRecoil(
      this.boardOriginX + (target.col + 0.5) * this.cellSize,
      this.boardOriginY + (target.row + 0.5) * this.cellSize,
    );

    slot.cooldownMs = this.mode.fireIntervalMs;
    slot.shotsInFlight++;
    this.activeProjectiles++;

    sound.playShoot();

    const startX = drone.x;
    const startY = drone.y - 16;
    const { px: endX, py: endY } = this.cellToWorld(target.row, target.col);

    this.activeBeams.push({
      x1: startX,
      y1: startY,
      x2: endX,
      y2: endY,
      color: palette.glow,
      life: 85,
      maxLife: 85,
    });

    const bolt = this.add.image(startX, startY, 'bolt');
    bolt.setTint(palette.glow);
    bolt.setScale(0.72);
    bolt.setDepth(42);

    const flightMs = Phaser.Math.Clamp(
      Math.hypot(endX - startX, endY - startY) * 0.25,
      70,
      145,
    );

    this.tweens.add({
      targets: bolt,
      x: endX,
      y: endY,
      duration: flightMs,
      ease: 'Quad.easeIn',
      onComplete: () => {
        bolt.destroy();
        this.activeProjectiles = Math.max(0, this.activeProjectiles - 1);
        slot.shotsInFlight = Math.max(0, slot.shotsInFlight - 1);
        this.destroyCell(target.row, target.col, target.idx);
      },
    });

    if (remainingAmmo <= 0) {
      this.despawnSlotDrone(slot, 110);
    }
  }

  private destroyCell(row: number, col: number, idx: number): void {
    const color = this.grid[row]?.[col];
    if (!color) {
      this.reservedCells[idx] = 0;
      return;
    }

    const palette = PALETTE[color];
    const { px, py } = this.cellToWorld(row, col);

    this.grid[row][col] = null;
    this.reservedCells[idx] = 0;
    this.exposedDirty = true;

    // O(1) erase straight from the live board CanvasTexture (batched refresh once per frame!)
    const ctx = this.boardTex.getContext();
    ctx.clearRect(col * this.cellSize, row * this.cellSize, this.cellSize, this.cellSize);
    this.boardTexNeedsRefresh = true;

    this.remainingTotal = Math.max(0, this.remainingTotal - 1);
    this.blocksCleared++;
    this.colorRemaining[color] = Math.max(0, this.colorRemaining[color] - 1);
    const countTxt = this.colorCountTexts.get(color);
    if (countTxt) countTxt.setText(String(this.colorRemaining[color]));
    this.updateProgressBar();

    this.particleEmitter.setParticleTint(palette.color);
    this.particleEmitter.explode(3, px, py);

    const now = this.time.now;
    if (now - this.lastShakeMs > 120) {
      this.lastShakeMs = now;
      this.cameras.main.shake(45, 0.0014);
    }
    sound.playBlockPop();

    if (this.remainingTotal === 0 && !this.gameOver) {
      this.triggerVictory();
    }
  }

  private despawnSlotDrone(slot: SlotState, delayMs = 0): void {
    const drone = slot.drone;
    if (!drone || slot.despawning) return;
    slot.despawning = true;

    this.time.delayedCall(delayMs, () => {
      const palette = PALETTE[drone.color];
      sound.playDespawn();

      const ring = this.add
        .image(drone.x, drone.y, 'ring')
        .setTint(palette.light)
        .setScale(0.35)
        .setDepth(44);
      this.tweens.add({
        targets: ring,
        scale: 1.35,
        alpha: 0,
        duration: 240,
        ease: 'Cubic.easeOut',
        onComplete: () => ring.destroy(),
      });

      this.particleEmitter.setParticleTint(palette.light);
      this.particleEmitter.explode(8, drone.x, drone.y);

      this.tweens.add({
        targets: drone,
        scale: 0,
        alpha: 0,
        rotation: 0.45,
        duration: 150,
        ease: 'Back.easeIn',
        onComplete: () => {
          drone.destroy();
          slot.drone = null;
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
      belt.queue.forEach((drone, idx) => {
        const shouldGlow = idx === 0 && hasEmpty && !this.gameOver;
        drone.setReadyHighlight(shouldGlow);
      });
    }
  }

  private refreshSlotVisuals(): void {
    const allFull = this.slots.every((s) => s.drone !== null);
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
        strokeColor = 0x00cccb;
        strokeAlpha = 1;
        fillColor = 0x133344;
        strokeWidth = 3.5;
      } else if (slot.drone) {
        const entry = PALETTE[slot.drone.color];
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

      if (!slot.drone) {
        bg.lineStyle(1.8, isHover ? 0x7ef3f2 : 0x475569, isHover ? 0.9 : 0.45);
        bg.strokeCircle(slot.x, slot.y - 2, 22);
      }
    }
  }

  private getDockedColorMask(): number {
    let mask = 0;
    for (const slot of this.slots) {
      if (slot.drone && !slot.despawning && slot.drone.spec.ammo > 0) {
        const bit = COLOR_KEYS.indexOf(slot.drone.color);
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
          const r = Math.floor(idx / this.cols);
          const c = idx % this.cols;
          ctx.fillRect(c, r, 1, 1);
        }
      }
    }

    this.hintTex.refresh();
    this.lastDockedColorMask = mask;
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
        this.particleEmitter.explode(14, cx + (idx - 3) * 48, cy + (idx % 2 === 0 ? -40 : 28));
      });
    });

    markLevelCleared(DRONES_GAME_ID, this.level.definition.id);

    this.time.delayedCall(580, () => {
      this.scene.launch(RESULT_SCENE_KEY, this.buildResultData(true));
    });
  }

  private triggerJam(): void {
    this.gameOver = true;
    sound.playJam();
    this.refreshSlotVisuals();

    this.time.delayedCall(450, () => {
      this.scene.launch(RESULT_SCENE_KEY, this.buildResultData(false));
    });
  }

  private buildResultData(victory: boolean): ResultSceneData {
    const level = DRONE_LEVELS[this.levelIndex] ?? DRONE_LEVELS[0];
    const hasNext = this.levelIndex + 1 < DRONE_LEVELS.length;
    const seconds = Math.max(1, Math.round((this.time.now - this.startTimeMs) / 1000));

    const startLevel = (scene: Phaser.Scene, levelIndex: number) => {
      scene.scene.stop(RESULT_SCENE_KEY);
      scene.scene.start(DRONES_SCENES.game, {
        levelIndex,
        modeId: this.modeId,
      });
    };
    const returnToMenu = (scene: Phaser.Scene) => {
      scene.scene.stop(RESULT_SCENE_KEY);
      scene.scene.stop(DRONES_SCENES.game);
      scene.scene.start(DRONES_SCENES.menu);
    };

    const actions: ResultAction[] =
      victory && hasNext
        ? [
            {
              label: 'NEXT LEVEL',
              topColor: 0x22c55e,
              bottomColor: 0x15803d,
              textColor: '#052e16',
              onClick: (scene) => startLevel(scene, this.levelIndex + 1),
            },
            {
              label: 'REPLAY LEVEL',
              topColor: 0x3b82f6,
              bottomColor: 0x1d4ed8,
              textColor: '#ffffff',
              onClick: (scene) => startLevel(scene, this.levelIndex),
            },
            {
              label: 'MENU',
              topColor: 0x334155,
              bottomColor: 0x1e293b,
              textColor: '#e2e8f0',
              onClick: returnToMenu,
            },
          ]
        : [
            {
              label: 'RETRY LEVEL',
              topColor: 0x3b82f6,
              bottomColor: 0x1d4ed8,
              textColor: '#ffffff',
              onClick: (scene) => startLevel(scene, this.levelIndex),
            },
            {
              label: 'MENU',
              topColor: 0x334155,
              bottomColor: 0x1e293b,
              textColor: '#e2e8f0',
              onClick: returnToMenu,
            },
          ];

    return {
      mode: 'overlay',
      title: victory ? 'IMAGE CLEARED!' : 'SLOTS JAMMED',
      titleColor: victory ? '#4ade80' : '#f87171',
      borderColor: victory ? 0x22c55e : 0xef4444,
      subtitle: `Level ${this.levelIndex + 1} · ${level.name}`,
      stats: [
        { label: 'BLOCKS', value: `${this.blocksCleared}/${this.level.totalBlocks}` },
        { label: 'DRONES', value: String(this.dronesDeployed) },
        { label: 'TIME', value: `${seconds}s` },
      ],
      actions,
    };
  }

  private hasAnyValidBeltTarget(): boolean {
    const validColors = new Set<ColorKey>();
    for (const color of COLOR_KEYS) {
      if (this.exposedByColor[color].length > 0) validColors.add(color);
    }
    if (validColors.size === 0) return false;
    for (const belt of this.belts) {
      for (const drone of belt.queue) {
        if (validColors.has(drone.color)) return true;
      }
    }
    return false;
  }

  update(_time: number, delta: number): void {
    this.pulsePhase += delta / 1000;

    for (const belt of this.belts) {
      belt.tile.tilePositionY += delta * 0.055;
      for (const drone of belt.queue) {
        if (drone.visible) drone.step(delta);
      }
    }
    if (this.dragState?.drone) {
      this.dragState.drone.step(delta);
    }

    if (this.boardTexNeedsRefresh) {
      this.boardTex.refresh();
      this.boardTexNeedsRefresh = false;
    }

    if (this.exposedDirty) {
      this.refreshExposedMatrix();
    }

    this.beamGfx.clear();
    for (let i = this.activeBeams.length - 1; i >= 0; i--) {
      const b = this.activeBeams[i];
      b.life -= delta;
      if (b.life <= 0) {
        this.activeBeams.splice(i, 1);
        continue;
      }
      const alpha = b.life / b.maxLife;
      this.beamGfx.lineStyle(3.5, b.color, alpha * 0.45);
      this.beamGfx.lineBetween(b.x1, b.y1, b.x2, b.y2);
      this.beamGfx.lineStyle(1.4, 0xffffff, alpha * 0.9);
      this.beamGfx.lineBetween(b.x1, b.y1, b.x2, b.y2);
    }

    if (this.gameOver) return;

    let anySlotActive = false;
    let occupiedCount = 0;

    for (const slot of this.slots) {
      const drone = slot.drone;
      if (!drone) continue;
      occupiedCount++;
      drone.step(delta);

      if (slot.arriving || slot.despawning) {
        anySlotActive = true;
        continue;
      }

      if (this.colorRemaining[drone.color] === 0 && slot.shotsInFlight === 0) {
        this.despawnSlotDrone(slot, 55);
        anySlotActive = true;
        continue;
      }

      drone.y = slot.y - 3 + Math.sin(this.pulsePhase * 4 + slot.index) * 2;

      const target = this.findTargetForDrone(slot);
      if (target) {
        anySlotActive = true;
        drone.setWaitingState('active');
        slot.cooldownMs -= delta;
        if (slot.cooldownMs <= 0 && drone.spec.ammo > 0) {
          this.fireFromSlot(slot, target);
        }
      } else if (slot.shotsInFlight > 0) {
        anySlotActive = true;
        drone.setWaitingState('active');
      } else {
        drone.setWaitingState(
          occupiedCount === this.mode.slotCount && this.jamTimerMs > 180 ? 'jammed' : 'waiting',
        );
      }
    }

    const allSlotsFull = occupiedCount === this.mode.slotCount;
    const isDeadlock =
      this.mode.allowSlotJam &&
      !anySlotActive &&
      this.activeProjectiles === 0 &&
      this.remainingTotal > 0 &&
      (allSlotsFull || !this.hasAnyValidBeltTarget());

    if (isDeadlock) {
      this.jamTimerMs += delta;
      if (this.jamTimerMs > 180) {
        this.refreshSlotVisuals();
      }
      if (this.jamTimerMs >= 950) {
        this.triggerJam();
      }
    } else if (this.jamTimerMs > 0) {
      this.jamTimerMs = 0;
      this.refreshSlotVisuals();
    }

    const dockedMask = this.getDockedColorMask();
    if (this.hintDirty || dockedMask !== this.lastDockedColorMask) {
      this.refreshHintOverlay(dockedMask);
    }
    this.hintImage.setAlpha(0.16 + 0.14 * Math.sin(this.pulsePhase * 5.2));
  }
}
