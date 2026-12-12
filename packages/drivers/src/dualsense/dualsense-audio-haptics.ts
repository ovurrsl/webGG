/**
 * Progressive Tier-2 Web Audio 4-Channel Voice-Coil HD Haptics Engine for USB DualSense.
 *
 * Channel mapping on the DualSense USB Composite Audio device (48 kHz, 4 channels):
 *   Ch 0 -> Built-in Speaker / Headphone Left
 *   Ch 1 -> Built-in Speaker / Headphone Right
 *   Ch 2 -> Left Voice-Coil Actuator (HD Haptics)
 *   Ch 3 -> Right Voice-Coil Actuator (HD Haptics)
 *
 * Microphone VU meter test is opt-in ONLY (`Permissions-Policy: microphone=(self)`).
 */

export interface AudioOutputSinkCandidate {
  readonly deviceId: string;
  readonly label: string;
}

export type DualSenseHapticTexture = "heartbeat" | "recoil" | "engine" | "rain" | "sweep";

export interface DualSenseAudioToHapticsConfig {
  readonly cutoffHz: number;
  readonly bassBoostDb: number;
  readonly gain: number;
  readonly stereoSplit: boolean;
  readonly monitorSpeakers: boolean;
}

export const DEFAULT_AUDIO_TO_HAPTICS_CONFIG: DualSenseAudioToHapticsConfig = {
  cutoffHz: 240,
  bassBoostDb: 6,
  gain: 1.4,
  stereoSplit: true,
  monitorSpeakers: true,
};

export interface DualSenseAudioSpectrumBands {
  readonly bass: number;
  readonly mid: number;
  readonly treble: number;
  readonly rms: number;
}

export interface DualSenseAudioHapticsStatus {
  readonly supported: boolean;
  readonly sinkSelectionSupported: boolean;
  readonly micSupported: boolean;
  readonly micActive: boolean;
  readonly audioToHapticsSupported: boolean;
  readonly audioToHapticsActive: boolean;
  readonly micRecording: boolean;
  readonly micPlaying: boolean;
  readonly activeSinkLabel: string | null;
  readonly reason: string | null;
}

interface SinkCapableAudioContext extends AudioContext {
  setSinkId?(sinkId: string): Promise<void>;
}

interface SelectAudioOutputMediaDevices extends MediaDevices {
  selectAudioOutput?: (options?: { deviceId?: string }) => Promise<MediaDeviceInfo>;
}

export function detectDualSenseAudioCapabilities(): {
  readonly webAudioSupported: boolean;
  readonly sinkSelectionSupported: boolean;
  readonly micSupported: boolean;
  readonly audioToHapticsSupported: boolean;
} {
  const webAudioSupported =
    typeof window !== "undefined" && typeof window.AudioContext === "function";
  const proto = webAudioSupported
    ? (window.AudioContext.prototype as unknown as { setSinkId?: unknown })
    : null;
  const sinkSelectionSupported =
    webAudioSupported &&
    proto !== null &&
    typeof proto.setSinkId === "function" &&
    typeof navigator !== "undefined" &&
    typeof (navigator.mediaDevices as SelectAudioOutputMediaDevices | undefined)
      ?.selectAudioOutput === "function";
  const micSupported =
    webAudioSupported &&
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function";
  const audioToHapticsSupported =
    webAudioSupported &&
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getDisplayMedia === "function";
  return { webAudioSupported, sinkSelectionSupported, micSupported, audioToHapticsSupported };
}

export class DualSenseAudioHapticsEngine {
  private ctx: SinkCapableAudioContext | null = null;
  private activeSink: AudioOutputSinkCandidate | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micGain: GainNode | null = null;
  private micTimer: ReturnType<typeof setInterval> | null = null;
  private micRecording = false;
  private micPlaying = false;
  private a2hStream: MediaStream | null = null;
  private a2hSource: MediaStreamAudioSourceNode | null = null;
  private a2hSplitter: ChannelSplitterNode | null = null;
  private a2hLowpassL: BiquadFilterNode | null = null;
  private a2hLowpassR: BiquadFilterNode | null = null;
  private a2hShelfL: BiquadFilterNode | null = null;
  private a2hShelfR: BiquadFilterNode | null = null;
  private a2hCompressorL: DynamicsCompressorNode | null = null;
  private a2hCompressorR: DynamicsCompressorNode | null = null;
  private a2hGainL: GainNode | null = null;
  private a2hGainR: GainNode | null = null;
  private a2hMonitorGainL: GainNode | null = null;
  private a2hMonitorGainR: GainNode | null = null;
  private a2hMerger: ChannelMergerNode | null = null;
  private a2hAnalyser: AnalyserNode | null = null;
  private a2hTimer: ReturnType<typeof setInterval> | null = null;

  getStatus(): DualSenseAudioHapticsStatus {
    const caps = detectDualSenseAudioCapabilities();
    if (!caps.webAudioSupported) {
      return {
        supported: false,
        sinkSelectionSupported: false,
        micSupported: false,
        micActive: false,
        audioToHapticsSupported: false,
        audioToHapticsActive: false,
        micRecording: false,
        micPlaying: false,
        activeSinkLabel: null,
        reason: "Web Audio API unavailable in this environment.",
      };
    }
    return {
      supported: true,
      sinkSelectionSupported: caps.sinkSelectionSupported,
      micSupported: caps.micSupported,
      micActive: this.micStream !== null,
      audioToHapticsSupported: caps.audioToHapticsSupported,
      audioToHapticsActive: this.a2hStream !== null,
      micRecording: this.micRecording,
      micPlaying: this.micPlaying,
      activeSinkLabel: this.activeSink?.label ?? null,
      reason: caps.sinkSelectionSupported
        ? null
        : "Browser lacks AudioContext.setSinkId / selectAudioOutput; falling back to default audio device.",
    };
  }

  async selectDualSenseAudioSink(): Promise<AudioOutputSinkCandidate | null> {
    const caps = detectDualSenseAudioCapabilities();
    if (!caps.sinkSelectionSupported) {
      return null;
    }
    const md = navigator.mediaDevices as SelectAudioOutputMediaDevices;
    if (!md.selectAudioOutput) {
      return null;
    }
    const chosen = await md.selectAudioOutput();
    const candidate: AudioOutputSinkCandidate = {
      deviceId: chosen.deviceId,
      label: chosen.label || "DualSense Wireless Controller Audio",
    };
    this.activeSink = candidate;
    if (this.ctx?.setSinkId) {
      await this.ctx.setSinkId(candidate.deviceId);
    }
    return candidate;
  }

  private async ensureContext(): Promise<SinkCapableAudioContext> {
    const caps = detectDualSenseAudioCapabilities();
    if (!caps.webAudioSupported) {
      throw new Error("Web Audio API is not supported.");
    }
    if (!this.ctx) {
      const ctx = new window.AudioContext({ sampleRate: 48000 }) as SinkCapableAudioContext;
      this.ctx = ctx;
      if (this.activeSink && ctx.setSinkId) {
        await ctx.setSinkId(this.activeSink.deviceId);
      }
    }
    if (this.ctx.state === "suspended") {
      await this.ctx.resume();
    }
    return this.ctx;
  }

  /**
   * Plays a low-frequency sinusoidal haptic pulse cleanly on Left (Ch 2) and/or Right (Ch 3)
   * voice-coil channels using 4-channel ChannelMergerNode.
   */
  async pulseVoiceCoils(options: {
    readonly leftGain: number;
    readonly rightGain: number;
    readonly frequencyHz?: number;
    readonly durationMs?: number;
  }): Promise<void> {
    const ctx = await this.ensureContext();
    const freq = Math.max(25, Math.min(350, options.frequencyHz ?? 140));
    const durationSec = Math.max(0.04, Math.min(1.5, (options.durationMs ?? 240) / 1000));
    const now = ctx.currentTime;

    const maxChannels = Math.min(4, Math.max(ctx.destination.maxChannelCount || 2, 2));
    if (maxChannels >= 4 && ctx.destination.channelCount < 4) {
      try {
        ctx.destination.channelCount = 4;
        ctx.destination.channelInterpretation = "discrete";
      } catch {
        // Browsers on virtual 2ch endpoints keep 2ch safely without crashing
      }
    }

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    const leftGainNode = ctx.createGain();
    const rightGainNode = ctx.createGain();
    const lAmp = Math.max(0, Math.min(1, options.leftGain));
    const rAmp = Math.max(0, Math.min(1, options.rightGain));

    leftGainNode.gain.setValueAtTime(0.0001, now);
    leftGainNode.gain.exponentialRampToValueAtTime(Math.max(0.0001, lAmp), now + 0.015);
    leftGainNode.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    rightGainNode.gain.setValueAtTime(0.0001, now);
    rightGainNode.gain.exponentialRampToValueAtTime(Math.max(0.0001, rAmp), now + 0.015);
    rightGainNode.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    const merger = ctx.createChannelMerger(maxChannels >= 4 ? 4 : 2);
    osc.connect(leftGainNode);
    osc.connect(rightGainNode);

    if (maxChannels >= 4) {
      // Discrete Ch 2 (left voice coil) and Ch 3 (right voice coil)
      leftGainNode.connect(merger, 0, 2);
      rightGainNode.connect(merger, 0, 3);
    } else {
      leftGainNode.connect(merger, 0, 0);
      rightGainNode.connect(merger, 0, 1);
    }

    merger.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  /**
   * Plays an audible tone on Ch 0/1 (Built-in DualSense Speaker / 3.5mm Headphone).
   */
  async playSpeakerTestChime(): Promise<void> {
    const ctx = await this.ensureContext();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.setValueAtTime(659.25, now + 0.12);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    const merger = ctx.createChannelMerger(2);
    osc.connect(gain);
    gain.connect(merger, 0, 0);
    gain.connect(merger, 0, 1);
    merger.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.3);
  }

  /**
   * Plays a shaped dual voice-coil texture (heartbeat, recoil, engine, rain, sweep)
   * across Ch 2 & Ch 3 (with graceful 2ch fallback).
   */
  async playHapticTexture(
    texture: DualSenseHapticTexture,
    options?: { readonly intensity?: number; readonly frequencyHz?: number },
  ): Promise<void> {
    const ctx = await this.ensureContext();
    const now = ctx.currentTime;
    const amp = Math.max(0.05, Math.min(1, options?.intensity ?? 0.7));
    const baseFreq = Math.max(25, Math.min(300, options?.frequencyHz ?? 120));

    const maxChannels = Math.min(4, Math.max(ctx.destination.maxChannelCount || 2, 2));
    if (maxChannels >= 4 && ctx.destination.channelCount < 4) {
      try {
        ctx.destination.channelCount = 4;
        ctx.destination.channelInterpretation = "discrete";
      } catch {
        // Safe 2ch fallback
      }
    }

    const durationSec = texture === "sweep" ? 0.9 : texture === "rain" ? 0.65 : 0.45;
    const bufferLen = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, bufferLen, ctx.sampleRate);
    const chL = buffer.getChannelData(0);
    const chR = buffer.getChannelData(1);

    for (let i = 0; i < bufferLen; i++) {
      const t = i / ctx.sampleRate;
      if (texture === "heartbeat") {
        const lub = Math.exp(-(((t - 0.08) / 0.035) ** 2)) * Math.sin(2 * Math.PI * 58 * t);
        const dub = Math.exp(-(((t - 0.24) / 0.03) ** 2)) * Math.sin(2 * Math.PI * 72 * t) * 0.85;
        chL[i] = (lub + dub) * amp;
        chR[i] = (lub * 0.9 + dub) * amp;
      } else if (texture === "recoil") {
        const kick = Math.exp(-t * 14) * Math.sin(2 * Math.PI * (180 - 95 * t) * t);
        chL[i] = kick * amp * 0.7;
        chR[i] = kick * amp;
      } else if (texture === "engine") {
        const rev =
          0.65 * Math.sin(2 * Math.PI * baseFreq * t) +
          0.35 * Math.sin(2 * Math.PI * baseFreq * 2 * t);
        const env = Math.min(1, t / 0.04) * Math.min(1, (durationSec - t) / 0.05);
        chL[i] = rev * env * amp;
        chR[i] = Math.sin(2 * Math.PI * (baseFreq + 4) * t) * env * amp;
      } else if (texture === "rain") {
        const p0 = Math.exp(-(((t - 0.1) / 0.02) ** 2)) * Math.sin(2 * Math.PI * 190 * t);
        const p1 = Math.exp(-(((t - 0.28) / 0.02) ** 2)) * Math.sin(2 * Math.PI * 220 * t);
        const p2 = Math.exp(-(((t - 0.46) / 0.025) ** 2)) * Math.sin(2 * Math.PI * 165 * t);
        chL[i] = (p0 + p2) * amp;
        chR[i] = (p1 + p2 * 0.5) * amp;
      } else {
        const f = 45 + (195 * t) / durationSec;
        const env = Math.min(1, t / 0.03) * Math.min(1, (durationSec - t) / 0.04);
        const wave = Math.sin(2 * Math.PI * f * t) * env * amp;
        chL[i] = wave;
        chR[i] = wave;
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const splitter = ctx.createChannelSplitter(2);
    const merger = ctx.createChannelMerger(maxChannels >= 4 ? 4 : 2);
    src.connect(splitter);
    if (maxChannels >= 4) {
      splitter.connect(merger, 0, 2);
      splitter.connect(merger, 1, 3);
    } else {
      splitter.connect(merger, 0, 0);
      splitter.connect(merger, 1, 1);
    }
    merger.connect(ctx.destination);
    src.start(now);
  }

  /**
   * Opt-in DualSense built-in microphone test (invoked ONLY on explicit user action).
   */
  async startMicTest(onLevel: (percent: number) => void, loopback = false): Promise<void> {
    const caps = detectDualSenseAudioCapabilities();
    if (!caps.micSupported) {
      throw new Error("Microphone capture API is not available in this browser.");
    }
    this.stopMicTest();
    const ctx = await this.ensureContext();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);

    let gain: GainNode | null = null;
    if (loopback) {
      gain = ctx.createGain();
      gain.gain.value = 0.35;
      source.connect(gain);
      gain.connect(ctx.destination);
    }

    this.micStream = stream;
    this.micSource = source;
    this.micGain = gain;

    const samples = new Uint8Array(analyser.fftSize);
    this.micTimer = setInterval(() => {
      analyser.getByteTimeDomainData(samples);
      let sumSq = 0;
      for (let i = 0; i < samples.length; i++) {
        const v = ((samples[i] ?? 128) - 128) / 128;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / samples.length);
      onLevel(Math.min(100, Math.round(rms * 280)));
    }, 50);
  }

  stopMicTest(): void {
    if (this.micTimer !== null) {
      clearInterval(this.micTimer);
      this.micTimer = null;
    }
    if (this.micGain) {
      this.micGain.disconnect();
      this.micGain = null;
    }
    if (this.micSource) {
      this.micSource.disconnect();
      this.micSource = null;
    }
    if (this.micStream) {
      for (const track of this.micStream.getTracks()) {
        track.stop();
      }
      this.micStream = null;
    }
  }

  async recordAndPlayMicSample(
    durationMs = 3000,
    onStateChange?: (status: DualSenseAudioHapticsStatus) => void,
  ): Promise<void> {
    const caps = detectDualSenseAudioCapabilities();
    if (!caps.micSupported) {
      throw new Error("Microphone capture API is not available in this browser.");
    }
    if (typeof window === "undefined" || typeof window.MediaRecorder !== "function") {
      throw new Error("MediaRecorder API is not supported in this browser.");
    }
    this.stopMicTest();
    const ctx = await this.ensureContext();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    this.micRecording = true;
    onStateChange?.(this.getStatus());
    const chunks: BlobPart[] = [];
    try {
      const recorder = new window.MediaRecorder(stream);
      await new Promise<void>((resolve, reject) => {
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onerror = () => reject(new Error("Microphone recording failed."));
        recorder.onstop = () => resolve();
        recorder.start();
        setTimeout(
          () => {
            if (recorder.state === "recording") recorder.stop();
          },
          Math.max(800, Math.min(6000, durationMs)),
        );
      });
    } finally {
      this.micRecording = false;
      for (const track of stream.getTracks()) {
        track.stop();
      }
      onStateChange?.(this.getStatus());
    }

    if (chunks.length === 0) return;
    const blob = new Blob(chunks);
    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);

    this.micPlaying = true;
    onStateChange?.(this.getStatus());
    try {
      await new Promise<void>((resolve) => {
        const src = ctx.createBufferSource();
        src.buffer = audioBuffer;
        const merger = ctx.createChannelMerger(2);
        src.connect(merger, 0, 0);
        src.connect(merger, Math.min(1, audioBuffer.numberOfChannels - 1), 1);
        merger.connect(ctx.destination);
        src.onended = () => {
          resolve();
        };
        src.start();
      });
    } finally {
      this.micPlaying = false;
      onStateChange?.(this.getStatus());
    }
  }

  async startAudioToHaptics(
    config: DualSenseAudioToHapticsConfig,
    onSpectrum: (bands: DualSenseAudioSpectrumBands) => void,
    onEnded?: () => void,
  ): Promise<void> {
    const caps = detectDualSenseAudioCapabilities();
    if (!caps.audioToHapticsSupported) {
      throw new Error("getDisplayMedia audio capture is not supported in this browser.");
    }
    this.stopAudioToHaptics();
    const ctx = await this.ensureContext();

    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    if (stream.getAudioTracks().length === 0) {
      for (const t of stream.getTracks()) t.stop();
      throw new Error("Shared tab/screen did not expose an audio track.");
    }

    const maxChannels = Math.min(4, Math.max(ctx.destination.maxChannelCount || 2, 2));
    if (maxChannels >= 4 && ctx.destination.channelCount < 4) {
      try {
        ctx.destination.channelCount = 4;
        ctx.destination.channelInterpretation = "discrete";
      } catch {
        // Graceful 2ch fallback
      }
    }

    const source = ctx.createMediaStreamSource(stream);
    const splitter = ctx.createChannelSplitter(2);
    const lowpassL = ctx.createBiquadFilter();
    const lowpassR = ctx.createBiquadFilter();
    lowpassL.type = "lowpass";
    lowpassR.type = "lowpass";
    lowpassL.frequency.value = config.cutoffHz;
    lowpassR.frequency.value = config.cutoffHz;

    const shelfL = ctx.createBiquadFilter();
    const shelfR = ctx.createBiquadFilter();
    shelfL.type = "lowshelf";
    shelfR.type = "lowshelf";
    shelfL.frequency.value = 110;
    shelfR.frequency.value = 110;
    shelfL.gain.value = config.bassBoostDb;
    shelfR.gain.value = config.bassBoostDb;

    const compressorL = ctx.createDynamicsCompressor();
    const compressorR = ctx.createDynamicsCompressor();
    const clampedGain = Math.max(0.1, Math.min(4, config.gain));
    const hapticGainL = ctx.createGain();
    const hapticGainR = ctx.createGain();
    hapticGainL.gain.value = clampedGain;
    hapticGainR.gain.value = clampedGain;

    const monitorGainL = ctx.createGain();
    const monitorGainR = ctx.createGain();
    const monitorLevel = config.monitorSpeakers ? 0.85 : 0;
    monitorGainL.gain.value = monitorLevel;
    monitorGainR.gain.value = monitorLevel;

    const merger = ctx.createChannelMerger(maxChannels >= 4 ? 4 : 2);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;

    source.connect(analyser);
    source.connect(splitter);
    splitter.connect(lowpassL, 0);
    splitter.connect(lowpassR, config.stereoSplit ? 1 : 0);
    lowpassL.connect(shelfL);
    lowpassR.connect(shelfR);
    shelfL.connect(compressorL);
    shelfR.connect(compressorR);
    compressorL.connect(hapticGainL);
    compressorR.connect(hapticGainR);

    if (maxChannels >= 4) {
      hapticGainL.connect(merger, 0, 2);
      hapticGainR.connect(merger, 0, 3);
      splitter.connect(monitorGainL, 0);
      splitter.connect(monitorGainR, 1);
      monitorGainL.connect(merger, 0, 0);
      monitorGainR.connect(merger, 0, 1);
    } else {
      hapticGainL.connect(merger, 0, 0);
      hapticGainR.connect(merger, 0, 1);
    }
    merger.connect(ctx.destination);

    this.a2hStream = stream;
    this.a2hSource = source;
    this.a2hSplitter = splitter;
    this.a2hLowpassL = lowpassL;
    this.a2hLowpassR = lowpassR;
    this.a2hShelfL = shelfL;
    this.a2hShelfR = shelfR;
    this.a2hCompressorL = compressorL;
    this.a2hCompressorR = compressorR;
    this.a2hGainL = hapticGainL;
    this.a2hGainR = hapticGainR;
    this.a2hMonitorGainL = monitorGainL;
    this.a2hMonitorGainR = monitorGainR;
    this.a2hMerger = merger;
    this.a2hAnalyser = analyser;

    let endedNotified = false;
    for (const track of stream.getTracks()) {
      track.onended = () => {
        if (endedNotified) return;
        endedNotified = true;
        this.stopAudioToHaptics();
        onSpectrum({ bass: 0, mid: 0, treble: 0, rms: 0 });
        onEnded?.();
      };
    }

    const freqData = new Uint8Array(analyser.frequencyBinCount);
    this.a2hTimer = setInterval(() => {
      analyser.getByteFrequencyData(freqData);
      const binAvg = (from: number, to: number): number => {
        let sum = 0;
        const count = Math.max(1, to - from);
        for (let i = from; i < to && i < freqData.length; i++) {
          sum += (freqData[i] ?? 0) / 255;
        }
        return Number(Math.min(1, sum / count).toFixed(3));
      };
      const bass = binAvg(0, 6);
      const mid = binAvg(6, 28);
      const treble = binAvg(28, 80);
      onSpectrum({
        bass,
        mid,
        treble,
        rms: Number((bass * 0.5 + mid * 0.35 + treble * 0.15).toFixed(3)),
      });
    }, 45);
  }

  updateAudioToHapticsConfig(patch: Partial<DualSenseAudioToHapticsConfig>): void {
    if (patch.cutoffHz !== undefined) {
      if (this.a2hLowpassL) this.a2hLowpassL.frequency.value = patch.cutoffHz;
      if (this.a2hLowpassR) this.a2hLowpassR.frequency.value = patch.cutoffHz;
    }
    if (patch.bassBoostDb !== undefined) {
      if (this.a2hShelfL) this.a2hShelfL.gain.value = patch.bassBoostDb;
      if (this.a2hShelfR) this.a2hShelfR.gain.value = patch.bassBoostDb;
    }
    if (patch.gain !== undefined) {
      const nextGain = Math.max(0.1, Math.min(4, patch.gain));
      if (this.a2hGainL) this.a2hGainL.gain.value = nextGain;
      if (this.a2hGainR) this.a2hGainR.gain.value = nextGain;
    }
    if (patch.monitorSpeakers !== undefined) {
      const nextMonitor = patch.monitorSpeakers ? 0.85 : 0;
      if (this.a2hMonitorGainL) this.a2hMonitorGainL.gain.value = nextMonitor;
      if (this.a2hMonitorGainR) this.a2hMonitorGainR.gain.value = nextMonitor;
    }
    if (
      patch.stereoSplit !== undefined &&
      this.a2hSplitter &&
      this.a2hLowpassL &&
      this.a2hLowpassR
    ) {
      this.a2hSplitter.disconnect();
      this.a2hSplitter.connect(this.a2hLowpassL, 0);
      this.a2hSplitter.connect(this.a2hLowpassR, patch.stereoSplit ? 1 : 0);
      if (this.a2hMonitorGainL && this.a2hMonitorGainR) {
        this.a2hSplitter.connect(this.a2hMonitorGainL, 0);
        this.a2hSplitter.connect(this.a2hMonitorGainR, 1);
      }
    }
  }

  stopAudioToHaptics(): void {
    if (this.a2hTimer !== null) {
      clearInterval(this.a2hTimer);
      this.a2hTimer = null;
    }
    this.a2hSource?.disconnect();
    this.a2hSplitter?.disconnect();
    this.a2hLowpassL?.disconnect();
    this.a2hLowpassR?.disconnect();
    this.a2hShelfL?.disconnect();
    this.a2hShelfR?.disconnect();
    this.a2hCompressorL?.disconnect();
    this.a2hCompressorR?.disconnect();
    this.a2hGainL?.disconnect();
    this.a2hGainR?.disconnect();
    this.a2hMonitorGainL?.disconnect();
    this.a2hMonitorGainR?.disconnect();
    this.a2hMerger?.disconnect();
    this.a2hAnalyser?.disconnect();
    this.a2hSource = null;
    this.a2hSplitter = null;
    this.a2hLowpassL = null;
    this.a2hLowpassR = null;
    this.a2hShelfL = null;
    this.a2hShelfR = null;
    this.a2hCompressorL = null;
    this.a2hCompressorR = null;
    this.a2hGainL = null;
    this.a2hGainR = null;
    this.a2hMonitorGainL = null;
    this.a2hMonitorGainR = null;
    this.a2hMerger = null;
    this.a2hAnalyser = null;
    if (this.a2hStream) {
      for (const track of this.a2hStream.getTracks()) {
        track.stop();
      }
      this.a2hStream = null;
    }
  }

  async dispose(): Promise<void> {
    this.stopMicTest();
    this.stopAudioToHaptics();
    if (this.ctx) {
      await this.ctx.close();
      this.ctx = null;
    }
  }
}
