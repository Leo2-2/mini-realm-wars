import { SpellId } from './types';

export const BGM_CATALOG = {
  title_map: 'audio/bgm/bgm_title_map.mp3',
  battle: 'audio/bgm/bgm_battle.mp3',
} as const;

export type BgmId = keyof typeof BGM_CATALOG;

export const SFX_CATALOG = {
  clash_1: 'audio/sfx/clash_1.mp3',
  clash_2: 'audio/sfx/clash_2.mp3',
  clash_3: 'audio/sfx/clash_3.mp3',
  charge_crit: 'audio/sfx/charge_crit.mp3',
  heavy_slash_1: 'audio/sfx/heavy_slash_1.mp3',
  heavy_slash_2: 'audio/sfx/heavy_slash_2.mp3',
  siege_hit_1: 'audio/sfx/siege_hit_1.mp3',
  siege_hit_2: 'audio/sfx/siege_hit_2.mp3',
  arrow_shoot: 'audio/sfx/arrow_shoot.mp3',
  arrow_hit_1: 'audio/sfx/arrow_hit_1.mp3',
  arrow_hit_2: 'audio/sfx/arrow_hit_2.mp3',
  thunder_zap: 'audio/sfx/thunder_zap.mp3',
  meteor_boom: 'audio/sfx/meteor_boom.mp3',
  frost_shatter: 'audio/sfx/frost_shatter.mp3',
  shield_shatter: 'audio/sfx/shield_shatter.mp3',
  siege_ram: 'audio/sfx/siege_ram.mp3',
  capture_chime: 'audio/sfx/capture_chime.mp3',
  upgrade_forge: 'audio/sfx/upgrade_forge.mp3',
  gate_slam: 'audio/sfx/gate_slam.mp3',
  gate_open: 'audio/sfx/gate_open.mp3',
} as const;

export type SfxId = keyof typeof SFX_CATALOG;

export const SFX_POOLS = {
  clash: ['clash_1', 'clash_2', 'clash_3'],
  charge_crit: ['charge_crit'],
  heavy_slash: ['heavy_slash_1', 'heavy_slash_2'],
  siege_hit: ['siege_hit_1', 'siege_hit_2'],
  arrow_shoot: ['arrow_shoot'],
  arrow_hit: ['arrow_hit_1', 'arrow_hit_2'],
  thunder_zap: ['thunder_zap'],
  meteor_boom: ['meteor_boom'],
  frost_shatter: ['frost_shatter'],
  shield_shatter: ['shield_shatter'],
  siege_ram: ['siege_ram'],
  capture_chime: ['capture_chime'],
  upgrade_forge: ['upgrade_forge'],
  gate_slam: ['gate_slam'],
  gate_open: ['gate_open'],
} as const satisfies Record<string, readonly SfxId[]>;

export type SfxPoolKey = keyof typeof SFX_POOLS;

interface NoiseBurstOpts {
  duration: number;
  delay?: number;
  filterType: BiquadFilterType;
  freqStart: number;
  freqEnd?: number;
  q?: number;
  volume: number;
  attack?: number;
  pan?: number;
}

interface SamplePlayOpts {
  volume?: number;
  baseRate?: number;
  jitter?: number;
  pan?: number;
  delay?: number;
  filterType?: BiquadFilterType;
  filterFreq?: number;
}

const PAN_LIMIT = 0.65;
const DEFAULT_PITCH_JITTER = 0.1;
const DEFAULT_BGM_VOLUME = 0.34;
const COMBAT_SFX_GAIN = 0.5;
const BGM_DUCK_GAIN = 0.4;
const BGM_DEFAULT_FADE_SEC = 0.9;

function clampPan(pan: number | undefined): number {
  if (pan === undefined || !Number.isFinite(pan)) return 0;
  return Math.max(-PAN_LIMIT, Math.min(PAN_LIMIT, pan));
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export function resolveAudioAssetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\.?\//, '');
  if (typeof document !== 'undefined' && typeof document.baseURI === 'string' && document.baseURI) {
    try {
      return new URL(clean, document.baseURI).href;
    } catch {
      return clean;
    }
  }
  return clean;
}

function buildSoftClipCurve(drive = 1.6, samples = 1024): Float32Array<ArrayBuffer> {
  const buf = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT);
  const curve = new Float32Array(buf);
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

/**
 * Hybrid Foley + WebAudio Physics Sound Engine:
 * - Preloads/caches CC0 MP3 AudioBuffers after first unlock() (seamless synth fallback until ready or on error)
 * - Round-robin multi-variant selection + ±10% pitch jitter (eliminates machine-gun repetition)
 * - Optional StereoPannerNode spatialization clamped to [-0.65, 0.65]
 * - Gentle WaveShaperNode soft-clipping saturator + DynamicsCompressorNode bus limiter
 * - Per-category short cooldown throttling to survive 300+ unit battles without clipping
 * - Fast 1~2ms transient click + 40~60ms low-end pitch-drop punch reinforcement layer
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterOut: AudioNode | null = null;
  private combatOut: AudioNode | null = null;
  private activeSfxBus: 'default' | 'combat' = 'default';
  private bgmMasterGain: GainNode | null = null;
  private bgmDuckGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sampleBuffers = new Map<SfxId, AudioBuffer>();
  private loadingSamples = new Map<SfxId, Promise<void>>();
  private failedSamples = new Set<SfxId>();
  private bgmBuffers = new Map<BgmId, AudioBuffer>();
  private loadingBgm = new Map<BgmId, Promise<AudioBuffer | null>>();
  private failedBgm = new Set<BgmId>();
  private desiredBgm: BgmId | null = null;
  private activeBgmId: BgmId | null = null;
  private activeBgmSource: AudioBufferSourceNode | null = null;
  private activeBgmGain: GainNode | null = null;
  private bgmPlayGeneration = 0;
  private bgmVolume = DEFAULT_BGM_VOLUME;
  private bgmDucked = false;
  private bgmStingerRestoreTimer: ReturnType<typeof setTimeout> | null = null;
  private bgmStingerDuckLevel: number | null = null;
  private tabHidden = false;
  private poolCursors = new Map<SfxPoolKey, number>();
  private lastPlayAt = new Map<string, number>();
  private preloadStarted = false;
  private unlocked = false;
  private _muted = false;

  public get muted(): boolean {
    return this._muted;
  }

  public set muted(val: boolean) {
    const next = Boolean(val);
    if (this._muted === next) return;
    this._muted = next;
    if (next) {
      ++this.bgmPlayGeneration;
      this.stopActiveBgmSource(0.08);
      if (this.bgmMasterGain && this.ctx) {
        try {
          this.bgmMasterGain.gain.cancelScheduledValues(this.ctx.currentTime);
          this.bgmMasterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.03);
        } catch {
          // ignore
        }
      }
    } else {
      const ctx = this.ensureCtx();
      if (ctx && this.bgmMasterGain) {
        try {
          this.bgmMasterGain.gain.cancelScheduledValues(ctx.currentTime);
          this.bgmMasterGain.gain.setTargetAtTime(this.bgmVolume, ctx.currentTime, 0.05);
        } catch {
          // ignore
        }
      }
      if (this.desiredBgm && !this.tabHidden && this.unlocked) {
        this.startDesiredBgm(0.6);
      }
    }
  }

  public getAudioAssetManifest(): Readonly<Record<SfxId, string>> {
    return SFX_CATALOG;
  }

  public getBgmAssetManifest(): Readonly<Record<BgmId, string>> {
    return BGM_CATALOG;
  }

  public getDesiredBgm(): BgmId | null {
    return this.desiredBgm;
  }

  public getActiveBgm(): BgmId | null {
    return this.activeBgmId;
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public isSampleLoaded(id: SfxId): boolean {
    return this.sampleBuffers.has(id);
  }

  public isBgmLoaded(id: BgmId): boolean {
    return this.bgmBuffers.has(id);
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        try {
          this.ctx = new AudioCtx();
        } catch {
          return null;
        }
      }
    }
    if (!this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.masterOut) {
      this.masterOut = this.createSfxBus(this.ctx, 1);
      this.combatOut = this.createSfxBus(this.ctx, COMBAT_SFX_GAIN);
    }
    if (!this.bgmMasterGain && typeof this.ctx.createGain === 'function') {
      const bgmMaster = this.ctx.createGain();
      bgmMaster.gain.value = this._muted || this.tabHidden ? 0.0001 : this.bgmVolume;
      bgmMaster.connect(this.ctx.destination);

      const bgmDuck = this.ctx.createGain();
      bgmDuck.gain.value = this.getEffectiveBgmDuckGain();
      bgmDuck.connect(bgmMaster);

      this.bgmMasterGain = bgmMaster;
      this.bgmDuckGain = bgmDuck;
    }
    return this.ctx;
  }

  private getEffectiveBgmDuckGain(): number {
    if (this.bgmStingerDuckLevel !== null) {
      return Math.min(this.bgmDucked ? BGM_DUCK_GAIN : 1, this.bgmStingerDuckLevel);
    }
    return this.bgmDucked ? BGM_DUCK_GAIN : 1;
  }

  private applyBgmDuckGain(timeConstant = 0.14): void {
    if (!this.ctx || !this.bgmDuckGain) return;
    const target = this.getEffectiveBgmDuckGain();
    try {
      this.bgmDuckGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.bgmDuckGain.gain.setTargetAtTime(target, this.ctx.currentTime, timeConstant);
    } catch {
      this.bgmDuckGain.gain.value = target;
    }
  }

  public setBgmVolume(volume: number): void {
    if (!Number.isFinite(volume)) return;
    this.bgmVolume = Math.max(0, Math.min(1, volume));
    if (this.ctx && this.bgmMasterGain && !this._muted && !this.tabHidden) {
      try {
        this.bgmMasterGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.bgmMasterGain.gain.setTargetAtTime(this.bgmVolume, this.ctx.currentTime, 0.06);
      } catch {
        this.bgmMasterGain.gain.value = this.bgmVolume;
      }
    }
  }

  public setBgmDucked(ducked: boolean): void {
    if (this.bgmDucked === ducked) return;
    this.bgmDucked = ducked;
    this.applyBgmDuckGain(0.14);
  }

  private duckBgmBriefly(durationSec = 1.6, level = 0.3): void {
    this.bgmStingerDuckLevel = level;
    this.applyBgmDuckGain(0.04);
    if (this.bgmStingerRestoreTimer !== null) {
      clearTimeout(this.bgmStingerRestoreTimer);
      this.bgmStingerRestoreTimer = null;
    }
    this.bgmStingerRestoreTimer = setTimeout(() => {
      this.bgmStingerRestoreTimer = null;
      this.bgmStingerDuckLevel = null;
      this.applyBgmDuckGain(0.24);
    }, Math.max(100, Math.round(durationSec * 1000)));
  }

  private loadBgm(id: BgmId): Promise<AudioBuffer | null> {
    const cached = this.bgmBuffers.get(id);
    if (cached) return Promise.resolve(cached);
    if (this.failedBgm.has(id)) return Promise.resolve(null);
    const inflight = this.loadingBgm.get(id);
    if (inflight) return inflight;

    const ctx = this.ctx;
    if (!ctx || typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') {
      return Promise.resolve(null);
    }

    const url = resolveAudioAssetUrl(BGM_CATALOG[id]);
    const task = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((raw) => ctx.decodeAudioData(raw.slice(0)))
      .then((decoded) => {
        this.bgmBuffers.set(id, decoded);
        return decoded;
      })
      .catch(() => {
        this.failedBgm.add(id);
        return null;
      })
      .finally(() => {
        this.loadingBgm.delete(id);
      });

    this.loadingBgm.set(id, task);
    return task;
  }

  private stopActiveBgmSource(fadeSec = 0.25): void {
    const prevSrc = this.activeBgmSource;
    const prevGain = this.activeBgmGain;
    this.activeBgmSource = null;
    this.activeBgmGain = null;
    this.activeBgmId = null;

    if (!prevSrc || !prevGain) return;
    const ctx = this.ctx;
    if (!ctx) {
      try {
        prevSrc.stop();
        prevSrc.disconnect();
        prevGain.disconnect();
      } catch {
        // ignore
      }
      return;
    }

    const now = ctx.currentTime;
    const fade = Math.max(0.02, fadeSec);
    try {
      prevGain.gain.cancelScheduledValues(now);
      const current = Math.max(0.0001, prevGain.gain.value);
      prevGain.gain.setValueAtTime(current, now);
      prevGain.gain.exponentialRampToValueAtTime(0.0001, now + fade);
      prevSrc.onended = () => {
        try {
          prevSrc.disconnect();
          prevGain.disconnect();
        } catch {
          // ignore
        }
      };
      prevSrc.stop(now + fade + 0.04);
    } catch {
      try {
        prevSrc.stop();
        prevSrc.disconnect();
        prevGain.disconnect();
      } catch {
        // ignore
      }
    }
  }

  private startDesiredBgm(fadeSec = BGM_DEFAULT_FADE_SEC, restart = false): void {
    const targetId = this.desiredBgm;
    if (!targetId) {
      ++this.bgmPlayGeneration;
      this.stopActiveBgmSource(fadeSec);
      return;
    }
    if (this._muted || this.tabHidden) {
      return;
    }
    if (!restart && this.activeBgmId === targetId && this.activeBgmSource) {
      return;
    }

    const ctx = this.ensureCtx();
    if (!ctx || !this.bgmDuckGain || typeof ctx.createBufferSource !== 'function') {
      return;
    }

    const gen = ++this.bgmPlayGeneration;
    void this.loadBgm(targetId).then((buf) => {
      if (!buf) return;
      if (gen !== this.bgmPlayGeneration) return;
      if (this._muted || this.tabHidden || this.desiredBgm !== targetId) return;
      const liveCtx = this.ensureCtx();
      if (!liveCtx || !this.bgmDuckGain) return;
      if (!restart && this.activeBgmId === targetId && this.activeBgmSource) return;

      const fade = Math.max(0.05, fadeSec);
      this.stopActiveBgmSource(fade);

      const src = liveCtx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const trackGain = liveCtx.createGain();
      const now = liveCtx.currentTime;
      trackGain.gain.setValueAtTime(0.0001, now);
      trackGain.gain.linearRampToValueAtTime(1, now + fade);

      src.connect(trackGain);
      trackGain.connect(this.bgmDuckGain);
      src.start(now);

      this.activeBgmId = targetId;
      this.activeBgmSource = src;
      this.activeBgmGain = trackGain;

      // Gently warm the alternate track in background so Title/Map <-> Battle switches instantly
      const otherId: BgmId = targetId === 'title_map' ? 'battle' : 'title_map';
      if (!this.bgmBuffers.has(otherId) && !this.loadingBgm.has(otherId) && !this.failedBgm.has(otherId)) {
        void this.loadBgm(otherId);
      }
    });
  }

  /** Set active scene BGM cue. Calling with the currently playing cue is a seamless no-op. */
  public setBgm(id: BgmId | null, opts?: { fadeSec?: number; restart?: boolean }): void {
    const fadeSec = opts?.fadeSec ?? BGM_DEFAULT_FADE_SEC;
    const restart = opts?.restart ?? false;
    this.desiredBgm = id;
    if (!id) {
      ++this.bgmPlayGeneration;
      this.stopActiveBgmSource(fadeSec);
      return;
    }
    if (this._muted || this.tabHidden) {
      return;
    }
    if (!this.unlocked) {
      return;
    }
    this.startDesiredBgm(fadeSec, restart);
  }

  public stopBgm(fadeSec = 0.2): void {
    this.desiredBgm = null;
    ++this.bgmPlayGeneration;
    if (this.bgmStingerRestoreTimer !== null) {
      clearTimeout(this.bgmStingerRestoreTimer);
      this.bgmStingerRestoreTimer = null;
      this.bgmStingerDuckLevel = null;
    }
    this.stopActiveBgmSource(fadeSec);
  }

  public setTabHidden(hidden: boolean): void {
    if (this.tabHidden === hidden) return;
    this.tabHidden = hidden;
    if (hidden) {
      if (this.ctx && typeof this.ctx.suspend === 'function' && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
      if (this.bgmMasterGain && this.ctx) {
        try {
          this.bgmMasterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
        } catch {
          // ignore
        }
      }
    } else if (!this._muted) {
      if (this.ctx && typeof this.ctx.resume === 'function' && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.bgmMasterGain && this.ctx) {
        try {
          this.bgmMasterGain.gain.cancelScheduledValues(this.ctx.currentTime);
          this.bgmMasterGain.gain.setTargetAtTime(this.bgmVolume, this.ctx.currentTime, 0.08);
        } catch {
          // ignore
        }
      }
      if (this.desiredBgm && this.unlocked && !this.activeBgmSource) {
        this.startDesiredBgm(0.5);
      }
    }
  }

  private createSfxBus(ctx: AudioContext, postGain: number): AudioNode {
    let tail: AudioNode = ctx.destination;

    if (postGain !== 1 && typeof ctx.createGain === 'function') {
      const trim = ctx.createGain();
      trim.gain.value = postGain;
      trim.connect(tail);
      tail = trim;
    }

    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -6;
      comp.knee.value = 10;
      comp.ratio.value = 5;
      comp.attack.value = 0.002;
      comp.release.value = 0.11;
      comp.connect(tail);
      tail = comp;
    }

    if (typeof ctx.createWaveShaper === 'function') {
      const shaper = ctx.createWaveShaper();
      shaper.curve = buildSoftClipCurve(1.75);
      shaper.oversample = '2x';
      shaper.connect(tail);
      tail = shaper;
    }

    if (typeof ctx.createGain === 'function') {
      const masterGain = ctx.createGain();
      masterGain.gain.value = 1.45;
      masterGain.connect(tail);
      tail = masterGain;
    }

    return tail;
  }

  private withCombatBus(fn: () => void): void {
    const prev = this.activeSfxBus;
    this.activeSfxBus = 'combat';
    try {
      fn();
    } finally {
      this.activeSfxBus = prev;
    }
  }

  private routeToMaster(node: AudioNode, pan = 0): void {
    const ctx = this.ctx;
    const out = this.activeSfxBus === 'combat' ? (this.combatOut ?? this.masterOut) : this.masterOut;
    if (!ctx || !out) return;
    const p = clampPan(pan);
    if (Math.abs(p) >= 0.015 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = p;
      node.connect(panner);
      panner.connect(out);
    } else {
      node.connect(out);
    }
  }

  private canTrigger(bucket: string, cooldownMs: number): boolean {
    if (cooldownMs <= 0) return true;
    const now = nowMs();
    const prev = this.lastPlayAt.get(bucket) ?? -Infinity;
    if (now - prev < cooldownMs) return false;
    this.lastPlayAt.set(bucket, now);
    return true;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.max(1, Math.floor(ctx.sampleRate * 1.0));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private loadSample(id: SfxId): Promise<void> {
    if (this.sampleBuffers.has(id) || this.failedSamples.has(id)) {
      return Promise.resolve();
    }
    const inflight = this.loadingSamples.get(id);
    if (inflight) return inflight;

    const ctx = this.ctx;
    if (!ctx || typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') {
      return Promise.resolve();
    }

    const url = resolveAudioAssetUrl(SFX_CATALOG[id]);
    const task = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((raw) => ctx.decodeAudioData(raw.slice(0)))
      .then((decoded) => {
        this.sampleBuffers.set(id, decoded);
      })
      .catch(() => {
        // Silent graceful fallback to procedural WebAudio synthesis
        this.failedSamples.add(id);
      })
      .finally(() => {
        this.loadingSamples.delete(id);
      });

    this.loadingSamples.set(id, task);
    return task;
  }

  /** Preload & decode all CC0 Foley buffers into memory. Safe in SSR / muted states. */
  public preload(): void {
    if (this.preloadStarted) return;
    const ctx = this.ensureCtx();
    if (!ctx || typeof fetch !== 'function') return;
    this.preloadStarted = true;
    const ids = Object.keys(SFX_CATALOG) as SfxId[];
    for (const id of ids) {
      void this.loadSample(id);
    }
  }

  public unlock(): void {
    this.unlocked = true;
    const ctx = this.ensureCtx();
    if (ctx) {
      this.preload();
      if (this.desiredBgm && !this._muted && !this.tabHidden && !this.activeBgmSource) {
        this.startDesiredBgm(0.8);
      }
    }
  }

  private pickPoolSample(poolKey: SfxPoolKey): { id: SfxId; buffer: AudioBuffer } | null {
    const pool: readonly SfxId[] = SFX_POOLS[poolKey];
    const len = pool.length;
    if (len === 0) return null;

    const start = this.poolCursors.get(poolKey) ?? 0;
    for (let offset = 0; offset < len; offset++) {
      const idx = (start + offset) % len;
      const id = pool[idx];
      const buf = this.sampleBuffers.get(id);
      if (buf) {
        this.poolCursors.set(poolKey, (idx + 1) % len);
        return { id, buffer: buf };
      }
      // Lazy-trigger load if not already attempted
      if (this.ctx && !this.failedSamples.has(id) && !this.loadingSamples.has(id)) {
        void this.loadSample(id);
      }
    }
    return null;
  }

  private playSamplePool(poolKey: SfxPoolKey, opts: SamplePlayOpts = {}): boolean {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterOut) return false;
    const picked = this.pickPoolSample(poolKey);
    if (!picked) return false;

    const now = ctx.currentTime + (opts.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = picked.buffer;

    const jitter = opts.jitter ?? DEFAULT_PITCH_JITTER;
    const rate = (opts.baseRate ?? 1) * (1 + (Math.random() * 2 - 1) * jitter);
    src.playbackRate.value = Math.max(0.5, Math.min(2.0, rate));

    const gain = ctx.createGain();
    const vol = Math.max(0.001, opts.volume ?? 0.5);
    gain.gain.setValueAtTime(vol, now);

    if (opts.filterType && opts.filterFreq) {
      const flt = ctx.createBiquadFilter();
      flt.type = opts.filterType;
      flt.frequency.setValueAtTime(opts.filterFreq, now);
      src.connect(flt);
      flt.connect(gain);
    } else {
      src.connect(gain);
    }
    this.routeToMaster(gain, opts.pan ?? 0);
    src.start(now);
    return true;
  }

  /** Fast 1~2ms transient click + 40~80ms low-end pitch-drop punch reinforcement */
  private playImpactPunch(
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume: number,
    pan = 0,
    delay = 0,
    wave: OscillatorType = 'triangle'
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterOut) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(Math.max(24, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(22, freqEnd), now + duration);

    // 1.5ms crisp transient attack for visceral physical punch
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    this.routeToMaster(gain, pan);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** Deep chest-thumping sub-bass weight layer for massive impacts & gate slams */
  private playSubWeight(
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume: number,
    pan = 0,
    delay = 0
  ): void {
    this.playImpactPunch(freqStart, freqEnd, duration, volume, pan, delay, 'sine');
  }

  private playTransientClick(freq: number, volume: number, pan = 0, delay = 0): void {
    this.playNoiseBurst({
      duration: 0.018,
      delay,
      filterType: 'bandpass',
      freqStart: freq,
      freqEnd: freq * 0.6,
      q: 1.6,
      volume,
      attack: 0.0015,
      pan,
    });
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    filterFreq?: number,
    pan = 0
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterOut) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, freqStart), now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.012, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    if (filterFreq) {
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(filterFreq, now);
      osc.connect(flt);
      flt.connect(gain);
    } else {
      osc.connect(gain);
    }
    this.routeToMaster(gain, pan);
    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  private playNoiseBurst(opts: NoiseBurstOpts): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterOut) return;
    const now = ctx.currentTime + (opts.delay ?? 0);
    const dur = Math.max(0.015, opts.duration);
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = dur > 0.95;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.frequency.setValueAtTime(Math.max(30, opts.freqStart), now);
    if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), now + dur);
    }
    if (opts.q !== undefined) {
      filter.Q.value = opts.q;
    }

    const gain = ctx.createGain();
    const atk = Math.min(dur * 0.45, opts.attack ?? 0.01);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(opts.volume, now + atk);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    this.routeToMaster(gain, opts.pan ?? 0);
    src.start(now, Math.random() * 0.35);
    src.stop(now + dur + 0.025);
  }

  public playDispatch(chainCount = 1, pan = 0): void {
    const pitch = 300 + Math.min(chainCount, 6) * 45;
    this.playTone(pitch, pitch * 1.45, 0.11, 'triangle', 0.18, 0, undefined, pan);
    this.playNoiseBurst({
      duration: 0.075,
      filterType: 'bandpass',
      freqStart: 1200,
      freqEnd: 2200,
      q: 1.8,
      volume: 0.055,
      attack: 0.008,
      pan,
    });
  }

  public playChainSelect(index: number): void {
    const notes = [440, 494, 554, 659, 740, 880];
    const f = notes[Math.min(index, notes.length - 1)];
    this.playTone(f, f * 1.04, 0.08, 'sine', 0.15);
  }

  public playSupplyLock(): void {
    this.playTone(520, 780, 0.09, 'triangle', 0.18, 0);
    this.playTone(780, 1040, 0.12, 'sine', 0.16, 0.055);
  }

  public playSupplyCancel(): void {
    this.playTone(680, 440, 0.08, 'triangle', 0.16, 0);
    this.playTone(440, 290, 0.11, 'sine', 0.14, 0.055);
  }

  public playUpgrade(pan = 0): void {
    this.playSamplePool('upgrade_forge', { volume: 0.5, baseRate: 1.0, jitter: 0.04, pan });
    this.playImpactPunch(140, 46, 0.055, 0.14, pan);
    this.playTone(440, 554, 0.11, 'triangle', 0.16, 0, undefined, pan);
    this.playTone(554, 659, 0.12, 'triangle', 0.16, 0.065, undefined, pan);
    this.playTone(659, 880, 0.22, 'triangle', 0.2, 0.13, undefined, pan);
    this.playTone(1318, 1760, 0.24, 'sine', 0.1, 0.14, undefined, pan);
    this.playNoiseBurst({
      duration: 0.16,
      delay: 0.12,
      filterType: 'highpass',
      freqStart: 2800,
      freqEnd: 5200,
      volume: 0.05,
      pan,
    });
  }

  /** Road melee steel blade clash (3 CC0 variants + body punch + steel click + fallback synth) */
  public playClashTick(pan = 0): void {
    if (!this.canTrigger('clash', 75)) return;
    this.withCombatBus(() => {
      const played = this.playSamplePool('clash', {
        volume: 0.56,
        baseRate: 0.98,
        jitter: 0.1,
        pan,
      });
      if (played) {
        this.playImpactPunch(145, 48, 0.045, 0.075, pan);
        this.playTransientClick(3200 + Math.random() * 800, 0.042, pan);
        return;
      }
      const jitter = 0.86 + Math.random() * 0.28;
      this.playImpactPunch(165 * jitter, 52, 0.05, 0.085, pan);
      this.playTone(1320 * jitter, 620 * jitter, 0.06, 'triangle', 0.065, 0, undefined, pan);
      this.playTone(2200 * jitter, 1080 * jitter, 0.045, 'sine', 0.036, 0, undefined, pan);
      this.playNoiseBurst({
        duration: 0.048,
        filterType: 'bandpass',
        freqStart: 3000 * jitter,
        freqEnd: 1400 * jitter,
        q: 2.2,
        volume: 0.065,
        attack: 0.002,
        pan,
      });
    });
  }

  /** R1 Charge Horn 2.0x critical strike: heavy armor crack + deep sub punch + horn glint */
  public playChargeCrit(pan = 0): void {
    if (!this.canTrigger('charge_crit', 110)) return;
    this.withCombatBus(() => {
      const played = this.playSamplePool('charge_crit', {
        volume: 0.88,
        baseRate: 0.96,
        jitter: 0.08,
        pan,
      });
      this.playImpactPunch(155, 38, 0.065, 0.24, pan);
      this.playSubWeight(78, 30, 0.11, 0.22, pan);
      this.playTone(587, 880, 0.12, 'sawtooth', 0.065, 0.005, 2200, pan);
      if (!played) {
        this.playTone(1480, 620, 0.1, 'triangle', 0.14, 0, undefined, pan);
        this.playTransientClick(3600, 0.1, pan);
      }
    });
  }

  /** Blood Fury empowered heavy cleaving slash (2 CC0 axe/heavy steel variants + deep punch) */
  public playBloodFurySlash(pan = 0): void {
    if (!this.canTrigger('heavy_slash', 105)) return;
    this.withCombatBus(() => {
      const played = this.playSamplePool('heavy_slash', {
        volume: 0.78,
        baseRate: 0.92,
        jitter: 0.1,
        pan,
      });
      this.playImpactPunch(145, 36, 0.062, 0.22, pan);
      this.playSubWeight(74, 28, 0.1, 0.18, pan);
      if (!played) {
        this.playTone(230, 74, 0.1, 'sawtooth', 0.13, 0, 820, pan);
        this.playNoiseBurst({
          duration: 0.09,
          filterType: 'bandpass',
          freqStart: 1600,
          freqEnd: 460,
          q: 1.4,
          volume: 0.14,
          attack: 0.002,
          pan,
        });
      }
    });
  }

  /** Heavy timber/stone castle gate siege thud (completely separated from road melee blade clash) */
  public playSiegeHit(pan = 0, isHeavy = false): void {
    if (!this.canTrigger('siege_hit', 110)) return;
    this.withCombatBus(() => {
      const played = this.playSamplePool('siege_hit', {
        volume: isHeavy ? 0.92 : 0.72,
        baseRate: isHeavy ? 0.86 : 0.94,
        jitter: 0.09,
        pan,
        filterType: 'lowpass',
        filterFreq: isHeavy ? 2100 : 1800,
      });
      this.playImpactPunch(isHeavy ? 120 : 108, 30, 0.072, isHeavy ? 0.26 : 0.18, pan);
      this.playSubWeight(68, 26, 0.13, isHeavy ? 0.26 : 0.17, pan);
      if (!played) {
        this.playNoiseBurst({
          duration: 0.095,
          filterType: 'lowpass',
          freqStart: 540,
          freqEnd: 110,
          volume: isHeavy ? 0.19 : 0.14,
          attack: 0.002,
          pan,
        });
      }
    });
  }

  /** Castle garrison wall retaliation strike against besiegers */
  public playWallRetaliate(isFortress = false, pan = 0): void {
    if (!this.canTrigger('wall_retaliate', 155)) return;
    this.withCombatBus(() => {
      const played = this.playSamplePool('siege_hit', {
        volume: isFortress ? 0.54 : 0.38,
        baseRate: isFortress ? 0.8 : 1.08,
        jitter: 0.1,
        pan,
      });
      this.playImpactPunch(isFortress ? 115 : 140, 38, 0.058, isFortress ? 0.15 : 0.09, pan);
      if (!played) {
        this.playTransientClick(isFortress ? 1100 : 1900, isFortress ? 0.08 : 0.055, pan);
      }
    });
  }

  /** Subtle starlight arrow impact ticks during active Starfall Barrage */
  public playStarfallTick(pan = 0): void {
    if (!this.canTrigger('starfall_tick', 140)) return;
    this.withCombatBus(() => {
      const played = this.playSamplePool('arrow_hit', {
        volume: 0.36,
        baseRate: 1.24,
        jitter: 0.12,
        pan,
        filterType: 'highpass',
        filterFreq: 700,
      });
      this.playTone(1320 + Math.random() * 260, 740, 0.06, 'sine', 0.055, 0, undefined, pan);
      if (!played) {
        this.playTransientClick(3200, 0.048, pan);
      }
    });
  }

  /** Tower arrow release (CC0 bowstring twang + optional thunder/venom overlay) */
  public playArrow(isThunder = false, isVenom = false, pan = 0, isPlayer = true): void {
    if (!this.canTrigger(isPlayer ? 'arrow_shoot_p' : 'arrow_shoot_e', isPlayer ? 65 : 110)) {
      return;
    }
    this.withCombatBus(() => {
      const scale = isPlayer ? 1 : 0.58;
      const played = this.playSamplePool('arrow_shoot', {
        volume: 0.48 * scale,
        baseRate: isPlayer ? 0.98 : 0.9,
        jitter: 0.1,
        pan,
      });
      if (!played) {
        this.playTone(740, 390, 0.06, 'triangle', 0.065 * scale, 0, undefined, pan);
        this.playNoiseBurst({
          duration: 0.07,
          filterType: 'bandpass',
          freqStart: 2400,
          freqEnd: 1100,
          q: 1.9,
          volume: 0.065 * scale,
          attack: 0.004,
          pan,
        });
      }
      if (isThunder) {
        this.playTone(1850, 880, 0.08, 'sawtooth', 0.048 * scale, 0.004, 3200, pan);
        this.playNoiseBurst({
          duration: 0.07,
          delay: 0.004,
          filterType: 'highpass',
          freqStart: 3600,
          volume: 0.055 * scale,
          attack: 0.002,
          pan,
        });
      } else if (isVenom) {
        this.playNoiseBurst({
          duration: 0.08,
          delay: 0.008,
          filterType: 'bandpass',
          freqStart: 4200,
          freqEnd: 2100,
          q: 3.0,
          volume: 0.048 * scale,
          attack: 0.004,
          pan,
        });
      }
    });
  }

  /** Projectile hit impact (distinct normal thunk / thunder crack / venom hiss) */
  public playArrowHit(isThunder = false, isVenom = false, pan = 0): void {
    const bucket = isThunder ? 'arrow_hit_thunder' : 'arrow_hit';
    if (!this.canTrigger(bucket, isThunder ? 75 : 58)) return;

    this.withCombatBus(() => {
      const played = this.playSamplePool('arrow_hit', {
        volume: isThunder ? 0.54 : 0.48,
        baseRate: isThunder ? 1.06 : 0.98,
        jitter: 0.1,
        pan,
      });
      this.playImpactPunch(165, 48, 0.044, isThunder ? 0.13 : 0.085, pan);
      if (!played) {
        this.playTransientClick(isThunder ? 3200 : 1950, 0.08, pan);
      }

      if (isThunder) {
        const zapped = this.playSamplePool('thunder_zap', {
          volume: 0.38,
          baseRate: 1.4,
          jitter: 0.1,
          pan,
          filterType: 'highpass',
          filterFreq: 800,
        });
        this.playTransientClick(4400, 0.085, pan);
        if (!zapped) {
          this.playTone(1680, 460, 0.09, 'sawtooth', 0.08, 0, 3400, pan);
        }
      } else if (isVenom) {
        this.playNoiseBurst({
          duration: 0.08,
          delay: 0.006,
          filterType: 'bandpass',
          freqStart: 4100,
          freqEnd: 1850,
          q: 2.8,
          volume: 0.055,
          attack: 0.003,
          pan,
        });
      }
    });
  }

  /** Heavy siege ram shockwave thud when capturing a node with Siege Ram relic */
  public playSiegeShockwave(pan = 0): void {
    this.withCombatBus(() => {
      const played = this.playSamplePool('siege_ram', {
        volume: 1.08,
        baseRate: 0.94,
        jitter: 0.05,
        pan,
      });
      this.playImpactPunch(135, 28, 0.085, 0.34, pan);
      this.playSubWeight(64, 24, 0.24, 0.38, pan);
      if (!played) {
        this.playNoiseBurst({
          duration: 0.26,
          filterType: 'lowpass',
          freqStart: 720,
          freqEnd: 120,
          volume: 0.26,
          attack: 0.003,
          pan,
        });
      }
    });
  }

  /** Boss Obsidian Shield shatter & dual-altar/anchor resonance blast */
  public playShieldShatter(isFinalBreak = false, pan = 0, isResonance = false): void {
    this.withCombatBus(() => {
      const played = this.playSamplePool('shield_shatter', {
        volume: isResonance ? 1.12 : isFinalBreak ? 1.05 : 0.95,
        baseRate: isResonance ? 0.88 : 0.96,
        jitter: 0.05,
        pan,
      });
      this.playImpactPunch(isResonance ? 128 : 142, 26, 0.09, isResonance ? 0.38 : 0.32, pan);
      this.playSubWeight(68, 24, 0.28, isResonance ? 0.42 : 0.34, pan);
      if (!played) {
        this.playNoiseBurst({
          duration: 0.36,
          filterType: 'bandpass',
          freqStart: 1900,
          freqEnd: 280,
          q: 1.1,
          volume: 0.28,
          attack: 0.003,
          pan,
        });
        this.playTone(2150, 1480, 0.16, 'sine', 0.12, 0.03, undefined, pan);
        this.playTone(2840, 1920, 0.18, 'triangle', 0.1, 0.06, undefined, pan);
      }
      if (isResonance) {
        this.playSamplePool('thunder_zap', {
          volume: 0.62,
          baseRate: 0.82,
          jitter: 0.05,
          pan,
        });
        this.playTone(105, 48, 0.52, 'sawtooth', 0.16, 0, 480, pan);
      }
      if (isFinalBreak) {
        this.playTone(392, 587, 0.38, 'triangle', 0.2, 0.1, 1800, pan);
        this.playTone(587, 784, 0.44, 'sine', 0.18, 0.14, undefined, pan);
      }
    });
  }

  public playCapture(isPlayer: boolean, pan = 0): void {
    if (isPlayer) {
      this.playSamplePool('capture_chime', { volume: 0.52, baseRate: 0.98, jitter: 0.03, pan });
      this.playImpactPunch(135, 44, 0.065, 0.16, pan);
      this.playTone(392, 523, 0.12, 'triangle', 0.18, 0, undefined, pan);
      this.playTone(523, 659, 0.16, 'triangle', 0.2, 0.08, undefined, pan);
      this.playTone(784, 792, 0.22, 'sine', 0.15, 0.15, undefined, pan);
    } else {
      this.playImpactPunch(112, 32, 0.08, 0.2, pan);
      this.playSubWeight(62, 26, 0.16, 0.18, pan);
      this.playTone(290, 190, 0.2, 'sawtooth', 0.14, 0, 900, pan);
      this.playTone(190, 130, 0.22, 'triangle', 0.15, 0.08, undefined, pan);
    }
  }

  public playSpell(kind: SpellId, pan = 0): void {
    this.withCombatBus(() => {
      this.playSpellInternal(kind, pan);
    });
  }

  private playSpellInternal(kind: SpellId, pan = 0): void {
    switch (kind) {
      case 'holy_shield':
        this.playSamplePool('capture_chime', { volume: 0.2, baseRate: 1.12, jitter: 0.03, pan });
        this.playTone(523, 528, 0.32, 'sine', 0.13, 0, undefined, pan);
        this.playTone(659, 664, 0.34, 'triangle', 0.11, 0.045, undefined, pan);
        this.playTone(784, 1046, 0.36, 'sine', 0.12, 0.09, undefined, pan);
        this.playNoiseBurst({
          duration: 0.26,
          delay: 0.04,
          filterType: 'highpass',
          freqStart: 3200,
          freqEnd: 5400,
          volume: 0.045,
          attack: 0.03,
          pan,
        });
        break;
      case 'starfall_barrage':
        this.playTone(988, 1480, 0.18, 'sine', 0.11, 0, undefined, pan);
        this.playTone(1318, 1760, 0.2, 'sine', 0.09, 0.055, undefined, pan);
        this.playTone(1568, 784, 0.24, 'triangle', 0.1, 0.11, undefined, pan);
        this.playNoiseBurst({
          duration: 0.24,
          delay: 0.04,
          filterType: 'bandpass',
          freqStart: 3600,
          freqEnd: 1400,
          q: 2.2,
          volume: 0.075,
          attack: 0.015,
          pan,
        });
        break;
      case 'blood_fury':
        this.playSamplePool('heavy_slash', { volume: 0.72, baseRate: 0.84, jitter: 0.06, pan });
        this.playImpactPunch(125, 34, 0.075, 0.26, pan);
        this.playSubWeight(68, 28, 0.18, 0.26, pan);
        this.playTone(138, 208, 0.28, 'sawtooth', 0.18, 0, 720, pan);
        this.playTone(207, 311, 0.32, 'sawtooth', 0.14, 0.07, 1100, pan);
        this.playNoiseBurst({
          duration: 0.36,
          filterType: 'bandpass',
          freqStart: 420,
          freqEnd: 1350,
          q: 1.4,
          volume: 0.18,
          attack: 0.03,
          pan,
        });
        break;
      case 'raise_dead':
        this.playTone(165, 92, 0.36, 'sawtooth', 0.15, 0, 620, pan);
        this.playTone(247, 370, 0.32, 'sine', 0.13, 0.08, undefined, pan);
        this.playNoiseBurst({
          duration: 0.42,
          filterType: 'bandpass',
          freqStart: 620,
          freqEnd: 1650,
          q: 3.2,
          volume: 0.13,
          attack: 0.06,
          pan,
        });
        break;
      case 'meteor': {
        const boomed = this.playSamplePool('meteor_boom', {
          volume: 1.08,
          baseRate: 0.92,
          jitter: 0.06,
          pan,
        });
        this.playImpactPunch(125, 26, 0.09, 0.36, pan);
        this.playSubWeight(64, 22, 0.3, 0.42, pan);
        if (!boomed) {
          this.playTone(185, 42, 0.4, 'sawtooth', 0.2, 0, 560, pan);
          this.playNoiseBurst({
            duration: 0.5,
            filterType: 'lowpass',
            freqStart: 1200,
            freqEnd: 100,
            volume: 0.34,
            attack: 0.003,
            pan,
          });
        }
        this.playNoiseBurst({
          duration: 0.28,
          delay: 0.06,
          filterType: 'bandpass',
          freqStart: 1900,
          freqEnd: 580,
          q: 1.3,
          volume: boomed ? 0.08 : 0.14,
          attack: 0.012,
          pan,
        });
        break;
      }
      case 'frost_nova': {
        const shattered = this.playSamplePool('frost_shatter', {
          volume: 0.94,
          baseRate: 0.96,
          jitter: 0.07,
          pan,
        });
        this.playImpactPunch(155, 42, 0.065, 0.22, pan);
        this.playSubWeight(72, 28, 0.16, 0.22, pan);
        if (!shattered) {
          this.playNoiseBurst({
            duration: 0.28,
            filterType: 'highpass',
            freqStart: 2200,
            freqEnd: 5400,
            volume: 0.22,
            attack: 0.003,
            pan,
          });
        }
        this.playTone(1568, 988, 0.24, 'sine', 0.14, 0, undefined, pan);
        this.playTone(2093, 1318, 0.26, 'triangle', 0.12, 0.035, undefined, pan);
        this.playTone(1174, 587, 0.28, 'sine', 0.12, 0.07, undefined, pan);
        break;
      }
      case 'tailwind':
        this.playNoiseBurst({
          duration: 0.38,
          filterType: 'bandpass',
          freqStart: 480,
          freqEnd: 2600,
          q: 2.0,
          volume: 0.19,
          attack: 0.045,
          pan,
        });
        this.playTone(523, 1046, 0.24, 'sine', 0.13, 0.02, undefined, pan);
        this.playTone(784, 1568, 0.22, 'triangle', 0.1, 0.07, undefined, pan);
        break;
      case 'thorns':
        this.playSamplePool('siege_hit', {
          volume: 0.62,
          baseRate: 0.82,
          jitter: 0.08,
          pan,
        });
        this.playImpactPunch(115, 34, 0.07, 0.18, pan);
        this.playNoiseBurst({
          duration: 0.28,
          filterType: 'bandpass',
          freqStart: 880,
          freqEnd: 260,
          q: 1.5,
          volume: 0.18,
          attack: 0.012,
          pan,
        });
        this.playTone(240, 125, 0.22, 'sawtooth', 0.14, 0, 700, pan);
        this.playTone(360, 195, 0.18, 'triangle', 0.12, 0.06, undefined, pan);
        break;
      case 'void_teleport':
        this.playTone(240, 920, 0.2, 'sine', 0.18, 0, undefined, pan);
        this.playTone(960, 320, 0.28, 'triangle', 0.17, 0.1, undefined, pan);
        this.playNoiseBurst({
          duration: 0.3,
          delay: 0.04,
          filterType: 'bandpass',
          freqStart: 1800,
          freqEnd: 420,
          q: 2.8,
          volume: 0.15,
          attack: 0.02,
          pan,
        });
        break;
      case 'harvest_horn':
        this.playTone(330, 334, 0.18, 'sawtooth', 0.14, 0, 1400, pan);
        this.playTone(330, 440, 0.2, 'triangle', 0.18, 0, undefined, pan);
        this.playTone(495, 660, 0.34, 'sawtooth', 0.14, 0.11, 1750, pan);
        this.playTone(495, 660, 0.36, 'triangle', 0.2, 0.11, undefined, pan);
        break;
      case 'chain_lightning': {
        const zapped = this.playSamplePool('thunder_zap', {
          volume: 0.96,
          baseRate: 0.96,
          jitter: 0.07,
          pan,
        });
        this.playImpactPunch(150, 32, 0.075, 0.28, pan);
        this.playSubWeight(70, 26, 0.2, 0.3, pan);
        this.playTransientClick(4600, 0.14, pan);
        if (!zapped) {
          this.playNoiseBurst({
            duration: 0.18,
            filterType: 'highpass',
            freqStart: 2800,
            freqEnd: 900,
            volume: 0.24,
            attack: 0.002,
            pan,
          });
          this.playTone(1760, 440, 0.14, 'sawtooth', 0.16, 0, 3600, pan);
          this.playTone(1320, 310, 0.16, 'square', 0.09, 0.05, 2800, pan);
          this.playNoiseBurst({
            duration: 0.36,
            delay: 0.05,
            filterType: 'lowpass',
            freqStart: 420,
            freqEnd: 95,
            volume: 0.24,
            attack: 0.02,
            pan,
          });
        }
        break;
      }
      case 'holy_heal':
        this.playTone(587, 784, 0.24, 'sine', 0.11, 0, undefined, pan);
        this.playTone(784, 1046, 0.28, 'sine', 0.11, 0.06, undefined, pan);
        this.playTone(1174, 1568, 0.32, 'triangle', 0.075, 0.12, undefined, pan);
        this.playNoiseBurst({
          duration: 0.28,
          delay: 0.05,
          filterType: 'highpass',
          freqStart: 3600,
          volume: 0.038,
          attack: 0.04,
          pan,
        });
        break;
    }
  }

  public playVictory(): void {
    this.duckBgmBriefly(1.8, 0.32);
    this.playSamplePool('capture_chime', { volume: 0.26, baseRate: 1.0, jitter: 0.02 });
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => {
      this.playTone(f, f * 1.01, 0.26, 'triangle', 0.15, i * 0.1);
      this.playTone(f * 0.5, f * 0.5, 0.28, 'sine', 0.08, i * 0.1);
    });
  }

  public playDefeat(): void {
    this.duckBgmBriefly(1.8, 0.32);
    const notes = [392, 349, 311, 261];
    notes.forEach((f, i) => this.playTone(f, f * 0.96, 0.28, 'sawtooth', 0.085, i * 0.13, 950));
  }

  /** Crisp, uplifting short horn & percussive snap (~0.24s) for instant same-stage retry */
  public playInstantRetry(): void {
    if (!this.canTrigger('instant_retry', 150)) return;
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterOut) return;
    this.playTransientClick(2800, 0.08);
    this.playImpactPunch(155, 48, 0.05, 0.16);
    this.playTone(392, 396, 0.09, 'triangle', 0.16, 0, 2200);
    this.playTone(392, 587, 0.16, 'sawtooth', 0.1, 0.045, 2100);
    this.playTone(587, 592, 0.15, 'triangle', 0.18, 0.075, 2400);
  }

  /** Soft filtered parchment rustle for Codex 3D page turns */
  public playPageFlip(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterOut) return;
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
    this.routeToMaster(gain, 0);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  /** Heavy double wooden castle doors slamming shut (0.5s close timing) */
  public playGateSlam(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterOut) return;
    const now = ctx.currentTime;

    // Heavy low wind-rush as both massive oak leaves swing shut
    const slideDur = 0.34;
    const slideSamples = Math.floor(ctx.sampleRate * slideDur);
    const slideBuf = ctx.createBuffer(1, slideSamples, ctx.sampleRate);
    const slideData = slideBuf.getChannelData(0);
    for (let i = 0; i < slideSamples; i++) {
      const t = i / slideSamples;
      slideData[i] = (Math.random() * 2 - 1) * (0.25 + 0.75 * t * t);
    }
    const slideSrc = ctx.createBufferSource();
    slideSrc.buffer = slideBuf;
    const slideFilter = ctx.createBiquadFilter();
    slideFilter.type = 'lowpass';
    slideFilter.frequency.setValueAtTime(125, now + 0.05);
    slideFilter.frequency.linearRampToValueAtTime(250, now + 0.39);
    const slideGain = ctx.createGain();
    slideGain.gain.setValueAtTime(0.0005, now + 0.05);
    slideGain.gain.linearRampToValueAtTime(0.095, now + 0.34);
    slideGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.4);
    slideSrc.connect(slideFilter);
    slideFilter.connect(slideGain);
    this.routeToMaster(slideGain, 0);
    slideSrc.start(now + 0.05);
    slideSrc.stop(now + 0.41);

    // Massive double oak doors slamming together right as the center seam closes
    const impact = 0.39;
    const slammed = this.playSamplePool('gate_slam', {
      volume: 1.18,
      baseRate: 0.96,
      jitter: 0.03,
      delay: impact,
    });
    // Heavy timber-frame + stone-arch chest-thumping sub-bass resonance
    this.playImpactPunch(104, 28, 0.1, slammed ? 0.3 : 0.4, 0, impact);
    this.playSubWeight(64, 24, 0.26, slammed ? 0.38 : 0.46, 0, impact);
    if (!slammed) {
      // Pure heavy woody slam fallback
      this.playTone(125, 34, 0.24, 'triangle', 0.32, impact, 320);
      this.playNoiseBurst({
        duration: 0.28,
        delay: impact - 0.004,
        filterType: 'lowpass',
        freqStart: 440,
        freqEnd: 85,
        volume: 0.34,
        attack: 0.002,
      });
    }
  }

  /** Heavy double wooden castle doors pulling open (0.5s open timing) */
  public playGateOpen(): void {
    const ctx = this.ensureCtx();
    if (!ctx || !this.masterOut) return;
    const opened = this.playSamplePool('gate_open', {
      volume: 0.8,
      baseRate: 0.96,
      jitter: 0.04,
    });
    this.playSubWeight(72, 42, 0.16, 0.12);
    if (!opened) {
      this.playNoiseBurst({
        duration: 0.32,
        filterType: 'lowpass',
        freqStart: 200,
        freqEnd: 360,
        volume: 0.11,
        attack: 0.04,
      });
    }
  }
}

export const sound = new SoundEngine();
