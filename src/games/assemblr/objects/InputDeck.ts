import type Phaser from 'phaser';
import { sound } from '../../../shared/audio';
import { PALETTE, UI_FONT } from '../../../shared/palette';
import {
  getColumnX,
  INPUT_BELT_H,
  INPUT_BELT_TOP_Y,
  INPUT_BELT_W,
  INPUT_ITEM_GAP,
  MAX_VISIBLE_INPUT_ITEMS,
  SLOT_H,
  SLOT_ROW_Y,
  SLOT_W,
  UNLOAD_INTERVAL_MS,
} from '../layout';
import {
  CENTRAL_BELT_CAPACITY,
  FEEDER_BELT_CAPACITY,
  INPUT_BELT_COUNT,
  PART_MAP,
  STAGING_SLOT_COUNT,
} from '../parts';
import { ASSEMBLR_TEX } from '../textures';
import type { PartKey, SupplyCrateSpec } from '../types';
import type { FeederBelts } from './FeederBelts';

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
}

/**
 * Owns the 5 vertical input belt columns, their tap/drag interaction, and the
 * 5 staging slots that auto-unload directly onto the dedicated feeder belts.
 */
export class InputDeck {
  private scene: Phaser.Scene;
  private isGameOver: () => boolean;
  private stagingSlots: StagingSlot[] = [];
  private inputBelts: InputBeltColumn[] = [];
  private dragState: DragState | null = null;

  constructor(
    scene: Phaser.Scene,
    width: number,
    beltSpecs: SupplyCrateSpec[][],
    isGameOver: () => boolean,
  ) {
    this.scene = scene;
    this.isGameOver = isGameOver;
    this.buildStagingSlots(width);
    this.buildInputColumns(beltSpecs);
    this.setupDragHandlers();
  }

  /** Scrolls input belt treads and auto-unloads staging slots (strictly no feeder queuing). */
  step(dt: number, dtSec: number, occupiedCentral: number, feeders: FeederBelts): void {
    for (const col of this.inputBelts) {
      col.tile.tilePositionY += 28 * dtSec;
    }

    const inFlight = feeders.getTotalInFlight();
    const centralHasSpace = occupiedCentral + inFlight < CENTRAL_BELT_CAPACITY;
    let remainingBudget = Math.max(0, CENTRAL_BELT_CAPACITY - (occupiedCentral + inFlight));

    for (const slot of this.stagingSlots) {
      if (!slot.part || slot.remaining <= 0 || slot.arriving) continue;

      const feederHasSpace = feeders.getPartCount(slot.index) < FEEDER_BELT_CAPACITY;
      const shouldBlock = !centralHasSpace || remainingBudget <= 0 || !feederHasSpace;
      if (shouldBlock !== slot.blocked) {
        slot.blocked = shouldBlock;
        this.redrawStagingSlot(slot);
      }
      if (shouldBlock) continue;

      slot.unloadCooldownMs -= dt;
      if (slot.unloadCooldownMs > 0) continue;

      const part = slot.part;
      if (!feeders.unloadPart(slot.index, part)) {
        slot.blocked = true;
        this.redrawStagingSlot(slot);
        continue;
      }
      slot.remaining -= 1;
      remainingBudget -= 1;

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
  }

  private buildStagingSlots(width: number): void {
    const deck = this.scene.add.graphics().setDepth(6);
    deck.fillStyle(0x0d1526, 0.88);
    deck.fillRoundedRect(14, SLOT_ROW_Y - 43, width - 28, 86, 18);
    deck.lineStyle(1.5, 0x334155, 0.7);
    deck.strokeRoundedRect(14, SLOT_ROW_Y - 43, width - 28, 86, 18);

    for (let i = 0; i < STAGING_SLOT_COUNT; i++) {
      const x = getColumnX(i);
      const container = this.scene.add.container(x, SLOT_ROW_Y).setDepth(15);

      const bg = this.scene.add.graphics();
      const chevron = this.scene.add.graphics().setVisible(false);
      const icon = this.scene.add
        .image(0, -6, ASSEMBLR_TEX.part('gear'))
        .setDisplaySize(42, 42)
        .setVisible(false);
      const qtyPill = this.scene.add.graphics().setVisible(false);
      const qtyText = this.scene.add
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

  private buildInputColumns(beltSpecs: SupplyCrateSpec[][]): void {
    for (let i = 0; i < INPUT_BELT_COUNT; i++) {
      const bx = getColumnX(i);

      const frame = this.scene.add.graphics().setDepth(2);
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

      const tile = this.scene.add
        .tileSprite(
          bx,
          INPUT_BELT_TOP_Y + INPUT_BELT_H / 2,
          INPUT_BELT_W - 2,
          INPUT_BELT_H - 4,
          ASSEMBLR_TEX.inputBeltV,
        )
        .setDepth(4);

      const lip = this.scene.add.graphics().setDepth(6);
      lip.fillStyle(0x38bdf8, 0.28);
      lip.fillRoundedRect(bx - 30, INPUT_BELT_TOP_Y - 2, 60, 5, 2.5);

      const overflowText = this.scene.add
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

      const queue = beltSpecs[i].map((spec) => this.createCrateVisual(spec, i, bx));
      const column: InputBeltColumn = { index: i, x: bx, tile, queue, overflowText };
      this.inputBelts.push(column);
      this.layoutColumn(column, false);
    }
  }

  private createCrateVisual(spec: SupplyCrateSpec, beltIndex: number, bx: number): InputCrateVisual {
    const entry = PALETTE[PART_MAP[spec.part].color];
    const container = this.scene.add.container(bx, INPUT_BELT_TOP_Y + 42).setDepth(18);

    const bg = this.scene.add.graphics();
    bg.fillStyle(0x0b1220, 0.96);
    bg.fillRoundedRect(-33, -29, 66, 58, 12);
    bg.lineStyle(2.2, entry.color, 0.92);
    bg.strokeRoundedRect(-33, -29, 66, 58, 12);
    bg.fillStyle(entry.color, 0.14);
    bg.fillRoundedRect(-29, -25, 58, 50, 9);

    const icon = this.scene.add.image(0, -6, ASSEMBLR_TEX.part(spec.part)).setDisplaySize(34, 34);

    const pill = this.scene.add.graphics();
    pill.fillStyle(0x0f172a, 0.95);
    pill.fillRoundedRect(-17, 11, 34, 15, 6);
    pill.lineStyle(1.2, entry.light, 0.8);
    pill.strokeRoundedRect(-17, 11, 34, 15, 6);

    const qtyText = this.scene.add
      .text(0, 18.5, `×${spec.quantity}`, {
        fontFamily: UI_FONT,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0.5);

    const hitZone = this.scene.add.zone(0, 0, 78, 66).setInteractive({ useHandCursor: true });
    container.add([bg, icon, pill, qtyText, hitZone]);

    const visual: InputCrateVisual = { part: spec.part, quantity: spec.quantity, beltIndex, container };

    hitZone.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.isGameOver()) return;
      const col = this.inputBelts[beltIndex];
      if (!col || col.queue[0] !== visual) return;
      sound.unlock();
      this.dragState = {
        crate: visual,
        beltIndex,
        startX: pointer.x,
        startY: pointer.y,
        moved: false,
      };
      visual.container.setDepth(50);
      this.scene.tweens.add({
        targets: visual.container,
        scale: 1.08,
        duration: 85,
        ease: 'Quad.easeOut',
      });
    });

    return visual;
  }

  private layoutColumn(col: InputBeltColumn, animate: boolean): void {
    col.queue.forEach((item, idx) => {
      const visible = idx < MAX_VISIBLE_INPUT_ITEMS;
      item.container.setVisible(visible);
      if (!visible) return;
      const targetY = INPUT_BELT_TOP_Y + 42 + idx * INPUT_ITEM_GAP;
      const targetScale = idx === 0 ? 1 : idx === 1 ? 0.92 : 0.85;
      const targetAlpha = idx === 0 ? 1 : idx === 1 ? 0.92 : 0.84;

      if (animate) {
        this.scene.tweens.add({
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
    this.scene.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      const drag = this.dragState;
      if (!drag) return;
      if (Math.hypot(pointer.x - drag.startX, pointer.y - drag.startY) > 10) {
        drag.moved = true;
      }
      if (!drag.moved) return;
      drag.crate.container.setPosition(pointer.x, pointer.y);
    });

    this.scene.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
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
          this.scene.cameras.main.shake(90, 0.003);
        }
        this.layoutColumn(col, true);
      }
    });
  }

  private loadCrateIntoSlot(crate: InputCrateVisual, col: InputBeltColumn, slot: StagingSlot): void {
    col.queue.shift();
    this.layoutColumn(col, true);

    slot.part = crate.part;
    slot.remaining = crate.quantity;
    slot.arriving = true;
    slot.unloadCooldownMs = 0;
    slot.blocked = false;

    const flyX = crate.container.x;
    const flyY = crate.container.y;
    crate.container.destroy();
    sound.playDock();

    const flyer = this.scene.add
      .image(flyX, flyY, ASSEMBLR_TEX.part(slot.part))
      .setDisplaySize(40, 40)
      .setDepth(45);

    this.scene.tweens.add({
      targets: flyer,
      x: slot.x,
      y: slot.y - 6,
      duration: 150,
      ease: 'Back.easeOut',
      onComplete: () => {
        flyer.destroy();
        slot.arriving = false;
        this.redrawStagingSlot(slot);
        this.scene.tweens.add({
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
}
