import { SpellId } from './types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureCtx();
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playDispatch(chainCount = 1): void {
    const pitch = 300 + Math.min(chainCount, 6) * 45;
    this.playTone(pitch, pitch * 1.45, 0.11, 'triangle', 0.12);
  }

  public playChainSelect(index: number): void {
    const notes = [440, 494, 554, 659, 740, 880];
    const f = notes[Math.min(index, notes.length - 1)];
    this.playTone(f, f * 1.04, 0.08, 'sine', 0.1);
  }

  public playSupplyLock(): void {
    this.playTone(520, 780, 0.09, 'triangle', 0.12, 0);
    this.playTone(780, 1040, 0.11, 'sine', 0.1, 0.06);
  }

  public playSupplyCancel(): void {
    this.playTone(680, 440, 0.08, 'triangle', 0.11, 0);
    this.playTone(440, 290, 0.11, 'sine', 0.09, 0.055);
  }

  public playUpgrade(): void {
    this.playTone(440, 554, 0.09, 'triangle', 0.13, 0);
    this.playTone(554, 659, 0.1, 'triangle', 0.13, 0.07);
    this.playTone(659, 880, 0.16, 'triangle', 0.15, 0.14);
  }

  public playClashTick(): void {
    const jitter = 0.85 + Math.random() * 0.3;
    this.playTone(900 * jitter, 320 * jitter, 0.055, 'sawtooth', 0.035);
  }

  public playArrow(): void {
    this.playTone(1150, 560, 0.06, 'sine', 0.035);
  }

  public playCapture(isPlayer: boolean): void {
    if (isPlayer) {
      this.playTone(392, 523, 0.12, 'triangle', 0.14, 0);
      this.playTone(523, 659, 0.18, 'triangle', 0.16, 0.09);
    } else {
      this.playTone(290, 210, 0.18, 'sawtooth', 0.09, 0);
    }
  }

  public playSpell(kind: SpellId): void {
    switch (kind) {
      case 'holy_shield':
        this.playTone(523, 784, 0.22, 'sine', 0.14, 0);
        this.playTone(659, 1046, 0.28, 'triangle', 0.12, 0.06);
        break;
      case 'starfall_barrage':
        this.playTone(980, 1480, 0.18, 'sine', 0.12, 0);
        this.playTone(1320, 620, 0.24, 'triangle', 0.11, 0.05);
        this.playTone(1120, 520, 0.22, 'sine', 0.1, 0.11);
        break;
      case 'blood_fury':
        this.playTone(190, 340, 0.22, 'sawtooth', 0.14, 0);
        this.playTone(260, 480, 0.28, 'triangle', 0.14, 0.07);
        break;
      case 'raise_dead':
        this.playTone(240, 140, 0.26, 'sawtooth', 0.12, 0);
        this.playTone(360, 540, 0.24, 'sine', 0.11, 0.08);
        break;
      case 'meteor':
        this.playTone(220, 62, 0.35, 'sawtooth', 0.18, 0);
        this.playTone(130, 48, 0.32, 'triangle', 0.16, 0.05);
        break;
      case 'frost_nova':
        this.playTone(1200, 620, 0.25, 'sine', 0.12, 0);
        this.playTone(900, 420, 0.28, 'triangle', 0.1, 0.05);
        break;
      case 'tailwind':
        this.playTone(460, 980, 0.24, 'sine', 0.12, 0);
        this.playTone(660, 1320, 0.22, 'triangle', 0.09, 0.05);
        break;
      case 'thorns':
        this.playTone(260, 150, 0.2, 'sawtooth', 0.11, 0);
        this.playTone(390, 210, 0.18, 'triangle', 0.1, 0.05);
        break;
      case 'void_teleport':
        this.playTone(310, 880, 0.2, 'sine', 0.13, 0);
        this.playTone(880, 420, 0.22, 'triangle', 0.12, 0.08);
        break;
      case 'harvest_horn':
        this.playTone(330, 440, 0.16, 'triangle', 0.14, 0);
        this.playTone(440, 659, 0.26, 'triangle', 0.15, 0.1);
        break;
      case 'chain_lightning':
        this.playTone(1450, 420, 0.14, 'sawtooth', 0.12, 0);
        this.playTone(1180, 320, 0.16, 'square', 0.08, 0.06);
        break;
      case 'holy_heal':
        this.playTone(587, 880, 0.2, 'sine', 0.13, 0);
        this.playTone(784, 1175, 0.25, 'sine', 0.11, 0.07);
        break;
    }
  }

  public playVictory(): void {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => this.playTone(f, f * 1.01, 0.22, 'triangle', 0.16, i * 0.1));
  }

  public playDefeat(): void {
    const notes = [392, 349, 311, 261];
    notes.forEach((f, i) => this.playTone(f, f * 0.96, 0.26, 'sawtooth', 0.1, i * 0.13));
  }

  /** Soft filtered parchment rustle for Codex 3D page turns */
  public playPageFlip(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const duration = 0.22;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const t = i / sampleCount;
      const env = Math.sin(t * Math.PI) * (1 - t * 0.35);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + duration * 0.55);
    filter.frequency.exponentialRampToValueAtTime(1100, now + duration);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  /** Heavy wooden-and-iron castle double doors slamming shut (0.5s close timing) */
  public playGateSlam(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Subtle heavy sliding wood rumble (0.04s -> 0.43s)
    const slideDur = 0.39;
    const slideSamples = Math.floor(ctx.sampleRate * slideDur);
    const slideBuf = ctx.createBuffer(1, slideSamples, ctx.sampleRate);
    const slideData = slideBuf.getChannelData(0);
    for (let i = 0; i < slideSamples; i++) {
      const t = i / slideSamples;
      slideData[i] = (Math.random() * 2 - 1) * (0.25 + 0.75 * t);
    }
    const slideSrc = ctx.createBufferSource();
    slideSrc.buffer = slideBuf;
    const slideFilter = ctx.createBiquadFilter();
    slideFilter.type = 'lowpass';
    slideFilter.frequency.setValueAtTime(170, now + 0.04);
    slideFilter.frequency.linearRampToValueAtTime(320, now + 0.43);
    const slideGain = ctx.createGain();
    slideGain.gain.setValueAtTime(0.001, now + 0.04);
    slideGain.gain.linearRampToValueAtTime(0.085, now + 0.36);
    slideGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    slideSrc.connect(slideFilter);
    slideFilter.connect(slideGain);
    slideGain.connect(ctx.destination);
    slideSrc.start(now + 0.04);
    slideSrc.stop(now + 0.46);

    // Deep timber impact thud right as the two doors collide (~0.45s)
    const impact = 0.44;
    this.playTone(130, 34, 0.28, 'triangle', 0.28, impact);
    this.playTone(90, 26, 0.32, 'sine', 0.3, impact);
    // Metallic iron latch clank
    this.playTone(580, 210, 0.11, 'sawtooth', 0.1, impact + 0.01);
    this.playTone(920, 390, 0.08, 'square', 0.055, impact + 0.02);

    // Filtered noise burst for heavy wood/stone slam
    const duration = 0.24;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const t = i / sampleCount;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.2);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(540, now + impact);
    filter.frequency.exponentialRampToValueAtTime(100, now + impact + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now + impact - 0.01);
    gain.gain.linearRampToValueAtTime(0.24, now + impact + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + impact + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now + impact - 0.005);
    src.stop(now + impact + duration + 0.02);
  }

  /** Heavy castle double doors sliding open (0.5s open timing) */
  public playGateOpen(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    this.playTone(150, 240, 0.24, 'triangle', 0.09, 0);
    this.playTone(290, 480, 0.22, 'sine', 0.055, 0.06);
  }
}

export const sound = new SoundEngine();
