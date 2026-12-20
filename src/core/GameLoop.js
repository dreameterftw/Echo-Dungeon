// ============================================================
// ECHO DUNGEON — GameLoop
// Fixed-timestep accumulator with delta-time capping
// ============================================================

export class GameLoop {
  constructor(updateFn, renderFn, targetFps = 60) {
    this._update     = updateFn;
    this._render     = renderFn;
    this._targetMs   = 1000 / targetFps;
    this._maxDelta   = 100;   // cap at 100 ms to avoid spiral of death
    this._lastTime   = 0;
    this._running    = false;
    this._rafHandle  = null;
    this._fpsSmooth  = targetFps;
    this._fpsAlpha   = 0.1;
    this.fps         = targetFps;
  }

  start() {
    if (this._running) return;
    this._running  = true;
    this._lastTime = performance.now();
    this._rafHandle = requestAnimationFrame(this._tick.bind(this));
  }

  stop() {
    this._running = false;
    if (this._rafHandle !== null) {
      cancelAnimationFrame(this._rafHandle);
      this._rafHandle = null;
    }
  }

  _tick(now) {
    if (!this._running) return;

    let delta = now - this._lastTime;
    this._lastTime = now;

    // Cap delta to prevent huge jumps after tab switch
    if (delta > this._maxDelta) delta = this._maxDelta;

    // Smooth FPS display
    const instantFps = delta > 0 ? 1000 / delta : this._fpsSmooth;
    this._fpsSmooth = this._fpsSmooth * (1 - this._fpsAlpha) + instantFps * this._fpsAlpha;
    this.fps = Math.round(this._fpsSmooth);

    this._update(delta);
    this._render();

    this._rafHandle = requestAnimationFrame(this._tick.bind(this));
  }
}
