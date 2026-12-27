import Phaser from 'phaser';
import { sound } from '../../../shared/audio';
import { drawBlueprintBackground } from '../../../shared/ui';
import {
  JAM_GRACE_MS,
  LOOP_BOTTOM,
  LOOP_H,
  LOOP_LEFT,
  LOOP_RIGHT,
  LOOP_TOP,
  LOOP_W,
} from '../layout';
import { CentralBelt } from '../objects/CentralBelt';
import { FeederBelts } from '../objects/FeederBelts';
import { GameHud } from '../objects/GameHud';
import { InputDeck } from '../objects/InputDeck';
import { RobotCustomer } from '../objects/RobotCustomer';
import {
  ASSEMBLR_SCENES,
  CENTRAL_BELT_CAPACITY,
  generateSolvableRun,
  getCentralBeltSpeed,
  TOTAL_CUSTOMERS,
} from '../parts';
import type { AssemblrResultData, RobotOrder, RobotSide } from '../types';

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
  private jamTimerMs = 0;
  private pulsePhase = 0;

  private hud!: GameHud;
  private centralBelt!: CentralBelt;
  private feeders!: FeederBelts;
  private inputDeck!: InputDeck;
  private robots: RobotSlot[] = [];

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
    this.pulsePhase = 0;
    this.robots = [];

    drawBlueprintBackground(this, width, height);

    this.hud = new GameHud(this, width, () => {
      sound.playDock();
      this.scene.restart();
    });
    this.feeders = new FeederBelts(this);
    this.centralBelt = new CentralBelt(this);
    this.buildRobots();
    this.inputDeck = new InputDeck(this, width, generated.inputBelts, () => this.gameOver);
    this.spawnInitialRobots();
    this.refreshHud();

    this.cameras.main.fadeIn(160, 10, 16, 28);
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

  private spawnInitialRobots(): void {
    for (const slot of this.robots) {
      const next = this.takeNextCustomerOrder();
      if (next) slot.robot.arriveWithOrder(next, 0);
    }
  }

  private takeNextCustomerOrder(): RobotOrder | null {
    if (this.nextCustomerIndex >= this.customerQueue.length) return null;
    const order = this.customerQueue[this.nextCustomerIndex];
    this.nextCustomerIndex += 1;
    return order;
  }

  private refreshHud(): void {
    this.hud.refreshProgress(this.customersServed);
    this.centralBelt.updateJamRing(this.jamTimerMs);
  }

  private checkVictory(): void {
    if (!this.gameOver && this.customersServed >= TOTAL_CUSTOMERS) {
      this.finishRun(true);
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

  private stepRobots(dt: number): boolean {
    let grabbedAny = false;
    for (const { robot, intakeS } of this.robots) {
      robot.step(dt);
      if (!robot.isActiveOrder() || robot.grabCooldownMs > 0) continue;

      const taken = this.centralBelt.tryTakeMatchingPart(intakeS, (part) => robot.needsPart(part));
      if (!taken) continue;

      this.partsDelivered += 1;
      grabbedAny = true;

      if (robot.deliverPart(taken.part, taken.x, taken.y)) {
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
    }
    return grabbedAny;
  }

  private stepJamCheck(dt: number, grabbedThisTick: boolean): boolean {
    const occupied = this.centralBelt.getOccupiedCount();
    const isFull = occupied >= CENTRAL_BELT_CAPACITY;

    if (isFull && !grabbedThisTick) {
      this.jamTimerMs += dt;
      this.centralBelt.setDangerBlink(Math.sin(this.pulsePhase * 2.2) > 0);
      this.feeders.setAllGateLights(0xf87171);
      if (this.jamTimerMs >= JAM_GRACE_MS) {
        this.finishRun(false);
        return true;
      }
      return false;
    }

    if (this.jamTimerMs > 0) {
      this.jamTimerMs = 0;
      this.centralBelt.setDangerBlink(false);
    }

    this.feeders.setAllGateLights(occupied >= CENTRAL_BELT_CAPACITY - 3 ? 0xfbbf24 : 0x38bdf8);
    return false;
  }

  update(_time: number, rawDelta: number): void {
    if (this.gameOver) return;

    const dt = Math.min(rawDelta, 50) * this.hud.getSpeedMultiplier();
    const dtSec = dt / 1000;
    this.elapsedMs += dt;
    this.pulsePhase += dtSec * 4.5;

    this.centralBelt.step(getCentralBeltSpeed(this.customersServed), dtSec);
    this.inputDeck.step(dt, dtSec, this.centralBelt.getOccupiedCount(), this.feeders);
    if (this.feeders.step(dtSec, this.centralBelt)) {
      this.jamTimerMs = 0;
    }

    const grabbed = this.stepRobots(dt);
    if (this.stepJamCheck(dt, grabbed)) return;

    this.refreshHud();
  }
}
