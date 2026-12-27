import Phaser from 'phaser';
import { sound } from '../../../shared/audio';
import { PALETTE, UI_FONT } from '../../../shared/palette';
import { navigateToHub } from '../../../shared/routing';
import { createIconButton, drawBlueprintBackground } from '../../../shared/ui';
import { RobotCustomer } from '../objects/RobotCustomer';
import {
  ASSEMBLR_SCENES,
  CENTRAL_BELT_CAPACITY,
  FEEDER_BELT_CAPACITY,
  generateSolvableRun,
  getCentralBeltSpeed,
  INPUT_BELT_COUNT,
  PART_MAP,
  STAGING_SLOT_COUNT,
  TOTAL_CUSTOMERS,
} from '../parts';
import { ASSEMBLR_TEX } from '../textures';
import type { AssemblrResultData, PartKey, RobotOrder, RobotSide, SupplyCrateSpec } from '../types';

// Portrait 540x960 layout matching Drones/Ants 5-column belt pattern
const BELT_RECT = { x: 118, y: 164, w: 304, h: 244 };
const TRACK_W = 40;
const LOOP_LEFT = BELT_RECT.x + TRACK_W / 2; // 138
const LOOP_RIGHT = BELT_RECT.x + BELT_RECT.w - TRACK_W / 2; // 402
const LOOP_TOP = BELT_RECT.y + TRACK_W / 2; // 184
const LOOP_BOTTOM = BELT_RECT.y + BELT_RECT.h - TRACK_W / 2; // 388
const LOOP_W = LOOP_RIGHT - LOOP_LEFT; // 264
const LOOP_H = LOOP_BOTTOM - LOOP_TOP; // 204
const LOOP_PERIMETER = 2 * (LOOP_W + LOOP_H); // 936
const SLOT_SPACING = LOOP_PERIMETER / CENTRAL_BELT_CAPACITY; // 58.5px apart

const SLOT_ROW_Y = 620;
const SLOT_W = 86;
const SLOT_H = 74;
const COL_GAP = 14;

const INPUT_BELT_TOP_Y = 676;
const INPUT_BELT_H = 266;
const INPUT_BELT_W = 86;
const INPUT_ITEM_GAP = 68;
const MAX_VISIBLE_INPUT_ITEMS = 3;

const DOCK_Y = LOOP_BOTTOM + 20; // 408, flush along bottom edge of central belt
/** Side entry height for outermost feeders: one pallet/block margin above LOOP_BOTTOM. */
const SIDE_GATE_Y = Math.round(LOOP_BOTTOM - SLOT_SPACING); // 330
const LEFT_DOCK_X = LOOP_LEFT - 20; // 118, flush along left outer rail
const RIGHT_DOCK_X = LOOP_RIGHT + 20; // 422, flush along right outer rail

const JAM_GRACE_MS = 2600;
const UNLOAD_INTERVAL_MS = 230;
const FEEDER_PART_SPEED = 420;
const GRAB_RADIUS = 28;
const TRANSFER_RADIUS = 24;
const MIN_FEEDER_PART_GAP = 32;

interface Point {
  x: number;
  y: number;
}

interface BeltPallet {
  index: number;
  part: PartKey | null;
  container: Phaser.GameObjects.Container;
  pad: Phaser.GameObjects.Graphics;
  sprite: Phaser.GameObjects.Image;
}

interface FeederPart {
  part: PartKey;
  sprite: Phaser.GameObjects.Image;
  waypoints: Point[];
  segIndex: number;
  x: number;
  y: number;
  atGate: boolean;
}

interface DedicatedFeeder {
  index: number;
  dockX: number;
  dockY: number;
  gateS: number;
  waypoints: Point[];
  parts: FeederPart[];
  tileSprites: Phaser.GameObjects.TileSprite[];
  gateLight: Phaser.GameObjects.Graphics;
}

interface StagingSlot {
  index: number;
  x: number;
  y: number;
  part: PartKey | null;
  remaining: number;
  arriving: boolean;
  unloadCooldownMs: number;
  blocked: boolean;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  icon: Phaser.GameObjects.Image;
  qtyPill: Phaser.GameObjects.Graphics;
  qtyText: Phaser.GameObjects.Text;
  chevron: Phaser.GameObjects.Graphics;
}

interface InputCrateVisual {
  part: PartKey;
  quantity: number;
  beltIndex: number;
  container: Phaser.GameObjects.Container;
  hitZone: Phaser.GameObjects.Zone;
}

interface InputBeltColumn {
  index: number;
  x: number;
  tile: Phaser.GameObjects.TileSprite;
  queue: InputCrateVisual[];
  overflowText: Phaser.GameObjects.Text;
}

interface DragState {
  crate: InputCrateVisual;
  beltIndex: number;
  startX: number;
  startY: number;
  moved: boolean;
  hoveredSlot: number | null;
}

interface RobotSlot {
  robot: RobotCustomer;
  intakeS: number;
}

export class AssemblrGameScene extends Phaser.Scene {
  private customerQueue: RobotOrder[] = [];
  private nextCustomerIndex = 0;
  private customersServed = 0;
  private partsDelivered = 0;
  private elapsedMs = 0;
  private gameOver = false;
  private speedMultiplier = 1;
  private jamTimerMs = 0;
  private pulsePhase = 0;

  private beltProgress = 0;
  private beltPallets: BeltPallet[] = [];
  private centralTiles: {
    top: Phaser.GameObjects.TileSprite;
    right: Phaser.GameObjects.TileSprite;
    bottom: Phaser.GameObjects.TileSprite;
    left: Phaser.GameObjects.TileSprite;
  } | null = null;

  private courtyardGfx!: Phaser.GameObjects.Graphics;
  private beltCountText!: Phaser.GameObjects.Text;
  private beltLabelText!: Phaser.GameObjects.Text;
  private progressText!: Phaser.GameObjects.Text;
  private progressFill!: Phaser.GameObjects.Graphics;
  private speedBtnText!: Phaser.GameObjects.Text;

  private robots: RobotSlot[] = [];
  private stagingSlots: StagingSlot[] = [];
  private feeders: DedicatedFeeder[] = [];
  private inputBelts: InputBeltColumn[] = [];
  private dragState: DragState | null = null;
  private soundBtn!: { container: Phaser.GameObjects.Container; redraw: (icon: 'sound' | 'muted') => void };

  constructor() {
    super(ASSEMBLR_SCENES.game);
  }

  create(): void {
    const { width, height } = this.scale;

    const generated = generateSolvableRun();
    this.customerQueue = generated.customers;
    this.nextCustomerIndex = 0;
    this.customersServed = 0;
    this.partsDelivered = 0;
    this.elapsedMs = 0;
    this.gameOver = false;
    this.jamTimerMs = 0;
    this.beltProgress = 0;
    this.beltPallets = [];
    this.robots = [];
    this.stagingSlots = [];
    this.feeders = [];
    this.inputBelts = [];
    this.dragState = null;

    drawBlueprintBackground(this, width, height);

    this.buildTopBar(width);
    this.buildDedicatedFeeders();
    this.buildCentralBelt();
    this.buildRobots();
    this.buildStagingSlots(width);
    this.buildInputBeltColumns(generated.inputBelts);
    this.spawnInitialRobots();
    this.setupDragHandlers();
    this.refreshHud();

    this.cameras.main.fadeIn(160, 10, 16, 28);
  }

  private getColumnX(index: number): number {
    const totalW = INPUT_BELT_COUNT * INPUT_BELT_W + (INPUT_BELT_COUNT - 1) * COL_GAP;
    return 270 - totalW / 2 + INPUT_BELT_W / 2 + index * (INPUT_BELT_W + COL_GAP);
  }

  private buildTopBar(width: number): void {
    createIconButton(this, 34, 30, 'home', () => {
      sound.playTap();
      navigateToHub(this);
    });

    const pillW = 164;
    const pillH = 36;
    const pillBg = this.add.graphics();
    pillBg.fillStyle(0x0f172a, 0.92);
    pillBg.fillRoundedRect(width / 2 - pillW / 2, 12, pillW, pillH, 14);
    pillBg.lineStyle(1.6, 0x334155, 0.9);
    pillBg.strokeRoundedRect(width / 2 - pillW / 2, 12, pillW, pillH, 14);

    this.progressFill = this.add.graphics();
    this.progressText = this.add
      .text(width / 2, 30, `0 / ${TOTAL_CUSTOMERS}`, {
        fontFamily: UI_FONT,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#f8fafc',
        letterSpacing: 0.6,
      })
      .setOrigin(0.5);

    // Compact 1x / 2x speed pill
    const speedBox = this.add.container(406, 30);
    const sBg = this.add.graphics();
    sBg.fillStyle(0x1e293b, 0.95);
    sBg.fillRoundedRect(-24, -18, 48, 36, 11);
    sBg.lineStyle(1.5, 0x475569, 0.75);
    sBg.strokeRoundedRect(-24, -18, 48, 36, 11);
    speedBox.add(sBg);

    this.speedBtnText = this.add
      .text(0, 0, `${this.speedMultiplier}×`, {
        fontFamily: UI_FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: this.speedMultiplier > 1 ? '#ffb423' : '#e2e8f0',
      })
      .setOrigin(0.5);
    speedBox.add(this.speedBtnText);

    const speedZone = this.add.zone(0, 0, 52, 42).setInteractive({ useHandCursor: true });
    speedBox.add(speedZone);
    speedZone.on('pointerdown', () => {
      sound.unlock();
      sound.playTap();
      this.speedMultiplier = this.speedMultiplier === 1 ? 2 : 1;
      this.speedBtnText.setText(`${this.speedMultiplier}×`);
      this.speedBtnText.setColor(this.speedMultiplier > 1 ? '#ffb423' : '#e2e8f0');
      this.tweens.add({
        targets: speedBox,
        scale: { from: 0.9, to: 1 },
        duration: 120,
        ease: 'Back.easeOut',
      });
    });

    createIconButton(this, 458, 30, 'restart', () => {
      sound.playDock();
      this.scene.restart();
    });

    this.soundBtn = createIconButton(
      this,
      506,
      30,
      sound.isMuted() ? 'muted' : 'sound',
      () => {
        const muted = sound.toggleMute();
        this.soundBtn.redraw(muted ? 'muted' : 'sound');
        if (!muted) sound.playTap();
      },
    );
  }

  /**
   * 5 dedicated feeder belts connecting each staging slot to 5 square transfer
   * docks: outermost lanes (0 & 4) enter the left/right sides with one pallet
   * margin from the bottom (y = SIDE_GATE_Y); central three lanes (1, 2, 3)
   * go straight up into the bottom edge (x = 170, 270, 370).
   */
  private buildDedicatedFeeders(): void {
    const startY = SLOT_ROW_Y - SLOT_H / 2;

    for (let i = 0; i < STAGING_SLOT_COUNT; i++) {
      const slotX = this.getColumnX(i);
      const isLeftSide = i === 0;
      const isRightSide = i === STAGING_SLOT_COUNT - 1;
      const isSide = isLeftSide || isRightSide;

      let dockX: number;
      let dockY: number;
      let gateS: number;
      let waypoints: Point[];
      const tileSprites: Phaser.GameObjects.TileSprite[] = [];
      const housing = this.add.graphics().setDepth(3);

      if (isSide) {
        const targetX = isLeftSide ? LOOP_LEFT : LOOP_RIGHT;
        dockX = isLeftSide ? LEFT_DOCK_X : RIGHT_DOCK_X;
        dockY = SIDE_GATE_Y;
        gateS = isLeftSide
          ? LOOP_W * 2 + LOOP_H + (LOOP_BOTTOM - SIDE_GATE_Y)
          : LOOP_W + (SIDE_GATE_Y - LOOP_TOP);

        waypoints = [
          { x: slotX, y: startY },
          { x: slotX, y: SIDE_GATE_Y },
          { x: targetX, y: SIDE_GATE_Y },
        ];

        const vLen = startY - SIDE_GATE_Y;
        const hLen = Math.abs(targetX - slotX);

        housing.fillStyle(0x0b1220, 0.92);
        housing.fillRoundedRect(slotX - 15, SIDE_GATE_Y - 12, 30, vLen + 16, 8);
        housing.fillRoundedRect(
          Math.min(slotX, targetX) - 12,
          SIDE_GATE_Y - 15,
          hLen + 12,
          30,
          8,
        );
        housing.lineStyle(1.5, 0x334155, 0.85);
        housing.strokeRoundedRect(slotX - 15, SIDE_GATE_Y - 12, 30, vLen + 16, 8);
        housing.strokeRoundedRect(
          Math.min(slotX, targetX) - 12,
          SIDE_GATE_Y - 15,
          hLen + 12,
          30,
          8,
        );

        tileSprites.push(
          this.add
            .tileSprite(slotX, (startY + SIDE_GATE_Y) / 2, 26, vLen, ASSEMBLR_TEX.feederV)
            .setDepth(4),
          this.add
            .tileSprite((slotX + targetX) / 2, SIDE_GATE_Y, 26, hLen, ASSEMBLR_TEX.feederV)
            .setAngle(isLeftSide ? 90 : -90)
            .setDepth(4),
        );

        // Bolted elbow cap at side turn
        const capGfx = this.add.graphics().setDepth(5);
        capGfx.fillStyle(0x1e293b, 1);
        capGfx.fillRoundedRect(slotX - 14, SIDE_GATE_Y - 14, 28, 28, 7);
        capGfx.lineStyle(1.6, 0x475569, 0.9);
        capGfx.strokeRoundedRect(slotX - 14, SIDE_GATE_Y - 14, 28, 28, 7);
        capGfx.fillStyle(0x38bdf8, 0.7);
        capGfx.fillCircle(slotX, SIDE_GATE_Y, 2.8);
      } else {
        // Central three feeder belts go straight up into the bottom edge
        dockX = slotX;
        dockY = DOCK_Y;
        gateS = LOOP_W + LOOP_H + (LOOP_RIGHT - slotX);
        waypoints = [
          { x: slotX, y: startY },
          { x: slotX, y: LOOP_BOTTOM },
        ];
        const segLen = startY - LOOP_BOTTOM;
        housing.fillStyle(0x0b1220, 0.92);
        housing.fillRoundedRect(slotX - 15, LOOP_BOTTOM, 30, segLen + 4, 8);
        housing.lineStyle(1.5, 0x334155, 0.85);
        housing.strokeRoundedRect(slotX - 15, LOOP_BOTTOM, 30, segLen + 4, 8);

        tileSprites.push(
          this.add
            .tileSprite(slotX, (startY + LOOP_BOTTOM) / 2, 26, segLen, ASSEMBLR_TEX.feederV)
            .setDepth(4),
        );
      }

      // Uniform bolted square transfer dock for ALL 5 feeder entry points
      const dock = this.add.graphics().setDepth(15);
      dock.fillStyle(0x1e293b, 1);
      dock.fillRoundedRect(dockX - 13, dockY - 13, 26, 26, 7);
      dock.lineStyle(1.8, 0x475569, 0.95);
      dock.strokeRoundedRect(dockX - 13, dockY - 13, 26, 26, 7);

      const gateLight = this.add.graphics().setDepth(17);
      const feeder: DedicatedFeeder = {
        index: i,
        dockX,
        dockY,
        gateS,
        waypoints,
        parts: [],
        tileSprites,
        gateLight,
      };
      this.drawGateLight(feeder, 0x38bdf8);
      this.feeders.push(feeder);
    }
  }

  private drawGateLight(feeder: DedicatedFeeder, color: number): void {
    feeder.gateLight.clear();
    feeder.gateLight.fillStyle(color, 0.28);
    feeder.gateLight.fillCircle(feeder.dockX, feeder.dockY, 8);
    feeder.gateLight.fillStyle(color, 1);
    feeder.gateLight.fillCircle(feeder.dockX, feeder.dockY, 3.4);
  }

  private buildCentralBelt(): void {
    const housing = this.add.graphics().setDepth(6);
    housing.fillStyle(0x020617, 0.45);
    housing.fillRoundedRect(BELT_RECT.x - 6, BELT_RECT.y - 2, BELT_RECT.w + 12, BELT_RECT.h + 12, 22);
    housing.fillStyle(0x0f172a, 1);
    housing.fillRoundedRect(BELT_RECT.x - 4, BELT_RECT.y - 4, BELT_RECT.w + 8, BELT_RECT.h + 8, 18);

    const midY = (LOOP_TOP + LOOP_BOTTOM) / 2;
    const top = this.add
      .tileSprite(270, LOOP_TOP, LOOP_W + TRACK_W, TRACK_W, ASSEMBLR_TEX.beltH)
      .setDepth(8);
    const bottom = this.add
      .tileSprite(270, LOOP_BOTTOM, LOOP_W + TRACK_W, TRACK_W, ASSEMBLR_TEX.beltH)
      .setAngle(180)
      .setDepth(8);
    const right = this.add
      .tileSprite(LOOP_RIGHT, midY, TRACK_W, LOOP_H + TRACK_W, ASSEMBLR_TEX.beltV)
      .setDepth(8);
    const left = this.add
      .tileSprite(LOOP_LEFT, midY, TRACK_W, LOOP_H + TRACK_W, ASSEMBLR_TEX.beltV)
      .setAngle(180)
      .setDepth(8);

    const corners: Point[] = [
      { x: LOOP_LEFT, y: LOOP_TOP },
      { x: LOOP_RIGHT, y: LOOP_TOP },
      { x: LOOP_RIGHT, y: LOOP_BOTTOM },
      { x: LOOP_LEFT, y: LOOP_BOTTOM },
    ];
    const cornerGfx = this.add.graphics().setDepth(9);
    for (const c of corners) {
      cornerGfx.fillStyle(0x1e293b, 1);
      cornerGfx.fillRoundedRect(c.x - 21, c.y - 21, 42, 42, 10);
      cornerGfx.lineStyle(2, 0x334155, 0.9);
      cornerGfx.strokeRoundedRect(c.x - 20, c.y - 20, 40, 40, 10);
      cornerGfx.fillStyle(0x475569, 0.8);
      cornerGfx.fillCircle(c.x, c.y, 4);
    }

    const border = this.add.graphics().setDepth(10);
    border.lineStyle(3, 0x475569, 0.9);
    border.strokeRoundedRect(BELT_RECT.x, BELT_RECT.y, BELT_RECT.w, BELT_RECT.h, 16);

    // Inner courtyard core showing live 16-part belt load gauge
    const innerX = BELT_RECT.x + TRACK_W;
    const innerY = BELT_RECT.y + TRACK_W;
    const innerW = BELT_RECT.w - TRACK_W * 2;
    const innerH = BELT_RECT.h - TRACK_W * 2;
    const pit = this.add.graphics().setDepth(10);
    pit.fillStyle(0x09101c, 0.98);
    pit.fillRoundedRect(innerX + 2, innerY + 2, innerW - 4, innerH - 4, 14);
    pit.lineStyle(2, 0x334155, 0.85);
    pit.strokeRoundedRect(innerX + 2, innerY + 2, innerW - 4, innerH - 4, 14);
    pit.fillStyle(0x475569, 0.7);
    pit.fillCircle(innerX + 14, innerY + 14, 3);
    pit.fillCircle(innerX + innerW - 14, innerY + 14, 3);
    pit.fillCircle(innerX + 14, innerY + innerH - 14, 3);
    pit.fillCircle(innerX + innerW - 14, innerY + innerH - 14, 3);

    this.courtyardGfx = this.add.graphics().setDepth(11);

    this.beltCountText = this.add
      .text(270, midY - 7, `0 / ${CENTRAL_BELT_CAPACITY}`, {
        fontFamily: UI_FONT,
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0.5)
      .setDepth(12);

    this.beltLabelText = this.add
      .text(270, midY + 16, 'BELT', {
        fontFamily: UI_FONT,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#64748b',
        letterSpacing: 1.8,
      })
      .setOrigin(0.5)
      .setDepth(12);

    for (let i = 0; i < CENTRAL_BELT_CAPACITY; i++) {
      const container = this.add.container(0, 0).setDepth(16);
      const pad = this.add.graphics();
      const sprite = this.add
        .image(0, 0, ASSEMBLR_TEX.part('gear'))
        .setDisplaySize(32, 32)
        .setVisible(false);
      container.add([pad, sprite]);

      const pallet: BeltPallet = { index: i, part: null, container, pad, sprite };
      this.beltPallets.push(pallet);
      this.redrawPallet(pallet, false);
    }

    this.centralTiles = { top, right, bottom, left };
    this.positionBeltPallets();
  }

  private buildRobots(): void {
    const sideIntakeY = 204;
    const configs: Array<{
      side: RobotSide;
      homeX: number;
      homeY: number;
      intakeX: number;
      intakeY: number;
      intakeS: number;
    }> = [
      {
        side: 'north',
        homeX: 270,
        homeY: 136,
        intakeX: 270,
        intakeY: LOOP_TOP,
        intakeS: LOOP_W / 2,
      },
      {
        side: 'east',
        homeX: 480,
        homeY: 196,
        intakeX: LOOP_RIGHT,
        intakeY: sideIntakeY,
        intakeS: LOOP_W + (sideIntakeY - LOOP_TOP),
      },
      {
        side: 'south',
        homeX: 270,
        homeY: 452,
        intakeX: 270,
        intakeY: LOOP_BOTTOM,
        intakeS: LOOP_W + LOOP_H + LOOP_W / 2,
      },
      {
        side: 'west',
        homeX: 60,
        homeY: 196,
        intakeX: LOOP_LEFT,
        intakeY: sideIntakeY,
        intakeS: LOOP_W + LOOP_H + LOOP_W + (LOOP_BOTTOM - sideIntakeY),
      },
    ];

    this.robots = configs.map((cfg) => {
      const bay = this.add.graphics().setDepth(cfg.side === 'south' ? 19 : 14);
      bay.fillStyle(0x0b1220, cfg.side === 'south' ? 0.9 : 0.72);
      bay.fillRoundedRect(cfg.homeX - 30, cfg.homeY - 25, 60, 50, 12);
      bay.lineStyle(1.5, 0x334155, cfg.side === 'south' ? 0.85 : 0.65);
      bay.strokeRoundedRect(cfg.homeX - 30, cfg.homeY - 25, 60, 50, 12);

      const robot = new RobotCustomer(this, cfg.side, cfg.homeX, cfg.homeY, cfg.intakeX, cfg.intakeY);
      robot.setDepth(24);
      return { robot, intakeS: cfg.intakeS };
    });
  }

  private buildStagingSlots(width: number): void {
    const deck = this.add.graphics().setDepth(6);
    deck.fillStyle(0x0d1526, 0.88);
    deck.fillRoundedRect(14, SLOT_ROW_Y - 43, width - 28, 86, 18);
    deck.lineStyle(1.5, 0x334155, 0.7);
    deck.strokeRoundedRect(14, SLOT_ROW_Y - 43, width - 28, 86, 18);

    for (let i = 0; i < STAGING_SLOT_COUNT; i++) {
      const x = this.getColumnX(i);
      const container = this.add.container(x, SLOT_ROW_Y).setDepth(15);

      const bg = this.add.graphics();
      const chevron = this.add.graphics().setVisible(false);
      const icon = this.add
        .image(0, -6, ASSEMBLR_TEX.part('gear'))
        .setDisplaySize(42, 42)
        .setVisible(false);
      const qtyPill = this.add.graphics().setVisible(false);
      const qtyText = this.add
        .text(0, 21, '', {
          fontFamily: UI_FONT,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#f8fafc',
        })
        .setOrigin(0.5)
        .setVisible(false);

      container.add([bg, chevron, icon, qtyPill, qtyText]);

      const slot: StagingSlot = {
        index: i,
        x,
        y: SLOT_ROW_Y,
        part: null,
        remaining: 0,
        arriving: false,
        unloadCooldownMs: 0,
        blocked: false,
        container,
        bg,
        icon,
        qtyPill,
        qtyText,
        chevron,
      };
      this.stagingSlots.push(slot);
      this.redrawStagingSlot(slot);
    }
  }

  private buildInputBeltColumns(beltSpecs: SupplyCrateSpec[][]): void {
    for (let i = 0; i < INPUT_BELT_COUNT; i++) {
      const bx = this.getColumnX(i);

      const frame = this.add.graphics().setDepth(2);
      frame.fillStyle(0x090f1c, 0.96);
      frame.fillRoundedRect(
        bx - INPUT_BELT_W / 2 - 3,
        INPUT_BELT_TOP_Y - 4,
        INPUT_BELT_W + 6,
        INPUT_BELT_H + 8,
        16,
      );
      frame.lineStyle(2, 0x334155, 0.85);
      frame.strokeRoundedRect(
        bx - INPUT_BELT_W / 2 - 3,
        INPUT_BELT_TOP_Y - 4,
        INPUT_BELT_W + 6,
        INPUT_BELT_H + 8,
        16,
      );

      const tile = this.add
        .tileSprite(bx, INPUT_BELT_TOP_Y + INPUT_BELT_H / 2, INPUT_BELT_W - 2, INPUT_BELT_H - 4, ASSEMBLR_TEX.inputBeltV)
        .setDepth(4);

      const lip = this.add.graphics().setDepth(6);
      lip.fillStyle(0x38bdf8, 0.28);
      lip.fillRoundedRect(bx - 30, INPUT_BELT_TOP_Y - 2, 60, 5, 2.5);

      const overflowText = this.add
        .text(bx, INPUT_BELT_TOP_Y + INPUT_BELT_H - 16, '', {
          fontFamily: UI_FONT,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffd87a',
          backgroundColor: '#0b1220',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(0.5)
        .setDepth(26);

      const queue = beltSpecs[i].map((spec) => this.createInputCrateVisual(spec, i, bx));
      const column: InputBeltColumn = { index: i, x: bx, tile, queue, overflowText };
      this.inputBelts.push(column);
      this.layoutInputBelt(column, false);
    }
  }

  private createInputCrateVisual(
    spec: SupplyCrateSpec,
    beltIndex: number,
    bx: number,
  ): InputCrateVisual {
    const entry = PALETTE[PART_MAP[spec.part].color];
    const container = this.add.container(bx, INPUT_BELT_TOP_Y + 42).setDepth(18);

    const bg = this.add.graphics();
    bg.fillStyle(0x0b1220, 0.96);
    bg.fillRoundedRect(-33, -29, 66, 58, 12);
    bg.lineStyle(2.2, entry.color, 0.92);
    bg.strokeRoundedRect(-33, -29, 66, 58, 12);
    bg.fillStyle(entry.color, 0.14);
    bg.fillRoundedRect(-29, -25, 58, 50, 9);

    const icon = this.add.image(0, -6, ASSEMBLR_TEX.part(spec.part)).setDisplaySize(34, 34);

    const pill = this.add.graphics();
    pill.fillStyle(0x0f172a, 0.95);
    pill.fillRoundedRect(-17, 11, 34, 15, 6);
    pill.lineStyle(1.2, entry.light, 0.8);
    pill.strokeRoundedRect(-17, 11, 34, 15, 6);

    const qtyText = this.add
      .text(0, 18.5, `×${spec.quantity}`, {
        fontFamily: UI_FONT,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0.5);

    const hitZone = this.add.zone(0, 0, 78, 66).setInteractive({ useHandCursor: true });
    container.add([bg, icon, pill, qtyText, hitZone]);

    const visual: InputCrateVisual = {
      part: spec.part,
      quantity: spec.quantity,
      beltIndex,
      container,
      hitZone,
    };

    hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.gameOver) return;
      const col = this.inputBelts[beltIndex];
      if (!col || col.queue[0] !== visual) return;
      sound.unlock();
      this.dragState = {
        crate: visual,
        beltIndex,
        startX: pointer.x,
        startY: pointer.y,
        moved: false,
        hoveredSlot: null,
      };
      visual.container.setDepth(50);
      this.tweens.add({
        targets: visual.container,
        scale: 1.08,
        duration: 85,
        ease: 'Quad.easeOut',
      });
    });

    return visual;
  }

  private layoutInputBelt(col: InputBeltColumn, animate: boolean): void {
    col.queue.forEach((item, idx) => {
      const visible = idx < MAX_VISIBLE_INPUT_ITEMS;
      item.container.setVisible(visible);
      if (!visible) return;
      const targetY = INPUT_BELT_TOP_Y + 42 + idx * INPUT_ITEM_GAP;
      const targetScale = idx === 0 ? 1 : idx === 1 ? 0.92 : 0.85;
      const targetAlpha = idx === 0 ? 1 : idx === 1 ? 0.92 : 0.84;

      if (animate) {
        this.tweens.add({
          targets: item.container,
          x: col.x,
          y: targetY,
          scale: targetScale,
          alpha: targetAlpha,
          duration: 180,
          ease: 'Back.easeOut',
        });
      } else {
        item.container.setPosition(col.x, targetY).setScale(targetScale).setAlpha(targetAlpha);
      }
      item.container.setDepth(idx === 0 ? 20 : 18 - idx);
    });

    const overflow = col.queue.length - MAX_VISIBLE_INPUT_ITEMS;
    if (overflow > 0) {
      col.overflowText.setText(`+${overflow}`).setVisible(true);
    } else {
      col.overflowText.setVisible(false);
    }
  }

  private setupDragHandlers(): void {
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      const drag = this.dragState;
      if (!drag) return;
      if (Math.hypot(pointer.x - drag.startX, pointer.y - drag.startY) > 10) {
        drag.moved = true;
      }
      if (!drag.moved) return;
      drag.crate.container.setPosition(pointer.x, pointer.y);

      const hovered = this.stagingSlots.find(
        (slot) =>
          slot.part === null &&
          !slot.arriving &&
          Math.abs(pointer.x - slot.x) <= SLOT_W * 0.65 &&
          Math.abs(pointer.y - slot.y) <= SLOT_H * 0.85,
      );
      drag.hoveredSlot = hovered ? hovered.index : null;
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      const drag = this.dragState;
      this.dragState = null;
      if (!drag) return;

      const col = this.inputBelts[drag.beltIndex];
      let targetSlot: StagingSlot | undefined;

      if (drag.moved) {
        targetSlot = this.stagingSlots.find(
          (slot) =>
            slot.part === null &&
            !slot.arriving &&
            Math.abs(pointer.x - slot.x) <= SLOT_W * 0.65 &&
            Math.abs(pointer.y - slot.y) <= SLOT_H * 0.85,
        );
      } else {
        // Quick tap loads directly into the matching column slot if open, else first open slot
        const own = this.stagingSlots[drag.beltIndex];
        targetSlot =
          own && own.part === null && !own.arriving
            ? own
            : this.stagingSlots.find((slot) => slot.part === null && !slot.arriving);
      }

      if (targetSlot) {
        this.loadCrateIntoSlot(drag.crate, col, targetSlot);
      } else {
        if (!drag.moved) {
          sound.playError();
          this.cameras.main.shake(90, 0.003);
        }
        this.layoutInputBelt(col, true);
      }
    });
  }

  private loadCrateIntoSlot(
    crate: InputCrateVisual,
    col: InputBeltColumn,
    slot: StagingSlot,
  ): void {
    col.queue.shift();
    this.layoutInputBelt(col, true);

    slot.part = crate.part;
    slot.remaining = crate.quantity;
    slot.arriving = true;
    slot.unloadCooldownMs = 0;
    slot.blocked = false;

    const flyX = crate.container.x;
    const flyY = crate.container.y;
    crate.container.destroy();
    sound.playDock();

    const flyer = this.add
      .image(flyX, flyY, ASSEMBLR_TEX.part(slot.part))
      .setDisplaySize(40, 40)
      .setDepth(45);

    this.tweens.add({
      targets: flyer,
      x: slot.x,
      y: slot.y - 6,
      duration: 150,
      ease: 'Back.easeOut',
      onComplete: () => {
        flyer.destroy();
        slot.arriving = false;
        this.redrawStagingSlot(slot);
        this.tweens.add({
          targets: slot.container,
          scale: { from: 1.12, to: 1 },
          duration: 130,
          ease: 'Back.easeOut',
        });
      },
    });
  }

  private redrawStagingSlot(slot: StagingSlot): void {
    slot.bg.clear();
    slot.qtyPill.clear();
    slot.chevron.clear();

    const hw = SLOT_W / 2;
    const hh = SLOT_H / 2;

    if (!slot.part || slot.remaining <= 0 || slot.arriving) {
      slot.bg.fillStyle(0x111a2c, 0.9);
      slot.bg.fillRoundedRect(-hw, -hh, SLOT_W, SLOT_H, 14);
      slot.bg.lineStyle(1.6, 0x334155, 0.72);
      slot.bg.strokeRoundedRect(-hw, -hh, SLOT_W, SLOT_H, 14);
      slot.bg.fillStyle(0x1e293b, 0.8);
      slot.bg.fillCircle(0, 0, 5.5);
      slot.icon.setVisible(false);
      slot.qtyPill.setVisible(false);
      slot.qtyText.setVisible(false);
      slot.chevron.setVisible(false);
      return;
    }

    const entry = PALETTE[PART_MAP[slot.part].color];
    const borderCol = slot.blocked ? 0xfbbf24 : 0x4ade80;

    slot.bg.fillStyle(0x142036, 0.98);
    slot.bg.fillRoundedRect(-hw, -hh, SLOT_W, SLOT_H, 14);
    slot.bg.fillStyle(entry.color, slot.blocked ? 0.1 : 0.2);
    slot.bg.fillRoundedRect(-hw + 4, -hh + 4, SLOT_W - 8, SLOT_H - 8, 11);
    slot.bg.lineStyle(slot.blocked ? 2.4 : 2.8, borderCol, 0.95);
    slot.bg.strokeRoundedRect(-hw, -hh, SLOT_W, SLOT_H, 14);

    slot.chevron.lineStyle(2.4, borderCol, slot.blocked ? 0.45 : 0.95);
    slot.chevron.beginPath();
    slot.chevron.moveTo(-7, -hh + 11);
    slot.chevron.lineTo(0, -hh + 5);
    slot.chevron.lineTo(7, -hh + 11);
    slot.chevron.strokePath();
    slot.chevron.setVisible(true);

    slot.icon.setTexture(ASSEMBLR_TEX.part(slot.part)).setDisplaySize(40, 40).setVisible(true);

    slot.qtyPill.fillStyle(0x09101c, 0.95);
    slot.qtyPill.fillRoundedRect(-17, 12, 34, 17, 7);
    slot.qtyPill.lineStyle(1.3, borderCol, 0.85);
    slot.qtyPill.strokeRoundedRect(-17, 12, 34, 17, 7);
    slot.qtyPill.setVisible(true);

    slot.qtyText.setText(`${slot.remaining}`).setVisible(true);
  }

  private spawnInitialRobots(): void {
    this.robots.forEach((slot) => {
      const next = this.takeNextCustomerOrder();
      if (next) slot.robot.arriveWithOrder(next, 0);
    });
  }

  private takeNextCustomerOrder(): RobotOrder | null {
    if (this.nextCustomerIndex >= this.customerQueue.length) return null;
    const order = this.customerQueue[this.nextCustomerIndex];
    this.nextCustomerIndex += 1;
    return order;
  }

  private getBeltPoint(s: number): Point {
    let wrapped = s % LOOP_PERIMETER;
    if (wrapped < 0) wrapped += LOOP_PERIMETER;

    if (wrapped < LOOP_W) return { x: LOOP_LEFT + wrapped, y: LOOP_TOP };
    wrapped -= LOOP_W;
    if (wrapped < LOOP_H) return { x: LOOP_RIGHT, y: LOOP_TOP + wrapped };
    wrapped -= LOOP_H;
    if (wrapped < LOOP_W) return { x: LOOP_RIGHT - wrapped, y: LOOP_BOTTOM };
    wrapped -= LOOP_W;
    return { x: LOOP_LEFT, y: LOOP_BOTTOM - wrapped };
  }

  private getPalletS(index: number): number {
    return (index * SLOT_SPACING + this.beltProgress) % LOOP_PERIMETER;
  }

  private getOccupiedBeltCount(): number {
    let count = 0;
    for (const pallet of this.beltPallets) {
      if (pallet.part !== null) count += 1;
    }
    return count;
  }

  private getTotalFeederPartCount(): number {
    let count = 0;
    for (const feeder of this.feeders) count += feeder.parts.length;
    return count;
  }

  private positionBeltPallets(): void {
    for (const pallet of this.beltPallets) {
      const pt = this.getBeltPoint(this.getPalletS(pallet.index));
      pallet.container.setPosition(pt.x, pt.y);
    }
  }

  private redrawPallet(pallet: BeltPallet, highlightDanger: boolean): void {
    pallet.pad.clear();
    if (!pallet.part) {
      pallet.pad.fillStyle(0x0f172a, 0.72);
      pallet.pad.fillRoundedRect(-14, -14, 28, 28, 7);
      pallet.pad.lineStyle(1.2, 0x334155, 0.55);
      pallet.pad.strokeRoundedRect(-14, -14, 28, 28, 7);
      pallet.sprite.setVisible(false);
      return;
    }

    const entry = PALETTE[PART_MAP[pallet.part].color];
    pallet.pad.fillStyle(0x0f172a, 0.92);
    pallet.pad.fillRoundedRect(-17, -17, 34, 34, 8);
    pallet.pad.lineStyle(2, highlightDanger ? 0xf87171 : entry.color, 0.92);
    pallet.pad.strokeRoundedRect(-17, -17, 34, 34, 8);

    pallet.sprite.setTexture(ASSEMBLR_TEX.part(pallet.part)).setDisplaySize(29, 29).setVisible(true);
  }

  private findEmptyPalletOverGate(targetS: number): BeltPallet | null {
    let best: BeltPallet | null = null;
    let bestDist = Infinity;
    for (const pallet of this.beltPallets) {
      if (pallet.part !== null) continue;
      const ps = this.getPalletS(pallet.index);
      let d = Math.abs(ps - targetS);
      if (d > LOOP_PERIMETER / 2) d = LOOP_PERIMETER - d;
      if (d <= TRANSFER_RADIUS && d < bestDist) {
        bestDist = d;
        best = pallet;
      }
    }
    return best;
  }

  private tryTransferAtGate(feeder: DedicatedFeeder, fp: FeederPart): boolean {
    const pallet = this.findEmptyPalletOverGate(feeder.gateS);
    if (!pallet) return false;

    pallet.part = fp.part;
    this.redrawPallet(pallet, false);
    this.jamTimerMs = 0;
    this.drawGateLight(feeder, PALETTE[PART_MAP[fp.part].color].light);
    this.tweens.add({
      targets: pallet.sprite,
      scale: { from: 0.25, to: 29 / 64 },
      duration: 130,
      ease: 'Back.easeOut',
    });
    fp.sprite.destroy();
    return true;
  }

  private unloadOnePartOntoFeeder(slot: StagingSlot, feeder: DedicatedFeeder): void {
    if (!slot.part) return;
    const part = slot.part;
    slot.remaining -= 1;

    const start = feeder.waypoints[0];
    // Render parts sliding underneath the South robot platform (depth 14 < robot depth 24)
    const sprite = this.add
      .image(start.x, start.y, ASSEMBLR_TEX.part(part))
      .setDisplaySize(24, 24)
      .setDepth(14);

    feeder.parts.push({
      part,
      sprite,
      waypoints: feeder.waypoints,
      segIndex: 1,
      x: start.x,
      y: start.y,
      atGate: false,
    });

    sound.playLaunch();
    this.drawGateLight(feeder, PALETTE[PART_MAP[part].color].light);

    if (slot.remaining <= 0) {
      slot.part = null;
      slot.remaining = 0;
      slot.blocked = false;
      slot.unloadCooldownMs = 0;
    } else {
      slot.unloadCooldownMs = UNLOAD_INTERVAL_MS;
    }
    this.redrawStagingSlot(slot);
  }

  private refreshHud(): void {
    const ratio = Math.min(1, this.customersServed / TOTAL_CUSTOMERS);
    this.progressFill.clear();
    if (ratio > 0) {
      this.progressFill.fillStyle(0x22c55e, 0.28);
      this.progressFill.fillRoundedRect(270 - 80, 14, 160 * ratio, 32, 12);
    }
    this.progressText.setText(`${this.customersServed} / ${TOTAL_CUSTOMERS}`);

    const occupied = this.getOccupiedBeltCount();
    const fullRatio = occupied / CENTRAL_BELT_CAPACITY;
    const jamRatio = Math.min(1, this.jamTimerMs / JAM_GRACE_MS);

    this.beltCountText.setText(`${occupied} / ${CENTRAL_BELT_CAPACITY}`);
    if (occupied >= CENTRAL_BELT_CAPACITY) {
      this.beltCountText.setColor('#f87171');
      this.beltLabelText.setText('FULL').setColor('#f87171');
    } else if (occupied >= CENTRAL_BELT_CAPACITY - 3) {
      this.beltCountText.setColor('#fbbf24');
      this.beltLabelText.setText('BELT').setColor('#fbbf24');
    } else {
      this.beltCountText.setColor('#f8fafc');
      this.beltLabelText.setText('BELT').setColor('#64748b');
    }

    const midY = (LOOP_TOP + LOOP_BOTTOM) / 2;
    this.courtyardGfx.clear();
    const cx = 270;
    const r = 52;
    this.courtyardGfx.lineStyle(9, 0x1e293b, 0.9);
    this.courtyardGfx.strokeCircle(cx, midY, r);

    if (fullRatio > 0) {
      const col =
        occupied >= CENTRAL_BELT_CAPACITY
          ? 0xf87171
          : occupied >= CENTRAL_BELT_CAPACITY - 3
            ? 0xfbbf24
            : 0x00cccb;
      this.courtyardGfx.lineStyle(9, col, 0.95);
      this.courtyardGfx.beginPath();
      this.courtyardGfx.arc(cx, midY, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fullRatio, false);
      this.courtyardGfx.strokePath();
    }

    if (jamRatio > 0) {
      this.courtyardGfx.lineStyle(4, 0xef4444, 0.95);
      this.courtyardGfx.beginPath();
      this.courtyardGfx.arc(cx, midY, r + 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * jamRatio, false);
      this.courtyardGfx.strokePath();
    }
  }

  private finishRun(won: boolean): void {
    if (this.gameOver) return;
    this.gameOver = true;

    if (won) {
      sound.playWin();
    } else {
      sound.playJam();
      this.cameras.main.shake(260, 0.008);
    }

    const result: AssemblrResultData = {
      won,
      customersServed: this.customersServed,
      totalCustomers: TOTAL_CUSTOMERS,
      partsDelivered: this.partsDelivered,
      elapsedSeconds: this.elapsedMs / 1000,
    };

    this.time.delayedCall(won ? 680 : 520, () => {
      this.scene.start(ASSEMBLR_SCENES.result, result);
    });
  }

  private checkVictory(): void {
    if (!this.gameOver && this.customersServed >= TOTAL_CUSTOMERS) {
      this.finishRun(true);
    }
  }

  update(_time: number, rawDelta: number): void {
    if (this.gameOver) return;

    const dt = Math.min(rawDelta, 50) * this.speedMultiplier;
    const dtSec = dt / 1000;
    this.elapsedMs += dt;
    this.pulsePhase += dtSec * 4.5;

    const centralBeltSpeed = getCentralBeltSpeed(this.customersServed);

    // 1. Scroll central belt clockwise (all 4 edges scroll forward in local space;
    // bottom and left use angle=180 rather than flipX/flipY so UV scroll matches chevron direction).
    if (this.centralTiles) {
      this.centralTiles.top.tilePositionX -= centralBeltSpeed * dtSec;
      this.centralTiles.bottom.tilePositionX -= centralBeltSpeed * dtSec;
      this.centralTiles.right.tilePositionY -= centralBeltSpeed * dtSec;
      this.centralTiles.left.tilePositionY -= centralBeltSpeed * dtSec;
    }
    for (const col of this.inputBelts) {
      col.tile.tilePositionY += 28 * dtSec;
    }
    for (const feeder of this.feeders) {
      for (const ts of feeder.tileSprites) {
        ts.tilePositionY += FEEDER_PART_SPEED * 0.42 * dtSec;
      }
    }

    // 2. Advance revolving 16-pallet central rectangular belt
    this.beltProgress = (this.beltProgress + centralBeltSpeed * dtSec) % LOOP_PERIMETER;
    this.positionBeltPallets();

    // 3. Auto-unload staging slots onto dedicated feeder belts (STRICTLY NO QUEUING).
    // If central belt is full (counting in-flight parts already animating on feeder belts),
    // NONE of the slots unload anything onto a feeder belt.
    const occupied = this.getOccupiedBeltCount();
    const inFlight = this.getTotalFeederPartCount();
    const centralHasSpace = occupied + inFlight < CENTRAL_BELT_CAPACITY;
    let remainingBudget = Math.max(0, CENTRAL_BELT_CAPACITY - (occupied + inFlight));

    for (let i = 0; i < this.stagingSlots.length; i++) {
      const slot = this.stagingSlots[i];
      const feeder = this.feeders[i];
      if (!slot.part || slot.remaining <= 0 || slot.arriving) continue;

      const feederHasSpace = feeder.parts.length < FEEDER_BELT_CAPACITY;
      const shouldBlock = !centralHasSpace || remainingBudget <= 0 || !feederHasSpace;
      if (shouldBlock !== slot.blocked) {
        slot.blocked = shouldBlock;
        this.redrawStagingSlot(slot);
      }
      if (shouldBlock) continue;

      slot.unloadCooldownMs -= dt;
      if (slot.unloadCooldownMs <= 0) {
        this.unloadOnePartOntoFeeder(slot, feeder);
        remainingBudget -= 1;
      }
    }

    // 4. Animate parts moving along their dedicated feeder belts.
    // A part transfers to the main conveyor ONLY when a free pallet passes over
    // that feeder belt's unload point; trailing parts hold cleanly behind it.
    for (const feeder of this.feeders) {
      for (let i = 0; i < feeder.parts.length; ) {
        const fp = feeder.parts[i];

        if (fp.atGate) {
          if (this.tryTransferAtGate(feeder, fp)) {
            feeder.parts.splice(i, 1);
            continue;
          }
          i += 1;
          continue;
        }

        // Prevent trailing parts from overlapping a part waiting ahead at the gate
        if (i > 0) {
          const ahead = feeder.parts[i - 1];
          const gapToAhead = Math.hypot(ahead.x - fp.x, ahead.y - fp.y);
          if (gapToAhead < MIN_FEEDER_PART_GAP) {
            i += 1;
            continue;
          }
        }

        const target = fp.waypoints[fp.segIndex];
        const dx = target.x - fp.x;
        const dy = target.y - fp.y;
        const dist = Math.hypot(dx, dy);
        const step = FEEDER_PART_SPEED * dtSec;

        if (dist <= step) {
          fp.x = target.x;
          fp.y = target.y;
          fp.segIndex += 1;
          if (fp.segIndex >= fp.waypoints.length) {
            fp.atGate = true;
            fp.sprite.setPosition(fp.x, fp.y);
            if (this.tryTransferAtGate(feeder, fp)) {
              feeder.parts.splice(i, 1);
              continue;
            }
            i += 1;
            continue;
          }
        } else {
          fp.x += (dx / dist) * step;
          fp.y += (dy / dist) * step;
        }
        fp.sprite.setPosition(fp.x, fp.y);
        i += 1;
      }
    }

    // 5. Advance cardinal robots & grab matching parts passing their intake zones
    let grabbedThisTick = false;
    for (const slot of this.robots) {
      const { robot, intakeS } = slot;
      robot.step(dt);
      if (!robot.isActiveOrder() || robot.grabCooldownMs > 0) continue;

      for (const pallet of this.beltPallets) {
        if (!pallet.part) continue;
        if (!robot.needsPart(pallet.part)) continue;

        const ps = this.getPalletS(pallet.index);
        let d = Math.abs(ps - intakeS);
        if (d > LOOP_PERIMETER / 2) d = LOOP_PERIMETER - d;
        if (d > GRAB_RADIUS) continue;

        const part = pallet.part;
        const pt = this.getBeltPoint(ps);
        pallet.part = null;
        this.redrawPallet(pallet, false);
        this.partsDelivered += 1;
        grabbedThisTick = true;

        const completed = robot.deliverPart(part, pt.x, pt.y);
        if (completed) {
          this.customersServed += 1;
          robot.playAssembleAndDespawn(() => {
            if (this.gameOver) return;
            const nextOrder = this.takeNextCustomerOrder();
            if (nextOrder) {
              robot.arriveWithOrder(nextOrder, 80);
            } else {
              robot.hideEmpty();
            }
            this.checkVictory();
          });
          this.checkVictory();
        }
        break;
      }
    }

    // 6. Central belt jam detection (only when all 16 pallets are full & none grabbed for JAM_GRACE_MS)
    const nowOccupied = this.getOccupiedBeltCount();
    const isFull = nowOccupied >= CENTRAL_BELT_CAPACITY;
    if (isFull && !grabbedThisTick) {
      this.jamTimerMs += dt;
      const dangerBlink = Math.sin(this.pulsePhase * 2.2) > 0;
      for (const pallet of this.beltPallets) {
        this.redrawPallet(pallet, dangerBlink);
      }
      for (const feeder of this.feeders) {
        this.drawGateLight(feeder, 0xf87171);
      }
      if (this.jamTimerMs >= JAM_GRACE_MS) {
        this.finishRun(false);
        return;
      }
    } else if (this.jamTimerMs > 0) {
      this.jamTimerMs = 0;
      for (const pallet of this.beltPallets) {
        this.redrawPallet(pallet, false);
      }
      for (const feeder of this.feeders) {
        this.drawGateLight(feeder, 0x38bdf8);
      }
    } else if (nowOccupied >= CENTRAL_BELT_CAPACITY - 3) {
      for (const feeder of this.feeders) {
        this.drawGateLight(feeder, 0xfbbf24);
      }
    } else {
      for (const feeder of this.feeders) {
        this.drawGateLight(feeder, 0x38bdf8);
      }
    }

    this.refreshHud();
  }
}
