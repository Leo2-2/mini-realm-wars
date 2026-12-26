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
}

export const sound = new SoundEngine();
