import type Phaser from 'phaser';
import { sound } from '../../../shared/audio';
import { PALETTE } from '../../../shared/palette';
import {
  DOCK_Y,
  FEEDER_PART_SPEED,
  getColumnX,
  LEFT_DOCK_X,
  LOOP_BOTTOM,
  LOOP_H,
  LOOP_LEFT,
  LOOP_RIGHT,
  LOOP_TOP,
  LOOP_W,
  MIN_FEEDER_PART_GAP,
  type Point,
  RIGHT_DOCK_X,
  SIDE_GATE_Y,
  SLOT_H,
  SLOT_ROW_Y,
} from '../layout';
import { FEEDER_BELT_CAPACITY, PART_MAP, STAGING_SLOT_COUNT } from '../parts';
import { ASSEMBLR_TEX } from '../textures';
import type { PartKey } from '../types';
import type { CentralBelt } from './CentralBelt';

interface FeederPart {
  part: PartKey;
  container: Phaser.GameObjects.Container;
  waypoints: Point[];
  segIndex: number;
  x: number;
  y: number;
  atGate: boolean;
}

interface DedicatedFeeder {
  slotX: number;
  dockX: number;
  dockY: number;
  gateS: number;
  waypoints: Point[];
  parts: FeederPart[];
  tileSprites: Phaser.GameObjects.TileSprite[];
  gateLight: Phaser.GameObjects.Graphics;
  slotSquares: Phaser.GameObjects.Graphics;
}

/**
 * 5 dedicated feeder belts connecting each staging slot to its square transfer
 * dock on the central belt: outer lanes (0 & 4) enter the sides one pallet
 * above the bottom corners; central three lanes (1, 2, 3) run straight up.
 */
export class FeederBelts {
  private scene: Phaser.Scene;
  private feeders: DedicatedFeeder[] = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const startY = SLOT_ROW_Y - SLOT_H / 2;

    for (let i = 0; i < STAGING_SLOT_COUNT; i++) {
      const slotX = getColumnX(i);
      const isLeftSide = i === 0;
      const isRightSide = i === STAGING_SLOT_COUNT - 1;
      const isSide = isLeftSide || isRightSide;

      let dockX: number;
      let dockY: number;
      let gateS: number;
      let waypoints: Point[];
      const tileSprites: Phaser.GameObjects.TileSprite[] = [];
      const housing = scene.add.graphics().setDepth(3);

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
          { x: dockX, y: dockY },
        ];

        const vLen = startY - SIDE_GATE_Y;
        const hLen = Math.abs(targetX - slotX);

        housing.fillStyle(0x0b1220, 0.92);
        housing.fillRoundedRect(slotX - 15, SIDE_GATE_Y - 12, 30, vLen + 16, 8);
        housing.fillRoundedRect(Math.min(slotX, targetX) - 12, SIDE_GATE_Y - 15, hLen + 12, 30, 8);
        housing.lineStyle(1.5, 0x334155, 0.85);
        housing.strokeRoundedRect(slotX - 15, SIDE_GATE_Y - 12, 30, vLen + 16, 8);
        housing.strokeRoundedRect(Math.min(slotX, targetX) - 12, SIDE_GATE_Y - 15, hLen + 12, 30, 8);

        tileSprites.push(
          scene.add
            .tileSprite(slotX, (startY + SIDE_GATE_Y) / 2, 26, vLen, ASSEMBLR_TEX.feederV)
            .setDepth(4),
          scene.add
            .tileSprite((slotX + targetX) / 2, SIDE_GATE_Y, 26, hLen, ASSEMBLR_TEX.feederV)
            .setAngle(isLeftSide ? 90 : -90)
            .setDepth(4),
        );

        const capGfx = scene.add.graphics().setDepth(5);
        capGfx.fillStyle(0x1e293b, 1);
        capGfx.fillRoundedRect(slotX - 14, SIDE_GATE_Y - 14, 28, 28, 7);
        capGfx.lineStyle(1.6, 0x475569, 0.9);
        capGfx.strokeRoundedRect(slotX - 14, SIDE_GATE_Y - 14, 28, 28, 7);
        capGfx.fillStyle(0x38bdf8, 0.7);
        capGfx.fillCircle(slotX, SIDE_GATE_Y, 2.8);
      } else {
        dockX = slotX;
        dockY = DOCK_Y;
        gateS = LOOP_W + LOOP_H + (LOOP_RIGHT - slotX);
        waypoints = [
          { x: slotX, y: startY },
          { x: slotX, y: dockY },
        ];
        const segLen = startY - LOOP_BOTTOM;
        housing.fillStyle(0x0b1220, 0.92);
        housing.fillRoundedRect(slotX - 15, LOOP_BOTTOM, 30, segLen + 4, 8);
        housing.lineStyle(1.5, 0x334155, 0.85);
        housing.strokeRoundedRect(slotX - 15, LOOP_BOTTOM, 30, segLen + 4, 8);

        tileSprites.push(
          scene.add
            .tileSprite(slotX, (startY + LOOP_BOTTOM) / 2, 26, segLen, ASSEMBLR_TEX.feederV)
            .setDepth(4),
        );
      }

      const dock = scene.add.graphics().setDepth(12);
      dock.fillStyle(0x1e293b, 1);
      dock.fillRoundedRect(dockX - 13, dockY - 13, 26, 26, 7);
      dock.lineStyle(1.8, 0x475569, 0.95);
      dock.strokeRoundedRect(dockX - 13, dockY - 13, 26, 26, 7);

      const gateLight = scene.add.graphics().setDepth(13);
      const slotSquares = scene.add.graphics().setDepth(18);
      const feeder: DedicatedFeeder = {
        slotX,
        dockX,
        dockY,
        gateS,
        waypoints,
        parts: [],
        tileSprites,
        gateLight,
        slotSquares,
      };
      this.drawGateLight(feeder, 0x38bdf8);
      this.drawSlotSquares(feeder);
      this.feeders.push(feeder);
    }
  }

  getPartCount(index: number): number {
    return this.feeders[index]?.parts.length ?? 0;
  }

  unloadPart(index: number, part: PartKey): boolean {
    const feeder = this.feeders[index];
    if (!feeder || feeder.parts.length >= FEEDER_BELT_CAPACITY) return false;

    const start = { x: feeder.waypoints[0].x, y: feeder.waypoints[0].y - 18 };
    const entry = PALETTE[PART_MAP[part].color];
    // Above dock (12), gateLight (13), and staging slots (12); below central pallets (16) and South robot (24).
    const container = this.scene.add.container(start.x, start.y).setDepth(15);
    const pad = this.scene.add.graphics();
    pad.fillStyle(0x0f172a, 0.94);
    pad.fillRoundedRect(-13, -13, 26, 26, 6);
    pad.lineStyle(2, entry.color, 0.95);
    pad.strokeRoundedRect(-13, -13, 26, 26, 6);
    const icon = this.scene.add.image(0, 0, ASSEMBLR_TEX.part(part)).setDisplaySize(20, 20);
    container.add([pad, icon]);

    feeder.parts.push({
      part,
      container,
      waypoints: feeder.waypoints,
      segIndex: 1,
      x: start.x,
      y: start.y,
      atGate: false,
    });

    sound.playLaunch();
    this.drawGateLight(feeder, entry.light);
    this.drawSlotSquares(feeder);
    return true;
  }

  /**
   * Scrolls feeder textures (pausing when a part is stopped waiting at the
   * dock) and advances animating parts. Returns true if at least one part
   * transferred onto the central belt this tick.
   */
  step(dtSec: number, centralBelt: CentralBelt): boolean {
    let transferred = false;

    for (const feeder of this.feeders) {
      const heldAtGate = feeder.parts.some((fp) => fp.atGate);
      if (!heldAtGate) {
        for (const ts of feeder.tileSprites) {
          ts.tilePositionY += FEEDER_PART_SPEED * 0.42 * dtSec;
        }
      }

      for (let i = 0; i < feeder.parts.length; ) {
        const fp = feeder.parts[i];

        if (fp.atGate) {
          if (this.tryTransfer(feeder, fp, centralBelt)) {
            feeder.parts.splice(i, 1);
            this.drawSlotSquares(feeder);
            transferred = true;
            continue;
          }
          i += 1;
          continue;
        }

        if (i > 0) {
          const ahead = feeder.parts[i - 1];
          if (Math.hypot(ahead.x - fp.x, ahead.y - fp.y) < MIN_FEEDER_PART_GAP) {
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
            fp.container.setPosition(fp.x, fp.y);
            if (this.tryTransfer(feeder, fp, centralBelt)) {
              feeder.parts.splice(i, 1);
              this.drawSlotSquares(feeder);
              transferred = true;
              continue;
            }
            i += 1;
            continue;
          }
        } else {
          fp.x += (dx / dist) * step;
          fp.y += (dy / dist) * step;
        }
        fp.container.setPosition(fp.x, fp.y);
        i += 1;
      }
    }

    return transferred;
  }

  setAllGateLights(color: number): void {
    for (const feeder of this.feeders) {
      this.drawGateLight(feeder, color);
    }
  }

  private tryTransfer(feeder: DedicatedFeeder, fp: FeederPart, centralBelt: CentralBelt): boolean {
    if (!centralBelt.tryLoadAtGate(feeder.gateS, fp.part)) return false;
    this.drawGateLight(feeder, PALETTE[PART_MAP[fp.part].color].light);
    fp.container.destroy();
    return true;
  }

  /** Draws one small square slot pip per feeder capacity unit right above each staging slot. */
  private drawSlotSquares(feeder: DedicatedFeeder): void {
    feeder.slotSquares.clear();
    const size = 10;
    const gap = 5;
    const totalW = FEEDER_BELT_CAPACITY * size + Math.max(0, FEEDER_BELT_CAPACITY - 1) * gap;
    const startX = feeder.slotX - totalW / 2;
    const y = SLOT_ROW_Y - SLOT_H / 2 - 14;

    for (let i = 0; i < FEEDER_BELT_CAPACITY; i++) {
      const sx = startX + i * (size + gap);
      const occupant = feeder.parts[i];
      if (occupant) {
        const entry = PALETTE[PART_MAP[occupant.part].color];
        feeder.slotSquares.fillStyle(entry.color, 1);
        feeder.slotSquares.fillRoundedRect(sx, y, size, size, 2.5);
        feeder.slotSquares.lineStyle(1.4, entry.light, 0.95);
        feeder.slotSquares.strokeRoundedRect(sx, y, size, size, 2.5);
      } else {
        feeder.slotSquares.fillStyle(0x0b1220, 0.92);
        feeder.slotSquares.fillRoundedRect(sx, y, size, size, 2.5);
        feeder.slotSquares.lineStyle(1.3, 0x475569, 0.85);
        feeder.slotSquares.strokeRoundedRect(sx, y, size, size, 2.5);
      }
    }
  }

  private drawGateLight(feeder: DedicatedFeeder, color: number): void {
    feeder.gateLight.clear();
    feeder.gateLight.fillStyle(color, 0.28);
    feeder.gateLight.fillCircle(feeder.dockX, feeder.dockY, 8);
    feeder.gateLight.fillStyle(color, 1);
    feeder.gateLight.fillCircle(feeder.dockX, feeder.dockY, 3.4);
  }
}
