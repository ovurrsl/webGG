import {
  type ClearCastDenoiserResult,
  type OnnxInferenceOptions,
  runClearCastDenoiserFrame,
} from "../onnx/ort-session.js";

export interface WebAudioSonarBand {
  frequencyHz: number;
  gainDb: number;
  q?: number;
}

export interface WebAudioSonarConfig {
  bands?: readonly WebAudioSonarBand[];
  bassBoostDb?: number;
  trebleBoostDb?: number;
  spatialPan?: number;
  spatialDelayMs?: number;
  compressorThresholdDb?: number;
  sinkId?: string;
}

const DEFAULT_10_BAND_FREQUENCIES = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

interface AudioContextWithSinkId extends AudioContext {
  setSinkId?: (sinkId: string) => Promise<void>;
}

/**
 * Browser WebAudio Sonar DSP graph:
 * Source -> LowShelf -> 10-band Peaking EQ -> HighShelf -> DynamicsCompressor
 *        -> Spatial Delay + StereoPanner -> AnalyserNode -> Destination
 * Plus ONNX ClearCast denoiser frame processing and 5s A/B mic recorder.
 */
export class WebAudioSonarEngine {
  private ctx: AudioContextWithSinkId | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private lowShelf: BiquadFilterNode | null = null;
  private peakingBands: BiquadFilterNode[] = [];
  private highShelf: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private spatialDelay: DelayNode | null = null;
  private panner: StereoPannerNode | null = null;
  private analyser: AnalyserNode | null = null;
  private ownedCaptureStream: MediaStream | null = null;
  private activeSourceLabel: string | null = null;
  private running = false;

  isRunning(): boolean {
    return this.running;
  }

  getActiveSourceLabel(): string | null {
    return this.activeSourceLabel;
  }

  /**
   * Pure-browser system/tab audio capture via getDisplayMedia({ audio: { systemAudio: "include" } }).
   * Immediately stops the video track so zero video overhead runs, routing captured audio directly
   * through the 10-band EQ, Spatial HRTF, Smart Volume, and selected setSinkId physical output.
   */
  async startSystemAudioCapture(
    config?: WebAudioSonarConfig,
    onEnded?: () => void,
  ): Promise<{ readonly label: string }> {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getDisplayMedia !== "function"
    ) {
      throw new Error("System/tab audio capture (getDisplayMedia) is unavailable in this browser.");
    }
    const rawStream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: { systemAudio: "include" } as MediaTrackConstraints,
    });
    for (const vTrack of rawStream.getVideoTracks()) {
      vTrack.stop();
    }
    const audioTracks = rawStream.getAudioTracks();
    if (audioTracks.length === 0) {
      throw new Error(
        "No audio track was shared. Enable 'Share system/tab audio' in the browser picker.",
      );
    }
    const audioOnlyStream = new MediaStream(audioTracks);
    const label = audioTracks[0]?.label || "System / Tab Audio";
    this.ownedCaptureStream = audioOnlyStream;
    try {
      await this.start(audioOnlyStream, config);
    } catch (err) {
      for (const track of audioOnlyStream.getTracks()) {
        track.stop();
      }
      this.ownedCaptureStream = null;
      throw err;
    }
    this.activeSourceLabel = label;
    const primaryTrack = audioTracks[0];
    if (primaryTrack) {
      primaryTrack.onended = () => {
        void this.stop().finally(() => onEnded?.());
      };
    }
    return { label };
  }

  async start(sourceStream?: MediaStream, config?: WebAudioSonarConfig): Promise<void> {
    if (typeof AudioContext === "undefined") {
      throw new Error("AudioContext is not available in this environment");
    }
    if (this.ctx) {
      await this.stop();
    }

    const ctx = new AudioContext() as AudioContextWithSinkId;
    this.ctx = ctx;

    this.lowShelf = ctx.createBiquadFilter();
    this.lowShelf.type = "lowshelf";
    this.lowShelf.frequency.value = 100;

    this.peakingBands = DEFAULT_10_BAND_FREQUENCIES.map((freq) => {
      const node = ctx.createBiquadFilter();
      node.type = "peaking";
      node.frequency.value = freq;
      node.Q.value = 1.4;
      node.gain.value = 0;
      return node;
    });

    this.highShelf = ctx.createBiquadFilter();
    this.highShelf.type = "highshelf";
    this.highShelf.frequency.value = 8000;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = config?.compressorThresholdDb ?? -18;

    this.spatialDelay = ctx.createDelay(0.1);
    this.spatialDelay.delayTime.value = (config?.spatialDelayMs ?? 0) / 1000;

    this.panner = ctx.createStereoPanner();
    this.panner.pan.value = config?.spatialPan ?? 0;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 128;

    // Wire DSP chain
    let cursor: AudioNode = this.lowShelf;
    for (const band of this.peakingBands) {
      cursor.connect(band);
      cursor = band;
    }
    cursor.connect(this.highShelf);
    this.highShelf.connect(this.compressor);
    this.compressor.connect(this.spatialDelay);
    this.spatialDelay.connect(this.panner);
    this.panner.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // Upgrade to dedicated audio-render-thread AudioWorklet DSP when available (strict 'self' CSP)
    if (ctx.audioWorklet && typeof AudioWorkletNode !== "undefined") {
      const analyserNode = this.analyser;
      void ctx.audioWorklet
        .addModule("/worklets/sonar-dsp-processor.js")
        .then(() => {
          if (this.ctx !== ctx || !analyserNode) return;
          const workletNode = new AudioWorkletNode(ctx, "sonar-dsp-processor");
          analyserNode.disconnect();
          analyserNode.connect(workletNode);
          workletNode.connect(ctx.destination);
        })
        .catch(() => {
          // Keep direct analyser -> destination fallback
        });
    }

    if (sourceStream) {
      this.sourceNode = ctx.createMediaStreamSource(sourceStream);
      this.sourceNode.connect(this.lowShelf);
    }

    if (config) {
      this.applyConfig(config);
    }
    if (config?.sinkId) {
      await this.setSinkId(config.sinkId);
    }

    this.running = true;
  }

  applyConfig(config: WebAudioSonarConfig): void {
    if (this.lowShelf && typeof config.bassBoostDb === "number") {
      this.lowShelf.gain.value = config.bassBoostDb;
    }
    if (this.highShelf && typeof config.trebleBoostDb === "number") {
      this.highShelf.gain.value = config.trebleBoostDb;
    }
    if (config.bands) {
      for (let i = 0; i < Math.min(config.bands.length, this.peakingBands.length); i++) {
        const band = config.bands[i];
        const node = this.peakingBands[i];
        if (!band || !node) continue;
        node.frequency.value = band.frequencyHz;
        node.gain.value = band.gainDb;
        if (typeof band.q === "number") {
          node.Q.value = band.q;
        }
      }
    }
    if (this.compressor && typeof config.compressorThresholdDb === "number") {
      this.compressor.threshold.value = config.compressorThresholdDb;
    }
    if (this.spatialDelay && typeof config.spatialDelayMs === "number") {
      this.spatialDelay.delayTime.value = Math.max(0, Math.min(0.1, config.spatialDelayMs / 1000));
    }
    if (this.panner && typeof config.spatialPan === "number") {
      this.panner.pan.value = Math.max(-1, Math.min(1, config.spatialPan));
    }
  }

  async setSinkId(sinkId: string): Promise<boolean> {
    if (!this.ctx || typeof this.ctx.setSinkId !== "function") {
      return false;
    }
    await this.ctx.setSinkId(sinkId);
    return true;
  }

  async setOutputDevice(sinkId: string): Promise<boolean> {
    return this.setSinkId(sinkId);
  }

  getSpectrum64(): Float32Array {
    const out = new Float32Array(64);
    if (!this.analyser) return out;
    const freqBytes = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(freqBytes);
    for (let i = 0; i < Math.min(64, freqBytes.length); i++) {
      out[i] = (freqBytes[i] ?? 0) / 255;
    }
    return out;
  }

  async processClearCastFrame(options?: OnnxInferenceOptions): Promise<ClearCastDenoiserResult> {
    const spectrum = this.getSpectrum64();
    return runClearCastDenoiserFrame(spectrum, options);
  }

  async recordAbMicClip(
    streamOrDurationMs?: MediaStream | number,
    durationMs = 5000,
  ): Promise<Blob> {
    if (typeof MediaRecorder === "undefined") {
      throw new Error("MediaRecorder is not available in this environment");
    }

    let ownStream: MediaStream | null = null;
    let targetStream: MediaStream;
    let effectiveDurationMs = durationMs;

    if (typeof streamOrDurationMs === "number" || streamOrDurationMs === undefined) {
      if (typeof streamOrDurationMs === "number") {
        effectiveDurationMs = streamOrDurationMs;
      }
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function"
      ) {
        throw new Error("Microphone capture (getUserMedia) is not available in this environment");
      }
      ownStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      targetStream = ownStream;
    } else {
      targetStream = streamOrDurationMs;
    }

    const releaseOwnStream = () => {
      if (!ownStream) return;
      for (const track of ownStream.getTracks()) {
        track.stop();
      }
      ownStream = null;
    };

    return new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = [];
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(targetStream);
      } catch (err) {
        releaseOwnStream();
        reject(err);
        return;
      }
      const timer = setTimeout(() => {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
      }, effectiveDurationMs);
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };
      recorder.onerror = () => {
        clearTimeout(timer);
        releaseOwnStream();
        reject(new Error("MediaRecorder failed during A/B mic capture"));
      };
      recorder.onstop = () => {
        clearTimeout(timer);
        releaseOwnStream();
        resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
      };
      try {
        recorder.start();
      } catch (err) {
        clearTimeout(timer);
        releaseOwnStream();
        reject(err);
      }
    });
  }

  async stop(): Promise<void> {
    if (this.ownedCaptureStream) {
      for (const track of this.ownedCaptureStream.getTracks()) {
        track.onended = null;
        track.stop();
      }
      this.ownedCaptureStream = null;
    }
    this.activeSourceLabel = null;
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.ctx) {
      await this.ctx.close();
      this.ctx = null;
    }
    this.lowShelf = null;
    this.peakingBands = [];
    this.highShelf = null;
    this.compressor = null;
    this.spatialDelay = null;
    this.panner = null;
    this.analyser = null;
    this.running = false;
  }
}
