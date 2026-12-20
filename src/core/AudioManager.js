// ============================================================
// ECHO DUNGEON — AudioManager
// All audio via Web Audio API — no external files required
// ============================================================

export class AudioManager {
  constructor() {
    this._ctx        = null;
    this._master     = null;
    this._sfxGain    = null;
    this._ambGain    = null;
    this._muted      = false;
    this._ready      = false;

    // Settings
    this.masterVolume  = 0.7;
    this.sfxVolume     = 0.8;
    this.ambientVolume = 0.4;

    // Ambient loop nodes
    this._ambientNodes = [];

    // Active sources for cleanup
    this._sources = new Set();
    this._scale = 1;

    // Load from storage
    this._loadSettings();
  }

  // ── Initialization ──────────────────────────────────────

  /** Must be called after a user gesture */
  async init() {
    if (this._ready) return;
    try {
      this._ctx    = new (window.AudioContext || window.webkitAudioContext)();
      this._master = this._ctx.createGain();
      this._sfxGain = this._ctx.createGain();
      this._ambGain = this._ctx.createGain();

      this._sfxGain.connect(this._master);
      this._ambGain.connect(this._master);
      this._master.connect(this._ctx.destination);

      this._applyVolumes();

      if (this._ctx.state === 'suspended') {
        await this._ctx.resume();
      }

      this._ready = true;
      this._startAmbient();
    } catch (e) {
      console.warn('[Audio] Web Audio API unavailable:', e.message);
    }
  }

  _applyVolumes() {
    if (!this._master) return;
    this._master.gain.setTargetAtTime(
      this._muted ? 0 : this.masterVolume, this._ctx.currentTime, 0.05);
    this._sfxGain.gain.setTargetAtTime(this.sfxVolume, this._ctx.currentTime, 0.05);
    this._ambGain.gain.setTargetAtTime(this.ambientVolume, this._ctx.currentTime, 0.05);
  }

  // ── Sonar Pulses ─────────────────────────────────────────

  /** @param vol 0..1 loudness multiplier (dead zones / silent pulses) */
  playPulse(type = 'normal', vol = 1) {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._scale = vol;

    switch (type) {
      case 'whisper':
        this._playTone(880, 0.06, 0.6, 'sine', t, 0.3);
        this._playTone(1200, 0.03, 0.4, 'sine', t + 0.05, 0.25);
        break;
      case 'normal':
        this._playTone(440, 0.14, 0.9, 'sine', t, 0.4);
        this._playTone(660, 0.08, 0.6, 'sine', t + 0.08, 0.3);
        this._playChirp(400, 600, 0.1, t + 0.02);
        break;
      case 'scream':
        this._playTone(220, 0.22, 1.2, 'sawtooth', t, 0.6);
        this._playTone(330, 0.15, 1.0, 'sawtooth', t + 0.05, 0.5);
        this._playNoise(0.1, 0.3, t, 0.4);
        break;
    }
    // Delayed reflections — the dungeon answers back
    if (vol > 0.5) {
      const base = type === 'whisper' ? 880 : type === 'scream' ? 330 : 440;
      const n = type === 'scream' ? 3 : type === 'normal' ? 2 : 1;
      for (let i = 1; i <= n; i++) {
        this._playTone(base * (1 - i * 0.02), 0.04 / i, 0.5, 'sine', t + 0.25 * i + 0.1, 0.4);
      }
    }
    this._scale = 1;
  }

  // ── Echoes ───────────────────────────────────────────────

  playEcho(delayMs = 400) {
    if (!this._ready) return;
    const t = this._ctx.currentTime + delayMs / 1000;
    this._playTone(550, 0.05, 0.6, 'sine', t, 0.5);
  }

  playFakeEcho() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playTone(540, 0.07, 0.8, 'sine', t, 0.6);
    this._playTone(560, 0.04, 0.5, 'triangle', t + 0.1, 0.3);
  }

  // ── Player ───────────────────────────────────────────────

  playFootstep() {
    if (!this._ready) return;
    const freqs = [140, 155, 130, 160];
    const f = freqs[Math.floor(Math.random() * freqs.length)];
    this._playTone(f, 0.04, 0.08, 'triangle', this._ctx.currentTime, 0.06);
  }

  playDamage() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playNoise(0.3, 0.3, t, 0.4);
    this._playTone(180, 0.2, 0.3, 'sawtooth', t, 0.3);
  }

  playDeath() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    // Sad kazoo
    this._playTone(330, 0.2, 0.8, 'sawtooth', t, 0.6);
    this._playTone(294, 0.18, 0.7, 'sawtooth', t + 0.3, 0.5);
    this._playTone(262, 0.15, 1.0, 'sawtooth', t + 0.6, 0.8);
  }

  // ── Items / Interactions ─────────────────────────────────

  playPickup() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playChirp(600, 900, 0.12, t);
    this._playTone(1200, 0.08, 0.3, 'sine', t + 0.1, 0.2);
  }

  playDoorUnlock() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playTone(400, 0.15, 0.4, 'triangle', t, 0.3);
    this._playTone(600, 0.12, 0.3, 'triangle', t + 0.15, 0.3);
    this._playTone(800, 0.10, 0.4, 'sine', t + 0.3, 0.3);
  }

  playStoneThrow() {
    if (!this._ready) return;
    this._playNoise(0.08, 0.1, this._ctx.currentTime, 0.15);
  }

  playStoneImpact() {
    if (!this._ready) return;
    this._playNoise(0.15, 0.2, this._ctx.currentTime, 0.3);
    this._playTone(200, 0.1, 0.1, 'triangle', this._ctx.currentTime, 0.15);
  }

  // ── Crystal ──────────────────────────────────────────────

  playCrystal(pitch = 1) {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    const f = 880 * pitch;
    this._playTone(f, 0.15, 1.5, 'sine', t, 1.0);
    this._playTone(f * 1.5, 0.08, 1.2, 'sine', t + 0.05, 0.9);
    this._playTone(f * 2, 0.04, 0.8, 'sine', t + 0.1, 0.7);
  }

  // ── Enemy ────────────────────────────────────────────────

  playEnemyAlert(type = 'listener') {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    switch (type) {
      case 'listener':
        this._playTone(300, 0.14, 0.4, 'triangle', t, 0.3);
        break;
      case 'stalker':
        this._playNoise(0.1, 0.2, t, 0.3);
        this._playTone(250, 0.1, 0.3, 'sawtooth', t + 0.05, 0.25);
        break;
      case 'mimic':      // wooden snap + growl
        this._playNoise(0.25, 0.12, t, 0.1);
        this._playTone(95, 0.2, 0.5, 'sawtooth', t + 0.05, 0.4);
        break;
      case 'skitter':    // chittering
        for (let i = 0; i < 5; i++) this._playTone(2400 + Math.random() * 800, 0.04, 0.03, 'square', t + i * 0.04, 0.02);
        break;
      case 'warden':     // the horn
        this._playTone(146, 0.16, 0.9, 'sawtooth', t, 0.7);
        this._playTone(147.5, 0.12, 0.9, 'square', t + 0.02, 0.7);
        this._playTone(73, 0.12, 1.0, 'sine', t, 0.8);
        break;
      case 'screamer':
        // Off-key opera note
        this._playTone(587, 0.25, 1.2, 'sawtooth', t, 0.8);
        this._playTone(594, 0.15, 1.0, 'sawtooth', t + 0.05, 0.6);
        break;
    }
  }

  /** Heartbeat-like proximity cue; vol 0..1 grows as a threat approaches */
  playEnemyNear(vol = 0.6) {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playTone(70, 0.18 * vol, 0.18, 'sine', t, 0.15);
    this._playTone(62, 0.13 * vol, 0.2, 'sine', t + 0.18, 0.15);
  }

  /**
   * Positional creature voice: each type has its own sound identity.
   * @param vol 0..1 (distance-based)  @param pan -1 (left) .. 1 (right)
   */
  playEnemyVoice(type, vol, pan = 0, agitated = false) {
    if (!this._ready || vol <= 0.01) return;
    try {
      const t = this._ctx.currentTime;
      const panner = this._ctx.createStereoPanner ? this._ctx.createStereoPanner() : null;
      let dest = this._sfxGain;
      if (panner) {
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        panner.connect(this._sfxGain);
        dest = panner;
        setTimeout(() => { try { panner.disconnect(); } catch {} }, 2500);
      }
      switch (type) {
        case 'listener': {   // wet clicking — it is echolocating too
          const n = agitated ? 4 : 2;
          for (let i = 0; i < n; i++) this._playTone(1800 + Math.random() * 600, 0.05 * vol, 0.03, 'square', t + i * 0.07, 0.02, dest);
          break;
        }
        case 'stalker':      // heavy, slow footfalls
          this._playTone(70, 0.22 * vol, 0.12, 'triangle', t, 0.1, dest);
          this._playNoise(0.06 * vol, 0.08, t, 0.08, dest);
          break;
        case 'screamer':     // wheezing breath
          this._playNoise(0.07 * vol, 0.9, t, 0.6, dest);
          this._playTone(agitated ? 420 : 160, 0.03 * vol, 0.8, 'sine', t + 0.1, 0.5, dest);
          break;
        case 'skitter':      // scurrying ticks
          for (let i = 0; i < 3; i++) this._playTone(3000 + Math.random() * 1000, 0.025 * vol, 0.02, 'square', t + i * 0.05, 0.015, dest);
          break;
        case 'warden':       // armour clank
          this._playTone(220, 0.06 * vol, 0.15, 'square', t, 0.1, dest);
          this._playTone(110, 0.12 * vol, 0.2, 'triangle', t, 0.15, dest);
          break;
        case 'mimic':        // wet chomping (only while active)
          this._playNoise(0.1 * vol, 0.06, t, 0.05, dest);
          this._playNoise(0.1 * vol, 0.06, t + 0.12, 0.05, dest);
          break;
        case 'boss':         // detuned choir hum
          this._playTone(110, 0.08 * vol, 1.6, 'sine', t, 1.0, dest);
          this._playTone(113, 0.06 * vol, 1.6, 'sine', t, 1.0, dest);
          this._playTone(220 * (agitated ? 1.06 : 1), 0.03 * vol, 1.2, 'triangle', t + 0.2, 0.8, dest);
          break;
      }
    } catch { /* audio must never break gameplay */ }
  }

  /** Chest creak */
  playChest() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playChirp(220, 160, 0.12, t);
    this._playNoise(0.08, 0.25, t + 0.05, 0.2);
    this._playTone(880, 0.06, 0.4, 'sine', t + 0.25, 0.3);
  }

  /** Heavy lever clank */
  playLever() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playTone(140, 0.2, 0.2, 'square', t, 0.15);
    this._playNoise(0.15, 0.3, t, 0.25);
    this._playTone(90, 0.15, 0.6, 'triangle', t + 0.15, 0.5);
  }

  /** Grinding stone — walls shifting */
  playRumble() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playNoise(0.25, 1.4, t, 1.0);
    this._playTone(48, 0.2, 1.4, 'sawtooth', t, 1.0);
  }

  /** A rock slams into the floor (collapse) */
  playRockImpact(vol = 1) {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playNoise(0.3 * vol, 0.45, t, 0.4);
    this._playTone(70, 0.25 * vol, 0.35, 'triangle', t, 0.3);
    this._playTone(140, 0.08 * vol, 0.12, 'square', t, 0.1);
  }

  /** Low tremor (collapse warning) */
  playTremor(vol = 1) {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playNoise(0.18 * vol, 2.2, t, 1.8);
    this._playTone(36, 0.22 * vol, 2.2, 'sawtooth', t, 1.8);
    this._playTone(41, 0.12 * vol, 2.0, 'sine', t + 0.3, 1.6);
  }

  /** Faint crystalline hum of the carried gem */
  playGemHum() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playTone(880, 0.025, 0.9, 'sine', t, 0.8);
    this._playTone(1320, 0.015, 0.7, 'sine', t + 0.05, 0.6);
  }

  /** Key fragments fuse */
  playForge() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    [523, 659, 784, 1046].forEach((f, i) => this._playTone(f, 0.12, 0.5, 'triangle', t + i * 0.09, 0.4));
    this._playNoise(0.06, 0.3, t, 0.25);
  }

  /** Wrong answer: stone shriek */
  playShriek() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playChirp(1400, 300, 0.16, t);
    this._playChirp(1250, 240, 0.12, t + 0.06);
    this._playNoise(0.15, 0.5, t, 0.4);
  }

  /** The last door opens */
  playGateOpen() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playTone(55, 0.25, 2.5, 'sawtooth', t, 2.0);
    [392, 494, 587, 784].forEach((f, i) => this._playTone(f, 0.08, 2.2, 'sine', t + 0.6 + i * 0.25, 1.8));
  }

  /** Off-key opera note (Screamer comedy beat) */
  playOpera() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playTone(523, 0.12, 1.4, 'triangle', t, 1.0);
    this._playTone(541, 0.10, 1.2, 'sine', t + 0.2, 0.9);
  }

  /** Something big approaches... */
  playGrowl() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playTone(55, 0.25, 1.2, 'sawtooth', t, 1.0);
    this._playNoise(0.12, 1.2, t, 1.0);
  }

  /** Whispering voices (ambient horror) */
  playWhispers() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    for (let i = 0; i < 4; i++) this._playNoise(0.03, 0.25, t + i * 0.22, 0.2, this._ambGain);
  }

  /** Resume a suspended context (tab switch / iOS) */
  resume() {
    try { if (this._ctx && this._ctx.state === 'suspended') this._ctx.resume(); } catch {}
  }

  get ready() { return this._ready; }

  // ── Comedy ───────────────────────────────────────────────

  playRubberDuck() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playTone(700, 0.25, 0.3, 'sawtooth', t, 0.2);
    this._playTone(650, 0.2, 0.4, 'sawtooth', t + 0.1, 0.25);
  }

  playCatMeow() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playChirp(500, 650, 0.2, t);
    this._playChirp(650, 420, 0.15, t + 0.2);
  }

  // ── UI Sounds ────────────────────────────────────────────

  playMenuSelect() {
    if (!this._ready) return;
    this._playTone(660, 0.08, 0.1, 'sine', this._ctx.currentTime, 0.08);
  }

  playMenuConfirm() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    this._playTone(440, 0.1, 0.1, 'sine', t, 0.08);
    this._playTone(660, 0.1, 0.1, 'sine', t + 0.1, 0.08);
  }

  playFloorClear() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;
    [523, 659, 784, 1047].forEach((f, i) => {
      this._playTone(f, 0.15, 0.4, 'sine', t + i * 0.12, 0.3);
    });
  }

  // ── Ambient ──────────────────────────────────────────────

  _startAmbient() {
    this._playAmbientLoop();
  }

  _playAmbientLoop() {
    if (!this._ready) return;
    const t = this._ctx.currentTime;

    // Low rumble
    const bufLen = this._ctx.sampleRate * 2;
    const buf    = this._ctx.createBuffer(1, bufLen, this._ctx.sampleRate);
    const data   = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.015;
    }

    const src = this._ctx.createBufferSource();
    src.buffer = buf;
    src.loop   = true;

    const filter = this._ctx.createBiquadFilter();
    filter.type            = 'lowpass';
    filter.frequency.value = 80;

    const gain = this._ctx.createGain();
    gain.gain.value = 0.6;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this._ambGain);
    src.start(t);

    this._ambientNodes.push({ src, gain });

    // Schedule drip sounds
    this._scheduleDrips();
  }

  _scheduleDrips() {
    if (!this._ready) return;
    const schedule = () => {
      if (!this._ready) return;
      const delay = 3000 + Math.random() * 8000;
      setTimeout(() => {
        if (!this._ready) return;
        const t = this._ctx.currentTime;
        const f = 400 + Math.random() * 600;
        this._playTone(f, 0.04, 0.3, 'sine', t, 0.4, this._ambGain);
        if (Math.random() < 0.12) this.playWhispers();
        schedule();
      }, delay);
    };
    schedule();
  }

  // ── Settings ─────────────────────────────────────────────

  setMasterVolume(v) {
    this.masterVolume = Math.max(0, Math.min(1, v));
    this._applyVolumes();
    this._saveSettings();
  }

  setSfxVolume(v) {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    this._applyVolumes();
    this._saveSettings();
  }

  setAmbientVolume(v) {
    this.ambientVolume = Math.max(0, Math.min(1, v));
    this._applyVolumes();
    this._saveSettings();
  }

  mute() {
    this._muted = true;
    this._applyVolumes();
  }

  unmute() {
    this._muted = false;
    this._applyVolumes();
  }

  toggleMute() {
    this._muted ? this.unmute() : this.mute();
    return this._muted;
  }

  get isMuted() { return this._muted; }

  _loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem('echoDungeon_audio') || '{}');
      if (typeof s.master  === 'number') this.masterVolume  = s.master;
      if (typeof s.sfx     === 'number') this.sfxVolume     = s.sfx;
      if (typeof s.ambient === 'number') this.ambientVolume = s.ambient;
      if (typeof s.muted   === 'boolean') this._muted = s.muted;
    } catch {}
  }

  _saveSettings() {
    try {
      localStorage.setItem('echoDungeon_audio', JSON.stringify({
        master:  this.masterVolume,
        sfx:     this.sfxVolume,
        ambient: this.ambientVolume,
        muted:   this._muted,
      }));
    } catch {}
  }

  // ── Low-level helpers ────────────────────────────────────

  _playTone(freq, gainVal, duration, type, startTime, fadeTime = 0.1, destination = null) {
    if (!this._ctx) return null;
    try {
      const osc  = this._ctx.createOscillator();
      const gain = this._ctx.createGain();

      osc.type            = type;
      osc.frequency.value = freq;

      gain.gain.setValueAtTime(Math.max(0.0001, gainVal * (this._scale ?? 1)), startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(destination || this._sfxGain);

      osc.start(startTime);
      osc.stop(startTime + duration + 0.05);

      osc.onended = () => { try { gain.disconnect(); } catch {} };
      return { osc, gain };
    } catch { return null; }
  }

  _playChirp(freqStart, freqEnd, gainVal, startTime, destination = null) {
    if (!this._ctx) return;
    try {
      const osc  = this._ctx.createOscillator();
      const gain = this._ctx.createGain();
      const dur  = 0.15;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqStart, startTime);
      osc.frequency.linearRampToValueAtTime(freqEnd, startTime + dur);

      gain.gain.setValueAtTime(Math.max(0.0001, gainVal * (this._scale ?? 1)), startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

      osc.connect(gain);
      gain.connect(destination || this._sfxGain);

      osc.start(startTime);
      osc.stop(startTime + dur + 0.05);
    } catch {}
  }

  _playNoise(gainVal, duration, startTime, fadeTime = 0.2, destination = null) {
    if (!this._ctx) return;
    try {
      const bufLen = Math.floor(this._ctx.sampleRate * duration);
      const buf    = this._ctx.createBuffer(1, bufLen, this._ctx.sampleRate);
      const data   = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

      const src   = this._ctx.createBufferSource();
      const filter = this._ctx.createBiquadFilter();
      const gain  = this._ctx.createGain();

      filter.type = 'bandpass';
      filter.frequency.value = 300 + Math.random() * 400;
      filter.Q.value = 0.5;

      src.buffer = buf;
      gain.gain.setValueAtTime(Math.max(0.0001, gainVal * (this._scale ?? 1)), startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(destination || this._sfxGain);

      src.start(startTime);
      src.stop(startTime + duration + 0.05);
    } catch {}
  }
}
