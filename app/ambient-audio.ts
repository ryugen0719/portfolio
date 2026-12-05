export type AmbientPresetId = "gallery-mist" | "quiet-keys" | "starlight" | "deep-horizon";

export type AmbientPreset = {
  id: AmbientPresetId;
  label: string;
  shortLabel: string;
  mood: string;
};

export const AMBIENT_PRESETS: AmbientPreset[] = [
  { id: "gallery-mist", label: "Gallery Mist", shortLabel: "MIST", mood: "柔らかなパッド" },
  { id: "quiet-keys", label: "Quiet Keys", shortLabel: "KEYS", mood: "静かなピアノ" },
  { id: "starlight", label: "Starlight", shortLabel: "STAR", mood: "オルゴールの星屑" },
  { id: "deep-horizon", label: "Deep Horizon", shortLabel: "HORIZON", mood: "深いドローン" },
];

// Warm Maj9 / pentatonic voicings (Hz) for non-fatiguing gallery ambience
const MIST_CHORDS: number[][] = [
  [130.81, 196.0, 246.94, 293.66, 329.63], // Cmaj9
  [174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
  [110.0, 164.81, 220.0, 246.94, 329.63],  // Am9
  [146.83, 196.0, 246.94, 293.66, 392.0],  // G6sus
];

const KEYS_SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.25]; // C major pentatonic + 7th/9th

const HORIZON_NOTES = [65.41, 98.0, 146.83, 164.81, 246.94]; // C2, G2, D3, E3, B3

// Music-box arpeggio patterns (D major pentatonic, high register)
const STAR_PATTERNS: number[][] = [
  [587.33, 739.99, 880.0, 1174.66, 880.0, 739.99],
  [493.88, 659.25, 739.99, 987.77, 739.99, 659.25],
  [440.0, 587.33, 739.99, 880.0, 1108.73, 880.0],
  [392.0, 587.33, 659.25, 783.99, 659.25, 587.33],
];

function createReverbImpulse(ctx: AudioContext, durationSec = 3.8, decay = 2.5): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      const white = Math.random() * 2 - 1;
      // Soft low-pass on the impulse so the tail feels warm, like a quiet gallery hall
      lp = lp * 0.72 + white * 0.28;
      channelData[i] = lp * env;
    }
  }
  return impulse;
}

/**
 * Zero-asset generative ambient sound engine built on Web Audio API.
 * Produces warm, evolving gallery soundscapes and feeds a live AnalyserNode.
 */
export class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private busFilter: BiquadFilterNode | null = null;
  private lfoOsc: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private voiceBus: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  private preset: AmbientPresetId = "gallery-mist";
  private isPlaying = false;
  private chordIndex = 0;
  private timers: number[] = [];
  private activeNodes: AudioNode[] = [];
  private stopSuspendTimer: number | null = null;

  private ensureGraph(): AudioContext | null {
    if (typeof window === "undefined" || typeof window.AudioContext === "undefined") return null;
    if (this.ctx) return this.ctx;

    const ctx = new AudioContext();
    const voiceBus = ctx.createGain();
    voiceBus.gain.value = 1;

    const busFilter = ctx.createBiquadFilter();
    busFilter.type = "lowpass";
    busFilter.frequency.value = 640;
    busFilter.Q.value = 0.65;

    // Slow breathing LFO modulating the warm low-pass cutoff
    const lfoOsc = ctx.createOscillator();
    lfoOsc.type = "sine";
    lfoOsc.frequency.value = 0.055;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 170;
    lfoOsc.connect(lfoGain);
    lfoGain.connect(busFilter.frequency);
    lfoOsc.start();

    // Lush stereo gallery reverb
    const convolver = ctx.createConvolver();
    convolver.buffer = createReverbImpulse(ctx, 3.8, 2.5);

    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.34;
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.72;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.84;

    voiceBus.connect(busFilter);
    busFilter.connect(dryGain);
    busFilter.connect(convolver);
    convolver.connect(wetGain);
    dryGain.connect(masterGain);
    wetGain.connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    this.ctx = ctx;
    this.voiceBus = voiceBus;
    this.busFilter = busFilter;
    this.lfoOsc = lfoOsc;
    this.lfoGain = lfoGain;
    this.masterGain = masterGain;
    this.analyser = analyser;
    return ctx;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public getPreset(): AmbientPresetId {
    return this.preset;
  }

  public async start(targetVolume = 0.24): Promise<boolean> {
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain) return false;

    if (this.stopSuspendTimer !== null) {
      window.clearTimeout(this.stopSuspendTimer);
      this.stopSuspendTimer = null;
    }

    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }

    if (ctx.state !== "running") {
      return false;
    }

    this.isPlaying = true;
    this.clearScheduledVoices();
    this.configureFilterForPreset();
    this.startPresetLoop();
    this.setVolume(targetVolume, 1.8);
    return true;
  }

  public stop(): void {
    this.isPlaying = false;
    this.clearTimers();

    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(0, now + 0.9);

    if (this.stopSuspendTimer !== null) window.clearTimeout(this.stopSuspendTimer);
    this.stopSuspendTimer = window.setTimeout(() => {
      this.stopSuspendTimer = null;
      if (!this.isPlaying) {
        this.releaseActiveVoices();
        if (this.ctx && this.ctx.state === "running") {
          void this.ctx.suspend().catch(() => undefined);
        }
      }
    }, 980);
  }

  public setPreset(nextPreset: AmbientPresetId): void {
    if (this.preset === nextPreset) return;
    this.preset = nextPreset;
    if (!this.isPlaying || !this.ctx) return;

    this.clearScheduledVoices();
    this.configureFilterForPreset();
    this.startPresetLoop();
  }

  public setVolume(volume: number, durationSec = 1.0): void {
    if (!this.ctx || !this.masterGain || !this.isPlaying) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(0.6, volume));
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(clamped, now + Math.max(0.05, durationSec));
  }

  public playSparkChime(): void {
    if (!this.isPlaying || !this.ctx || !this.voiceBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const baseIdx = Math.floor(Math.random() * (KEYS_SCALE.length - 1));
    const notes = [
      { freq: KEYS_SCALE[baseIdx], delay: 0, peak: 0.085 },
      { freq: KEYS_SCALE[Math.min(KEYS_SCALE.length - 1, baseIdx + 2)], delay: 0.095, peak: 0.065 },
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(n.freq, now + n.delay);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now + n.delay);
      env.gain.linearRampToValueAtTime(n.peak, now + n.delay + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, now + n.delay + 1.55);

      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime((Math.random() - 0.5) * 0.4, now + n.delay);

      osc.connect(env);
      env.connect(panner);
      panner.connect(this.voiceBus);

      osc.start(now + n.delay);
      osc.stop(now + n.delay + 1.6);
      this.trackTransientNodes([osc, env, panner], 1850);
    }
  }

  public dispose(): void {
    this.isPlaying = false;
    this.clearTimers();
    if (this.stopSuspendTimer !== null) {
      window.clearTimeout(this.stopSuspendTimer);
      this.stopSuspendTimer = null;
    }
    this.releaseActiveVoices();
    try {
      this.lfoOsc?.stop();
    } catch {
      // Ignore if already stopped
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.masterGain = null;
    this.busFilter = null;
    this.lfoOsc = null;
    this.lfoGain = null;
    this.voiceBus = null;
    this.analyser = null;
  }

  private configureFilterForPreset(): void {
    if (!this.ctx || !this.busFilter || !this.lfoGain || !this.lfoOsc) return;
    const now = this.ctx.currentTime;
    if (this.preset === "gallery-mist") {
      this.busFilter.frequency.setTargetAtTime(640, now, 0.8);
      this.lfoGain.gain.setTargetAtTime(170, now, 0.8);
      this.lfoOsc.frequency.setTargetAtTime(0.055, now, 0.8);
    } else if (this.preset === "starlight") {
      this.busFilter.frequency.setTargetAtTime(2400, now, 0.8);
      this.lfoGain.gain.setTargetAtTime(420, now, 0.8);
      this.lfoOsc.frequency.setTargetAtTime(0.07, now, 0.8);
    } else if (this.preset === "quiet-keys") {
      this.busFilter.frequency.setTargetAtTime(980, now, 0.8);
      this.lfoGain.gain.setTargetAtTime(140, now, 0.8);
      this.lfoOsc.frequency.setTargetAtTime(0.04, now, 0.8);
    } else {
      this.busFilter.frequency.setTargetAtTime(380, now, 0.8);
      this.lfoGain.gain.setTargetAtTime(95, now, 0.8);
      this.lfoOsc.frequency.setTargetAtTime(0.032, now, 0.8);
    }
  }

  private startPresetLoop(): void {
    if (this.preset === "gallery-mist") {
      this.triggerMistChord();
      const id = window.setInterval(() => {
        if (this.isPlaying && this.preset === "gallery-mist") {
          this.triggerMistChord();
        }
      }, 11500);
      this.timers.push(id);
      return;
    }

    if (this.preset === "quiet-keys") {
      this.triggerMistChord(0.55);
      const padId = window.setInterval(() => {
        if (this.isPlaying && this.preset === "quiet-keys") {
          this.triggerMistChord(0.55);
        }
      }, 14000);
      this.timers.push(padId);

      const scheduleNextKey = () => {
        if (!this.isPlaying || this.preset !== "quiet-keys") return;
        this.triggerFeltKey();
        const delayMs = 2600 + Math.random() * 2800;
        const tid = window.setTimeout(scheduleNextKey, delayMs);
        this.timers.push(tid);
      };
      const firstKey = window.setTimeout(scheduleNextKey, 900);
      this.timers.push(firstKey);
      return;
    }

    if (this.preset === "starlight") {
      this.triggerMistChord(0.38);
      const padId = window.setInterval(() => {
        if (this.isPlaying && this.preset === "starlight") {
          this.triggerMistChord(0.38);
        }
      }, 12000);
      this.timers.push(padId);

      let patternIndex = 0;
      let noteIndex = 0;
      const scheduleNextNote = () => {
        if (!this.isPlaying || this.preset !== "starlight") return;
        const pattern = STAR_PATTERNS[patternIndex % STAR_PATTERNS.length];
        this.triggerMusicBoxNote(pattern[noteIndex % pattern.length]);
        noteIndex += 1;
        let delayMs = 520;
        if (noteIndex >= pattern.length) {
          noteIndex = 0;
          patternIndex += 1;
          delayMs = 1900;
        }
        const tid = window.setTimeout(scheduleNextNote, delayMs + Math.random() * 80);
        this.timers.push(tid);
      };
      const first = window.setTimeout(scheduleNextNote, 700);
      this.timers.push(first);
      return;
    }

    // deep-horizon
    this.startDeepHorizonDrone();
  }

  private triggerMusicBoxNote(freq: number): void {
    if (!this.ctx || !this.voiceBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    const bell = ctx.createOscillator();
    bell.type = "sine";
    bell.frequency.setValueAtTime(freq * 3.01, now);

    const bellGain = ctx.createGain();
    bellGain.gain.setValueAtTime(0.22, now);
    bellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

    const env = ctx.createGain();
    const peak = 0.05 + Math.random() * 0.018;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime((Math.random() - 0.5) * 0.7, now);

    osc.connect(env);
    bell.connect(bellGain);
    bellGain.connect(env);
    env.connect(panner);
    panner.connect(this.voiceBus);

    osc.start(now);
    bell.start(now);
    osc.stop(now + 2.7);
    bell.stop(now + 0.6);

    this.trackTransientNodes([osc, bell, bellGain, env, panner], 2900);
  }

  private triggerMistChord(levelScale = 1): void {
    if (!this.ctx || !this.voiceBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = MIST_CHORDS[this.chordIndex % MIST_CHORDS.length];
    this.chordIndex = (this.chordIndex + 1) % MIST_CHORDS.length;

    const attack = 3.8;
    const sustain = 6.2;
    const release = 5.5;
    const total = attack + sustain + release;

    chord.forEach((freq, idx) => {
      if (!this.voiceBus) return;
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = idx === 0 ? "sine" : "triangle";
      oscB.type = "sine";
      oscA.frequency.setValueAtTime(freq, now);
      oscB.frequency.setValueAtTime(freq * 1.0028, now); // gentle stereo chorus detune

      const env = ctx.createGain();
      const peak = (idx === 0 ? 0.11 : 0.055) * levelScale;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + attack);
      env.gain.setValueAtTime(peak, now + attack + sustain);
      env.gain.linearRampToValueAtTime(0.0001, now + total);

      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(((idx % 2 === 0 ? -1 : 1) * 0.28) * ((idx + 1) / chord.length), now);

      oscA.connect(env);
      oscB.connect(env);
      env.connect(panner);
      panner.connect(this.voiceBus);

      oscA.start(now);
      oscB.start(now);
      oscA.stop(now + total + 0.1);
      oscB.stop(now + total + 0.1);

      this.trackTransientNodes([oscA, oscB, env, panner], total * 1000 + 250);
    });
  }

  private triggerFeltKey(): void {
    if (!this.ctx || !this.voiceBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const baseFreq = KEYS_SCALE[Math.floor(Math.random() * KEYS_SCALE.length)];

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(baseFreq, now);

    const harmonic = ctx.createOscillator();
    harmonic.type = "triangle";
    harmonic.frequency.setValueAtTime(baseFreq * 2, now);

    const harmonicGain = ctx.createGain();
    harmonicGain.gain.setValueAtTime(0.18, now);
    harmonicGain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

    const env = ctx.createGain();
    const peak = 0.085 + Math.random() * 0.04;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.028);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 4.4);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime((Math.random() - 0.5) * 0.55, now);

    osc.connect(env);
    harmonic.connect(harmonicGain);
    harmonicGain.connect(env);
    env.connect(panner);
    panner.connect(this.voiceBus);

    osc.start(now);
    harmonic.start(now);
    osc.stop(now + 4.5);
    harmonic.stop(now + 4.5);

    this.trackTransientNodes([osc, harmonic, harmonicGain, env, panner], 4700);
  }

  private startDeepHorizonDrone(): void {
    if (!this.ctx || !this.voiceBus) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    HORIZON_NOTES.forEach((freq, idx) => {
      if (!this.voiceBus) return;
      const osc = ctx.createOscillator();
      osc.type = idx < 2 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime((idx - 2) * 3.5, now);

      const gain = ctx.createGain();
      const target = idx === 0 ? 0.16 : idx === 1 ? 0.1 : 0.045;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(target, now + 3.2);

      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime((idx - 2) * 0.18, now);

      osc.connect(gain);
      gain.connect(panner);
      panner.connect(this.voiceBus);
      osc.start(now);

      this.activeNodes.push(osc, gain, panner);
    });
  }

  private trackTransientNodes(nodes: AudioNode[], cleanupMs: number): void {
    this.activeNodes.push(...nodes);
    const tid = window.setTimeout(() => {
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // Ignore already-disconnected nodes
        }
        const i = this.activeNodes.indexOf(n);
        if (i !== -1) this.activeNodes.splice(i, 1);
      }
    }, cleanupMs);
    this.timers.push(tid);
  }

  private clearTimers(): void {
    for (const id of this.timers) {
      window.clearInterval(id);
      window.clearTimeout(id);
    }
    this.timers = [];
  }

  private releaseActiveVoices(): void {
    for (const node of this.activeNodes) {
      if (node instanceof OscillatorNode) {
        try {
          node.stop();
        } catch {
          // Ignore already-stopped oscillators
        }
      }
      try {
        node.disconnect();
      } catch {
        // Ignore already-disconnected nodes
      }
    }
    this.activeNodes = [];
  }

  private clearScheduledVoices(): void {
    this.clearTimers();
    this.releaseActiveVoices();
  }
}
