// @ts-check
/**
 * Dedicated audio-render-thread DSP processor for WebGG Sonar Virtual Sound Card.
 * Performs sample-accurate soft-knee peak limiting and off-thread RMS metering.
 */
class SonarDspProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._sampleCounter = 0;
    this._peak = 0;
    this._sumSq = 0;
  }

  /**
   * @param {Float32Array[][]} inputs
   * @param {Float32Array[][]} outputs
   */
  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !output) return true;

    const channels = Math.min(input.length, output.length);
    let blockSamples = 0;

    for (let ch = 0; ch < channels; ch += 1) {
      const inCh = input[ch];
      const outCh = output[ch];
      if (!inCh || !outCh) continue;
      blockSamples = inCh.length;
      for (let i = 0; i < inCh.length; i += 1) {
        const s = inCh[i];
        // Soft-knee limiter above 0.92 to prevent digital clipping on high EQ boosts
        const abs = s < 0 ? -s : s;
        const limited = abs > 0.92 ? Math.tanh(s) : s;
        outCh[i] = limited;
        if (abs > this._peak) this._peak = abs;
        this._sumSq += limited * limited;
      }
    }

    this._sampleCounter += blockSamples;
    if (this._sampleCounter >= 1920 && channels > 0) {
      const rms = Math.sqrt(this._sumSq / (this._sampleCounter * channels));
      this.port.postMessage({ rms, peak: this._peak });
      this._sampleCounter = 0;
      this._peak = 0;
      this._sumSq = 0;
    }

    return true;
  }
}

registerProcessor("sonar-dsp-processor", SonarDspProcessor);
