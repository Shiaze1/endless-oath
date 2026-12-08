import { GameConfig } from './GameConfig';

/**
 * Converts variable real frame time into a whole number of fixed simulation
 * steps. The same `step` callback is used for live play, accelerated play and
 * (later) offline simulation.
 */
export class GameClock {
  private accumulator = 0;
  private speed = 1;

  constructor(
    private readonly stepSeconds: number = GameConfig.simulationStep,
    private readonly maxCatchUp: number = GameConfig.maxFrameCatchUp,
  ) {}

  setSpeed(speed: number): void {
    this.speed = Math.max(0, speed);
  }

  getSpeed(): number {
    return this.speed;
  }

  /** Advance by real elapsed seconds, invoking `step` for each fixed step. Returns steps run. */
  advance(realSeconds: number, step: (dt: number) => void): number {
    const clamped = Math.min(Math.max(realSeconds, 0), this.maxCatchUp);
    this.accumulator += clamped * this.speed;
    let steps = 0;
    while (this.accumulator >= this.stepSeconds) {
      step(this.stepSeconds);
      this.accumulator -= this.stepSeconds;
      steps++;
    }
    return steps;
  }

  /** Run an exact amount of simulated time, without the per-frame cap. */
  simulate(seconds: number, step: (dt: number) => void): void {
    const steps = Math.floor(seconds / this.stepSeconds);
    for (let i = 0; i < steps; i++) step(this.stepSeconds);
  }
}
