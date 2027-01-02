import type { PlayerSettings } from '@shared/types';
import type { SacrificeType } from '@shared/analysis';

class SoundEngineClass {
  private ctx: AudioContext | null = null;
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private currentDroneFreq = 110;
  private settings: Pick<
    PlayerSettings,
    'masterVolume' | 'moveSoundsVolume' | 'notifSoundsVolume' | 'musicVolume' | 'muted'
  > = {
    masterVolume: 0.78,
    moveSoundsVolume: 0.85,
    notifSoundsVolume: 0.8,
    musicVolume: 0.25,
    muted: false,
  };

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public updateSettings(next: Partial<typeof this.settings>): void {
    this.settings = { ...this.settings, ...next };
    this.updateDroneVolume();
  }

  private gainFor(channel: 'move' | 'notif' | 'music', base = 1): number {
    if (this.settings.muted) return 0;
    const ch =
      channel === 'move'
        ? this.settings.moveSoundsVolume
        : channel === 'notif'
          ? this.settings.notifSoundsVolume
          : this.settings.musicVolume;
    return Math.max(0, Math.min(1, this.settings.masterVolume * ch * base));
  }

  public setAmbienceFreq(freq: number): void {
    this.currentDroneFreq = freq;
    if (this.droneOscA && this.droneOscB && this.ctx) {
      const now = this.ctx.currentTime;
      this.droneOscA.frequency.setTargetAtTime(freq, now, 0.8);
      this.droneOscB.frequency.setTargetAtTime(freq * 1.498, now, 0.8);
    }
  }

  public startAmbience(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.droneGain) {
      this.updateDroneVolume();
      return;
    }
    const gain = ctx.createGain();
    gain.gain.value = 0;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.value = this.currentDroneFreq;

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = this.currentDroneFreq * 1.498; // warm fifth

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    oscA.start();
    oscB.start();

    this.droneOscA = oscA;
    this.droneOscB = oscB;
    this.droneGain = gain;
    this.updateDroneVolume();
  }

  private updateDroneVolume(): void {
    if (!this.ctx || !this.droneGain) return;
    const target = this.gainFor('music', 0.045);
    this.droneGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
  }

  private tone(
    freq: number,
    duration: number,
    opts: {
      type?: OscillatorType;
      channel?: 'move' | 'notif';
      volume?: number;
      delay?: number;
      slideTo?: number;
      attack?: number;
    } = {}
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const v = this.gainFor(opts.channel ?? 'notif', opts.volume ?? 0.2);
    if (v <= 0.001) return;

    const start = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, start);
    if (opts.slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, opts.slideTo), start + duration);
    }
    const atk = opts.attack ?? 0.012;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(v, start + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  private noiseBurst(duration: number, freq: number, volume: number, channel: 'move' | 'notif' = 'move', delay = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const v = this.gainFor(channel, volume);
    if (v <= 0.001) return;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.28));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 1.6;
    const g = ctx.createGain();
    const t = ctx.currentTime + delay;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(t);
  }

  private woodThud(opts: { intensity?: number; pitchScale?: number; delay?: number; hollow?: boolean } = {}): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const baseGain = this.gainFor('move', 1);
    if (baseGain <= 0.001) return;

    const jitter = 0.94 + Math.random() * 0.12;
    const pitch = (opts.pitchScale ?? 1) * jitter;
    const intensity = opts.intensity ?? 1;
    const start = ctx.currentTime + (opts.delay ?? 0);

    // 1. Hollow wooden board chamber resonance (primary low body)
    const body1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    const f1 = ctx.createBiquadFilter();
    body1.type = 'triangle';
    body1.frequency.setValueAtTime(192 * pitch, start);
    body1.frequency.exponentialRampToValueAtTime(98 * pitch, start + 0.068);
    f1.type = 'lowpass';
    f1.frequency.setValueAtTime(opts.hollow ? 520 : 420, start);
    g1.gain.setValueAtTime(0.0001, start);
    g1.gain.linearRampToValueAtTime(baseGain * 0.48 * intensity, start + 0.003);
    g1.gain.exponentialRampToValueAtTime(0.0001, start + 0.088);
    body1.connect(f1);
    f1.connect(g1);
    g1.connect(ctx.destination);
    body1.start(start);
    body1.stop(start + 0.11);

    // 2. Hardwood upper knock mode (gives authentic walnut/boxwood "tock")
    const body2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    body2.type = 'sine';
    body2.frequency.setValueAtTime(415 * pitch, start);
    body2.frequency.exponentialRampToValueAtTime(255 * pitch, start + 0.032);
    g2.gain.setValueAtTime(0.0001, start);
    g2.gain.linearRampToValueAtTime(baseGain * 0.28 * intensity, start + 0.002);
    g2.gain.exponentialRampToValueAtTime(0.0001, start + 0.042);
    body2.connect(g2);
    g2.connect(ctx.destination);
    body2.start(start);
    body2.stop(start + 0.055);

    // 3. Crisp edge contact noise transient (wood meeting wood)
    this.noiseBurst(0.028, 1280 * pitch, 0.24 * intensity, 'move', opts.delay ?? 0);

    // 4. Tiny warm felt-bottom settle tap ~24ms later
    this.noiseBurst(0.018, 680 * pitch, 0.085 * intensity, 'move', (opts.delay ?? 0) + 0.024);
  }

  // ── Core Board Sounds (Realistic Wooden Chessboard) ──
  public playMove(): void {
    this.woodThud({ intensity: 0.96, pitchScale: 1.0, hollow: true });
  }

  public playCapture(): void {
    // Crisp collision of two weighted wooden pieces followed by solid board set-down
    this.noiseBurst(0.034, 1980, 0.34, 'move', 0);
    this.tone(610, 0.032, { type: 'triangle', channel: 'move', volume: 0.16, slideTo: 310, attack: 0.002 });
    this.woodThud({ intensity: 1.24, pitchScale: 0.92, delay: 0.022, hollow: true });
  }

  public playCastle(): void {
    this.woodThud({ intensity: 0.95, pitchScale: 0.96, hollow: true });
    this.woodThud({ intensity: 0.88, pitchScale: 1.08, delay: 0.135, hollow: true });
  }

  public playPromotion(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.tone(n, 0.28, { type: 'triangle', channel: 'move', volume: 0.16, delay: i * 0.065 });
    });
  }

  public playCheck(): void {
    this.tone(660, 0.18, { type: 'sawtooth', channel: 'notif', volume: 0.09, attack: 0.005 });
    this.tone(880, 0.26, { type: 'triangle', channel: 'notif', volume: 0.18, delay: 0.06 });
  }

  public playCheckmate(): void {
    const chord = [220, 329.63, 440, 554.37, 659.25];
    chord.forEach((n, i) => {
      this.tone(n, 0.9, { type: 'triangle', channel: 'notif', volume: 0.16, delay: i * 0.07 });
    });
    this.tone(110, 1.1, { type: 'sine', channel: 'notif', volume: 0.26, delay: 0.05 });
  }

  // ── Private Move Analysis Sounds ──
  public playBrilliant(): void {
    const notes = [587.33, 880, 1174.66, 1479.98];
    notes.forEach((n, i) => {
      this.tone(n, 0.42, { type: 'sine', channel: 'notif', volume: 0.16, delay: i * 0.055 });
    });
  }

  public playGreat(): void {
    this.tone(523.25, 0.22, { type: 'triangle', channel: 'notif', volume: 0.14 });
    this.tone(783.99, 0.3, { type: 'sine', channel: 'notif', volume: 0.15, delay: 0.07 });
  }

  public playBest(): void {
    this.tone(587.33, 0.14, { type: 'sine', channel: 'notif', volume: 0.09 });
  }

  public playMistake(): void {
    this.tone(293.66, 0.22, { type: 'triangle', channel: 'notif', volume: 0.14, slideTo: 220 });
  }

  public playBlunder(): void {
    this.tone(155, 0.38, { type: 'sawtooth', channel: 'notif', volume: 0.12, slideTo: 98, attack: 0.02 });
    this.tone(146, 0.35, { type: 'triangle', channel: 'notif', volume: 0.18, delay: 0.12, slideTo: 88 });
  }

  // ── Distinct Sacrifice Sound System (Non-Pawn Only!) ──
  public playSacrifice(type: SacrificeType): void {
    if (!type) return;
    if (type === 'knight_sacrifice') {
      // Agile metallic sweep + sharp chime
      this.tone(330, 0.24, { type: 'triangle', channel: 'notif', volume: 0.2, slideTo: 660 });
      this.tone(660, 0.36, { type: 'sine', channel: 'notif', volume: 0.18, delay: 0.09 });
      this.noiseBurst(0.14, 1800, 0.15, 'notif', 0.04);
    } else if (type === 'bishop_sacrifice') {
      // Resonant cathedral bell harmonic
      this.tone(440, 0.6, { type: 'sine', channel: 'notif', volume: 0.22 });
      this.tone(880, 0.45, { type: 'triangle', channel: 'notif', volume: 0.12, delay: 0.02 });
      this.tone(659.25, 0.65, { type: 'sine', channel: 'notif', volume: 0.16, delay: 0.1 });
    } else if (type === 'rook_sacrifice') {
      // Heavy dramatic timpani boom + brass fifth
      this.tone(92, 0.55, { type: 'sine', channel: 'notif', volume: 0.34, slideTo: 48, attack: 0.01 });
      this.noiseBurst(0.28, 380, 0.26, 'notif');
      this.tone(196, 0.55, { type: 'sawtooth', channel: 'notif', volume: 0.1, delay: 0.05 });
      this.tone(293.66, 0.62, { type: 'sawtooth', channel: 'notif', volume: 0.1, delay: 0.08 });
    } else if (type === 'queen_sacrifice') {
      // Powerful cinematic orchestral swell + sub-bass drop
      this.tone(73.42, 0.95, { type: 'sine', channel: 'notif', volume: 0.38, slideTo: 38, attack: 0.02 });
      this.noiseBurst(0.42, 620, 0.24, 'notif');
      [220, 277.18, 329.63, 440, 659.25].forEach((freq, idx) => {
        this.tone(freq, 0.85, {
          type: 'sawtooth',
          channel: 'notif',
          volume: 0.075,
          delay: 0.04 + idx * 0.045,
          attack: 0.06,
        });
      });
    }
  }

  // ── Outcome, Promotion & UI Sounds ──
  public playVictory(): void {
    const seq = [392, 523.25, 659.25, 783.99, 1046.5];
    seq.forEach((f, i) => {
      this.tone(f, 0.55, { type: 'triangle', channel: 'notif', volume: 0.18, delay: i * 0.09 });
    });
  }

  public playDefeat(): void {
    const seq = [329.63, 293.66, 261.63, 196];
    seq.forEach((f, i) => {
      this.tone(f, 0.48, { type: 'sine', channel: 'notif', volume: 0.18, delay: i * 0.12 });
    });
  }

  public playRankPromotion(): void {
    const fanfare = [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((f, i) => {
      this.tone(f, 0.85, { type: 'triangle', channel: 'notif', volume: 0.17, delay: i * 0.085, attack: 0.03 });
    });
    this.tone(130.81, 1.4, { type: 'sine', channel: 'notif', volume: 0.28, delay: 0.05 });
  }

  public playClick(): void {
    this.tone(680, 0.04, { type: 'sine', channel: 'notif', volume: 0.06, slideTo: 520, attack: 0.002 });
  }

  public playMatchFound(): void {
    this.tone(440, 0.18, { type: 'triangle', channel: 'notif', volume: 0.18 });
    this.tone(659.25, 0.28, { type: 'triangle', channel: 'notif', volume: 0.2, delay: 0.12 });
  }

  public playQueuePing(): void {
    this.tone(520, 0.12, { type: 'sine', channel: 'notif', volume: 0.06 });
  }

  public playRematchInvite(): void {
    this.tone(587.33, 0.15, { type: 'sine', channel: 'notif', volume: 0.14 });
    this.tone(880, 0.22, { type: 'sine', channel: 'notif', volume: 0.14, delay: 0.1 });
  }
}

export const soundEngine = new SoundEngineClass();
