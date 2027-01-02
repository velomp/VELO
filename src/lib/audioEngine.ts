// Shared Web Audio API analyzer & live DSP chain attached to the active HTMLAudioElement.
// Includes 10-band graphic EQ, bass/treble shelves, preamp, stereo balance,
// procedural room reverb, and dynamics normalizer, plus smooth 60-120fps visualizer sampling.

import type { AudioSettings } from '../types/music';

export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const EQ_LABELS = ['32', '64', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'];

export interface EqPreset {
  id: string;
  label: string;
  bands: number[];
}

export const EQ_PRESETS: EqPreset[] = [
  { id: 'flat', label: 'Flat', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'bass', label: 'Bass Boost', bands: [7, 6, 4.5, 2, 0, 0, 0, 1, 1.5, 1] },
  { id: 'vocal', label: 'Vocal', bands: [-2, -1, 0, 2, 4, 4.5, 3, 1.5, 0, -1] },
  { id: 'electronic', label: 'Electronic', bands: [5.5, 4.5, 2, 0, -1.5, 1, 2.5, 4, 5, 4.5] },
  { id: 'rock', label: 'Rock', bands: [4.5, 3.5, 1.5, -1, -1.5, 1, 3, 4.5, 4.5, 3.5] },
  { id: 'lofi', label: 'Lo-Fi', bands: [3.5, 2.5, 1.5, 1, 0, -1.5, -3.5, -5.5, -7, -8.5] },
  { id: 'night', label: 'Late Night', bands: [-2, 0, 1.5, 2, 1.5, 0.5, 0, -1, -2, -3] },
  { id: 'treble', label: 'Treble Lift', bands: [-1, 0, 0, 0, 0.5, 1.5, 3.5, 5.5, 6.5, 7] },
];

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  enabled: true,
  playbackRate: 1.0,
  preservesPitch: false,
  eqPreset: 'flat',
  eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bassBoost: 0,
  trebleBoost: 0,
  preamp: 0,
  balance: 0,
  reverb: 0,
  compressor: false,
};

export interface AudioFrame {
  frequency: Uint8Array;
  timeDomain: Uint8Array;
  bass: number; // 0..1
  mid: number; // 0..1
  treble: number; // 0..1
  energy: number; // 0..1
  isBeat: boolean;
}

function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

function createRoomImpulse(ctx: AudioContext, duration = 1.6, decay = 2.6): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * duration));
  const impulse = ctx.createBuffer(2, length, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      channelData[i] = (Math.random() * 2 - 1) * env * 0.55;
    }
  }
  return impulse;
}

class AudioVisualizerEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private reactionAnalyser: AnalyserNode | null = null;
  private reactionFreqBuf = new Uint8Array(1024);
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private connectedEl: HTMLAudioElement | null = null;

  // DSP nodes
  private preampNode: GainNode | null = null;
  private bassShelf: BiquadFilterNode | null = null;
  private trebleShelf: BiquadFilterNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private pannerNode: StereoPannerNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private convolverNode: ConvolverNode | null = null;
  private compressorNode: DynamicsCompressorNode | null = null;
  private lastAudioSettings: AudioSettings = DEFAULT_AUDIO_SETTINGS;

  private rawFreqBuf = new Uint8Array(128);
  private rawTimeBuf = new Uint8Array(128);
  private smoothFreq = new Float32Array(128);
  private smoothTime = new Float32Array(128).fill(128);
  private freqOut = new Uint8Array(128);
  private timeOut = new Uint8Array(128).fill(128);
  private energyHistory: number[] = [];
  private lastBeatTime = 0;
  private lastSampleAt = 0;
  private lastFrame: AudioFrame | null = null;
  private synthClock = 0;
  private lastReportedTime = -1;

  ensureConnected(el: HTMLAudioElement | null) {
    if (!el || this.connectedEl === el) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      const ctx = this.ctx;

      if (!this.analyser) {
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.72;
        const count = this.analyser.frequencyBinCount;
        this.rawFreqBuf = new Uint8Array(count);
        this.rawTimeBuf = new Uint8Array(count);
        this.smoothFreq = new Float32Array(count);
        this.smoothTime = new Float32Array(count).fill(128);
        this.freqOut = new Uint8Array(count);
        this.timeOut = new Uint8Array(count).fill(128);
      }

      if (!this.reactionAnalyser) {
        this.reactionAnalyser = ctx.createAnalyser();
        this.reactionAnalyser.fftSize = 2048;
        this.reactionAnalyser.smoothingTimeConstant = 0.62;
        this.reactionFreqBuf = new Uint8Array(this.reactionAnalyser.frequencyBinCount);
      }

      // Build DSP graph once
      if (!this.preampNode) {
        this.preampNode = ctx.createGain();

        this.bassShelf = ctx.createBiquadFilter();
        this.bassShelf.type = 'lowshelf';
        this.bassShelf.frequency.value = 110;

        this.eqFilters = EQ_FREQUENCIES.map((freq) => {
          const f = ctx.createBiquadFilter();
          f.type = freq <= 32 ? 'lowshelf' : freq >= 16000 ? 'highshelf' : 'peaking';
          f.frequency.value = freq;
          f.Q.value = freq <= 32 || freq >= 16000 ? 0.7 : 1.15;
          f.gain.value = 0;
          return f;
        });

        this.trebleShelf = ctx.createBiquadFilter();
        this.trebleShelf.type = 'highshelf';
        this.trebleShelf.frequency.value = 6500;

        this.pannerNode = ctx.createStereoPanner();

        this.dryGain = ctx.createGain();
        this.dryGain.gain.value = 1;
        this.wetGain = ctx.createGain();
        this.wetGain.gain.value = 0;
        this.convolverNode = ctx.createConvolver();
        this.convolverNode.buffer = createRoomImpulse(ctx);

        this.compressorNode = ctx.createDynamicsCompressor();
        this.compressorNode.threshold.value = -24;
        this.compressorNode.knee.value = 24;
        this.compressorNode.ratio.value = 1;
        this.compressorNode.attack.value = 0.008;
        this.compressorNode.release.value = 0.22;

        // Wire chain: preamp -> bassShelf -> eq[0..9] -> trebleShelf -> panner -> (dry + reverb) -> compressor -> analyser -> destination
        this.preampNode.connect(this.bassShelf);
        let prev: AudioNode = this.bassShelf;
        for (const filter of this.eqFilters) {
          prev.connect(filter);
          prev = filter;
        }
        prev.connect(this.trebleShelf);
        this.trebleShelf.connect(this.pannerNode);

        this.pannerNode.connect(this.dryGain);
        this.pannerNode.connect(this.convolverNode);
        this.convolverNode.connect(this.wetGain);

        this.dryGain.connect(this.compressorNode);
        this.wetGain.connect(this.compressorNode);
        this.compressorNode.connect(this.analyser);
        this.analyser.connect(ctx.destination);
        if (this.reactionAnalyser) {
          this.compressorNode.connect(this.reactionAnalyser);
        }
      }

      this.sourceNode = ctx.createMediaElementSource(el);
      this.sourceNode.connect(this.preampNode);
      this.connectedEl = el;
      this.applyAudioSettings(this.lastAudioSettings, el);
    } catch {
      // Element may already be connected or blocked by browser policy
    }
  }

  applyAudioSettings(settings: AudioSettings, el: HTMLAudioElement | null) {
    this.lastAudioSettings = settings;

    // Playback speed & smooth varispeed pitch shift work immediately on HTMLAudioElement
    if (el) {
      const rate = Math.min(2.0, Math.max(0.5, Number(settings.playbackRate) || 1));
      const preserve = Boolean(settings.preservesPitch);
      const pitchEl = el as HTMLAudioElement & {
        preservesPitch?: boolean;
        mozPreservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      if ('preservesPitch' in pitchEl) pitchEl.preservesPitch = preserve;
      if ('mozPreservesPitch' in pitchEl) pitchEl.mozPreservesPitch = preserve;
      if ('webkitPreservesPitch' in pitchEl) pitchEl.webkitPreservesPitch = preserve;
      el.defaultPlaybackRate = rate;
      el.playbackRate = rate;
      if ('preservesPitch' in pitchEl) pitchEl.preservesPitch = preserve;
      if ('mozPreservesPitch' in pitchEl) pitchEl.mozPreservesPitch = preserve;
      if ('webkitPreservesPitch' in pitchEl) pitchEl.webkitPreservesPitch = preserve;
    }

    if (!this.ctx || !this.preampNode || !this.bassShelf || !this.trebleShelf || !this.pannerNode || !this.dryGain || !this.wetGain || !this.compressorNode) {
      return;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;
    const tc = 0.03;
    const active = settings.enabled;

    this.preampNode.gain.setTargetAtTime(active ? dbToLinear(settings.preamp) : 1, now, tc);
    this.bassShelf.gain.setTargetAtTime(active ? settings.bassBoost : 0, now, tc);
    this.trebleShelf.gain.setTargetAtTime(active ? settings.trebleBoost : 0, now, tc);

    for (let i = 0; i < this.eqFilters.length; i++) {
      const g = active ? Number(settings.eqBands[i] ?? 0) : 0;
      this.eqFilters[i].gain.setTargetAtTime(Math.max(-12, Math.min(12, g)), now, tc);
    }

    this.pannerNode.pan.setTargetAtTime(
      active ? Math.max(-1, Math.min(1, settings.balance)) : 0,
      now,
      tc
    );

    const wet = active ? Math.max(0, Math.min(1, settings.reverb / 100)) * 0.58 : 0;
    const dry = active ? 1 - Math.max(0, Math.min(1, settings.reverb / 100)) * 0.28 : 1;
    this.wetGain.gain.setTargetAtTime(wet, now, tc);
    this.dryGain.gain.setTargetAtTime(dry, now, tc);

    // Toggle loudness normalizer compressor smoothly
    this.compressorNode.ratio.setTargetAtTime(active && settings.compressor ? 6 : 1, now, tc);
    this.compressorNode.threshold.setTargetAtTime(active && settings.compressor ? -22 : 0, now, tc);
  }

  async resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // ignore
      }
    }
  }

  sample(
    isPlaying: boolean,
    isSynthetic: boolean,
    currentTime: number,
    sensitivity: number,
    dt = 1 / 60
  ): AudioFrame {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const len = this.rawFreqBuf.length;

    if (isPlaying) {
      if (Math.abs(currentTime - this.lastReportedTime) > 0.001) {
        this.lastReportedTime = currentTime;
        if (Math.abs(currentTime - this.synthClock) > 1.2) {
          this.synthClock = currentTime;
        }
      }
      this.synthClock += safeDt * (this.lastAudioSettings.playbackRate || 1);
    }

    if (!isPlaying) {
      const decay = Math.exp(-9.5 * safeDt);
      for (let i = 0; i < len; i++) {
        this.smoothFreq[i] *= decay;
        this.smoothTime[i] = 128 + (this.smoothTime[i] - 128) * decay;
        this.freqOut[i] = Math.round(this.smoothFreq[i]);
        this.timeOut[i] = Math.round(this.smoothTime[i]);
      }
      return {
        frequency: this.freqOut,
        timeDomain: this.timeOut,
        bass: 0,
        mid: 0,
        treble: 0,
        energy: 0,
        isBeat: false,
      };
    }

    let hasRealSignal = false;
    if (!isSynthetic && this.analyser) {
      this.analyser.getByteFrequencyData(this.rawFreqBuf);
      this.analyser.getByteTimeDomainData(this.rawTimeBuf);
      let sum = 0;
      for (let i = 0; i < 32; i++) sum += this.rawFreqBuf[i];
      hasRealSignal = sum > 18;
    }

    const attackAlpha = 1 - Math.exp(-26 * safeDt);
    const releaseAlpha = 1 - Math.exp(-11 * safeDt);

    if (!isSynthetic && hasRealSignal) {
      for (let i = 0; i < len; i++) {
        const target = this.rawFreqBuf[i];
        const alpha = target > this.smoothFreq[i] ? attackAlpha : releaseAlpha;
        this.smoothFreq[i] += (target - this.smoothFreq[i]) * alpha;
        this.smoothTime[i] += (this.rawTimeBuf[i] - this.smoothTime[i]) * attackAlpha;
        this.freqOut[i] = Math.round(this.smoothFreq[i]);
        this.timeOut[i] = Math.round(this.smoothTime[i]);
      }
    } else {
      const t = this.synthClock;
      const beatPhase = (t * 2.0) % 1;
      const kick = Math.pow(Math.max(0, 1 - beatPhase * 2.15), 2.2);
      const snarePhase = ((t + 0.25) * 1.0) % 1;
      const snare = Math.pow(Math.max(0, 1 - snarePhase * 3.8), 2.0) * 0.72;
      const phraseMod = 0.8 + 0.2 * Math.sin(t * 0.45);
      const sensScale = Math.min(1.45, Math.max(0.6, sensitivity));

      for (let i = 0; i < len; i++) {
        const norm = i / len;
        const bassEnv = Math.exp(-norm * 4.8) * (0.48 + kick * 0.52);
        const midEnv =
          Math.exp(-Math.pow((norm - 0.27) * 4.2, 2)) *
          (0.32 + snare * 0.5 + 0.16 * Math.sin(t * 6.2 + i * 0.35));
        const highEnv =
          Math.exp(-Math.pow((norm - 0.6) * 3.4, 2)) *
          (0.18 + Math.abs(Math.sin(t * 8.4 + i * 0.55)) * 0.28);
        const shimmer = (Math.sin(t * 5.6 + i * 0.38) * 0.5 + 0.5) * 0.12;
        const target = Math.min(255, (bassEnv + midEnv + highEnv + shimmer) * 230 * phraseMod * sensScale);

        const alpha = target > this.smoothFreq[i] ? attackAlpha : releaseAlpha;
        this.smoothFreq[i] += (target - this.smoothFreq[i]) * alpha;

        const targetWave =
          128 +
          (Math.sin(i * 0.31 + t * 15.0) * (20 + kick * 36) +
            Math.sin(i * 0.67 - t * 22.0) * (10 + snare * 20)) *
            Math.sin(norm * Math.PI);
        this.smoothTime[i] += (targetWave - this.smoothTime[i]) * attackAlpha;

        this.freqOut[i] = Math.round(this.smoothFreq[i]);
        this.timeOut[i] = Math.round(Math.min(255, Math.max(0, this.smoothTime[i])));
      }
    }

    let bassSum = 0;
    for (let i = 0; i < 10; i++) bassSum += this.smoothFreq[i];
    let midSum = 0;
    for (let i = 10; i < 48; i++) midSum += this.smoothFreq[i];
    let trebleSum = 0;
    for (let i = 48; i < len; i++) trebleSum += this.smoothFreq[i];

    const scale = Math.max(0.4, sensitivity);
    const bass = Math.min(1, (bassSum / (10 * 255)) * scale);
    const mid = Math.min(1, (midSum / (38 * 255)) * scale);
    const treble = Math.min(1, (trebleSum / ((len - 48) * 255)) * scale);
    const energy = bass * 0.55 + mid * 0.3 + treble * 0.15;

    this.energyHistory.push(bass);
    if (this.energyHistory.length > 36) this.energyHistory.shift();
    const avg =
      this.energyHistory.reduce((acc, v) => acc + v, 0) / Math.max(1, this.energyHistory.length);
    const now = performance.now();
    const isBeat = bass > Math.max(0.42, avg * 1.24) && now - this.lastBeatTime > 240;
    if (isBeat) this.lastBeatTime = now;

    const frame: AudioFrame = {
      frequency: this.freqOut,
      timeDomain: this.timeOut,
      bass,
      mid,
      treble,
      energy,
      isBeat,
    };
    this.lastFrame = frame;
    this.lastSampleAt = now;
    return frame;
  }

  peekOrSample(
    isPlaying: boolean,
    isSynthetic: boolean,
    currentTime: number,
    sensitivity: number,
    dt = 1 / 60
  ): AudioFrame {
    const now = performance.now();
    if (isPlaying && this.lastFrame && now - this.lastSampleAt < 14) {
      return this.lastFrame;
    }
    return this.sample(isPlaying, isSynthetic, currentTime, sensitivity, dt);
  }

  /**
   * Measures normalized audio energy (0..1) from 20 Hz up to maxFreqHz
   * using a dedicated 2048-point FFT for accurate low-frequency targeting (32–512 Hz).
   */
  sampleFreqEnergy(maxFreqHz: number, isPlaying: boolean, isSynthetic: boolean): number {
    if (!isPlaying) return 0;
    const clampedMax = Math.max(32, Math.min(512, maxFreqHz));

    if (!isSynthetic && this.reactionAnalyser && this.ctx) {
      this.reactionAnalyser.getByteFrequencyData(this.reactionFreqBuf);
      // Quick check for actual non-silent signal
      let signalSum = 0;
      for (let i = 0; i < 48; i++) signalSum += this.reactionFreqBuf[i];

      if (signalSum > 24) {
        const binWidth = this.ctx.sampleRate / this.reactionAnalyser.fftSize;
        const startBin = Math.max(1, Math.floor(20 / binWidth));
        const endBin = Math.min(
          this.reactionFreqBuf.length - 1,
          Math.max(startBin, Math.ceil(clampedMax / binWidth))
        );
        let sum = 0;
        let peak = 0;
        let count = 0;
        for (let i = startBin; i <= endBin; i++) {
          const v = this.reactionFreqBuf[i] / 255;
          sum += v;
          if (v > peak) peak = v;
          count++;
        }
        const avg = count > 0 ? sum / count : 0;
        return Math.min(1, peak * 0.65 + avg * 0.35);
      }
    }

    // Synthetic fallback for YouTube IFrame / silent CORS tracks
    const t = this.synthClock;
    const beatPhase = (t * 2.0) % 1;
    const kick = Math.pow(Math.max(0, 1 - beatPhase * 2.5), 2.8);
    const freqReach = Math.min(1, (clampedMax - 16) / 240);
    const midPulse =
      clampedMax > 192
        ? Math.pow(Math.max(0, 1 - (((t + 0.25) * 1.0) % 1) * 3.8), 2.4) *
          0.65 *
          Math.min(1, (clampedMax - 192) / 320)
        : 0;
    return Math.min(1, kick * (0.65 + 0.35 * freqReach) + midPulse);
  }
}

export const audioEngine = new AudioVisualizerEngine();
