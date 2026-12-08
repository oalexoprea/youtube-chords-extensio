const BUF_SIZE = 16384;
const MASK = BUF_SIZE - 1;
const WIN = 2048;
const TWO_PI = Math.PI * 2;

class PitchShiftProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {
        name: 'semitones',
        defaultValue: 0,
        minValue: -12,
        maxValue: 12,
        automationRate: 'k-rate',
      },
    ];
  }

  constructor() {
    super();
    this.buffers = [new Float32Array(BUF_SIZE), new Float32Array(BUF_SIZE)];
    this.writePos = 0;
    this.phase = 0;
    this.smoothedSemitones = 0;
  }

  ensureChannels(count) {
    while (this.buffers.length < count) {
      this.buffers.push(new Float32Array(BUF_SIZE));
    }
  }

  readInterpolated(buf, delay) {
    const intDelay = Math.floor(delay);
    const frac = delay - intDelay;
    const idxA = (this.writePos - intDelay + BUF_SIZE) & MASK;
    const idxB = (idxA - 1 + BUF_SIZE) & MASK;
    const sA = buf[idxA];
    const sB = buf[idxB];
    return sA + frac * (sB - sA);
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!output || output.length === 0) return true;

    const frames = output[0].length;
    if (!input || input.length === 0) {
      for (let ch = 0; ch < output.length; ch++) {
        output[ch].fill(0);
      }
      return true;
    }

    const chCount = Math.max(input.length, output.length);
    this.ensureChannels(chCount);

    const targetSemitones = parameters.semitones[0] ?? 0;

    // Fast passthrough when pitch shift is settled at 0
    if (Math.abs(targetSemitones) < 0.001 && Math.abs(this.smoothedSemitones) < 0.001) {
      this.smoothedSemitones = 0;
      for (let ch = 0; ch < output.length; ch++) {
        const inCh = input[Math.min(ch, input.length - 1)];
        const outCh = output[ch];
        const buf = this.buffers[ch];
        for (let i = 0; i < frames; i++) {
          const sample = inCh[i];
          buf[(this.writePos + i) & MASK] = sample;
          outCh[i] = sample;
        }
      }
      this.writePos = (this.writePos + frames) & MASK;
      return true;
    }

    for (let i = 0; i < frames; i++) {
      this.smoothedSemitones += 0.0015 * (targetSemitones - this.smoothedSemitones);
      const ratio = Math.pow(2, this.smoothedSemitones / 12);
      const phaseStep = (1 - ratio) / WIN;

      const p0 = this.phase;
      const p1 = p0 >= 0.5 ? p0 - 0.5 : p0 + 0.5;

      const w0 = 0.5 * (1 - Math.cos(TWO_PI * p0));
      const w1 = 0.5 * (1 - Math.cos(TWO_PI * p1));

      const d0 = 4 + p0 * WIN;
      const d1 = 4 + p1 * WIN;

      for (let ch = 0; ch < output.length; ch++) {
        const inCh = input[Math.min(ch, input.length - 1)];
        const buf = this.buffers[ch];
        buf[this.writePos] = inCh[i];

        const s0 = this.readInterpolated(buf, d0);
        const s1 = this.readInterpolated(buf, d1);
        output[ch][i] = w0 * s0 + w1 * s1;
      }

      this.writePos = (this.writePos + 1) & MASK;
      this.phase += phaseStep;
      if (this.phase >= 1) this.phase -= 1;
      else if (this.phase < 0) this.phase += 1;
    }

    return true;
  }
}

registerProcessor('yt-chords-pitch-shift', PitchShiftProcessor);
