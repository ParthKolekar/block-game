import Phaser from 'phaser';
import { sound } from '../shared/audio';
import { createIconButton, drawBlueprintBackground } from '../shared/ui';
import { RESULT_SCENE_KEY, type ResultSceneData } from './ResultScene';

/**
 * Shared abstract base scene for all games.
 * Centralizes common round state, blueprint backdrop setup, fade-in transition,
 * mute button wiring, and ResultScene handoff.
 */
export abstract class BaseGameScene extends Phaser.Scene {
  protected gameOver = false;
  protected jamTimerMs = 0;
  protected pulsePhase = 0;
  protected startTimeMs = 0;

  /** Implement to initialize game-specific state and objects after base setup completes. */
  protected abstract setupScene(): void;

  create(): void {
    const { width, height } = this.scale;
    this.gameOver = false;
    this.jamTimerMs = 0;
    this.pulsePhase = 0;
    this.startTimeMs = this.time.now;

    drawBlueprintBackground(this, width, height);
    this.setupScene();
    this.cameras.main.fadeIn(180, 10, 16, 28);
  }

  protected getElapsedSeconds(): number {
    return Math.max(1, Math.round((this.time.now - this.startTimeMs) / 1000));
  }

  protected createMuteButton(x: number, y: number): {
    container: Phaser.GameObjects.Container;
    redraw: (icon: 'sound' | 'muted') => void;
  } {
    const muteBtn = createIconButton(
      this,
      x,
      y,
      sound.isMuted() ? 'muted' : 'sound',
      () => {
        const nowMuted = sound.toggleMute();
        muteBtn.redraw(nowMuted ? 'muted' : 'sound');
        if (!nowMuted) sound.playTap();
      },
    );
    return muteBtn;
  }

  protected openResult(data: ResultSceneData, delayMs = 0): void {
    const show = () => {
      if ((data.mode ?? 'overlay') === 'screen') {
        this.scene.start(RESULT_SCENE_KEY, data);
      } else {
        this.scene.launch(RESULT_SCENE_KEY, data);
      }
    };

    if (delayMs > 0) {
      this.time.delayedCall(delayMs, show);
    } else {
      show();
    }
  }
}
