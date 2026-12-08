import {
  detectKeyFromChroma,
  matchChordFromChroma,
  type DetectedChord,
  type KeySignature,
} from './musicTheory';
import type { SmoothingPreset } from './shared';

interface AudioHandle {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode | MediaStreamAudioSourceNode;
  analyser: AnalyserNode;
  method: 'captureStream' | 'mediaElement';
  freqBins: Float32Array<ArrayBuffer>;
  silentFramesWhilePlaying: number;
  pitchNode: AudioWorkletNode | null;
  pitchInitializing: boolean;
  pitchError: string;
  cleanup: () => void;
}

const handles = new WeakMap<HTMLVideoElement, AudioHandle>();
const mediaElementAttempted = new WeakSet<HTMLVideoElement>();

function initPitchWorkletOnHandle(handle: AudioHandle, targetSemitones: number): void {
  if (handle.method !== 'mediaElement' || handle.pitchNode || handle.pitchInitializing) return;
  if (!handle.ctx.audioWorklet) {
    handle.pitchError = 'AudioWorklet unavailable';
    return;
  }

  handle.pitchInitializing = true;
  const workletUrl = chrome.runtime.getURL('pitch-worklet.js');
  void handle.ctx.audioWorklet
    .addModule(workletUrl)
    .then(() => {
      const node = new AudioWorkletNode(handle.ctx, 'yt-chords-pitch-shift', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
      });
      const param = node.parameters.get('semitones');
      if (param) {
        param.setValueAtTime(targetSemitones, handle.ctx.currentTime);
      }

      try {
        handle.source.disconnect(handle.analyser);
      } catch {
        // Ignore if already disconnected
      }
      handle.source.connect(node);
      node.connect(handle.analyser);

      handle.pitchNode = node;
      handle.pitchError = '';
    })
    .catch((err) => {
      handle.pitchError = err instanceof Error ? err.message : String(err);
      console.warn('[YouTube Chords AI] AudioWorklet load failed:', err);
    })
    .finally(() => {
      handle.pitchInitializing = false;
    });
}

function createAudioHandleFromStream(stream: MediaStream): AudioHandle {
  const ctx = new AudioContext();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 8192;
  analyser.smoothingTimeConstant = 0.55;

  const zeroGain = ctx.createGain();
  zeroGain.gain.value = 0;

  source.connect(analyser);
  analyser.connect(zeroGain);
  zeroGain.connect(ctx.destination);

  return {
    ctx,
    source,
    analyser,
    method: 'captureStream',
    freqBins: new Float32Array(new ArrayBuffer(analyser.frequencyBinCount * 4)),
    silentFramesWhilePlaying: 0,
    pitchNode: null,
    pitchInitializing: false,
    pitchError: '',
    cleanup: () => {
      try {
        source.disconnect();
        analyser.disconnect();
        zeroGain.disconnect();
        void ctx.close();
      } catch {
        // Ignore cleanup errors
      }
    },
  };
}

function createAudioHandleFromMediaElement(
  video: HTMLVideoElement,
  initialSemitones: number
): AudioHandle {
  const ctx = new AudioContext();
  const source = ctx.createMediaElementSource(video);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 8192;
  analyser.smoothingTimeConstant = 0.55;

  source.connect(analyser);
  analyser.connect(ctx.destination);

  const handle: AudioHandle = {
    ctx,
    source,
    analyser,
    method: 'mediaElement',
    freqBins: new Float32Array(new ArrayBuffer(analyser.frequencyBinCount * 4)),
    silentFramesWhilePlaying: 0,
    pitchNode: null,
    pitchInitializing: false,
    pitchError: '',
    cleanup: () => {
      // Keep source -> destination intact so video audio continues playing
    },
  };

  initPitchWorkletOnHandle(handle, initialSemitones);
  return handle;
}

export function ensureAudioAnalyser(
  video: HTMLVideoElement,
  pitchShiftSemitones: number
): AudioHandle | null {
  const existing = handles.get(video);
  const needsPitch = Math.abs(pitchShiftSemitones) > 0.001;

  if (existing) {
    if (existing.ctx.state === 'suspended' && !video.paused) {
      void existing.ctx.resume().catch(() => {});
    }
    if (needsPitch && existing.method === 'captureStream' && !mediaElementAttempted.has(video)) {
      existing.cleanup();
      handles.delete(video);
    } else {
      if (existing.pitchNode) {
        const param = existing.pitchNode.parameters.get('semitones');
        if (param) {
          param.setTargetAtTime(pitchShiftSemitones, existing.ctx.currentTime, 0.02);
        }
      } else if (needsPitch && existing.method === 'mediaElement') {
        initPitchWorkletOnHandle(existing, pitchShiftSemitones);
      }
      return existing;
    }
  }

  if (!needsPitch) {
    const capVideo = video as HTMLVideoElement & {
      captureStream?: () => MediaStream;
      mozCaptureStream?: () => MediaStream;
    };

    try {
      const stream = capVideo.captureStream?.() || capVideo.mozCaptureStream?.();
      if (stream && stream.getAudioTracks().length > 0) {
        const handle = createAudioHandleFromStream(stream);
        handles.set(video, handle);
        if (handle.ctx.state === 'suspended') {
          void handle.ctx.resume().catch(() => {});
        }
        return handle;
      }
    } catch {
      // Fall back to MediaElementSource below
    }
  }

  if ((!video.paused || needsPitch) && video.readyState >= 1 && !mediaElementAttempted.has(video)) {
    try {
      mediaElementAttempted.add(video);
      const handle = createAudioHandleFromMediaElement(video, pitchShiftSemitones);
      handles.set(video, handle);
      if (handle.ctx.state === 'suspended') {
        void handle.ctx.resume().catch(() => {});
      }
      return handle;
    } catch {
      return null;
    }
  }

  return null;
}

export function fallbackToMediaElementIfSilent(
  video: HTMLVideoElement,
  pitchShiftSemitones: number
): void {
  const existing = handles.get(video);
  if (!existing || existing.method !== 'captureStream') return;
  if (mediaElementAttempted.has(video)) return;

  existing.cleanup();
  handles.delete(video);

  try {
    mediaElementAttempted.add(video);
    const next = createAudioHandleFromMediaElement(video, pitchShiftSemitones);
    handles.set(video, next);
    if (next.ctx.state === 'suspended') {
      void next.ctx.resume().catch(() => {});
    }
  } catch {
    // Ignore if browser rejects MediaElementSource
  }
}

function rotateChromaArray(arr: number[], semitones: number): number[] {
  const out = new Array<number>(12).fill(0);
  const shift = ((semitones % 12) + 12) % 12;
  for (let i = 0; i < 12; i++) {
    out[(i + shift) % 12] = arr[i];
  }
  return out;
}

export class ChordDetectorEngine {
  private smoothChroma = new Array<number>(12).fill(0);
  private longChroma = new Array<number>(12).fill(0);
  private lastTickAt = 0;

  private heldChord: DetectedChord | null = null;
  private heldSince = 0;
  private candidateChordKey = '';
  private candidateCount = 0;

  private currentKey: KeySignature = { root: 0, mode: 'major' };
  private keyConfidence = 0;

  reset(): void {
    this.smoothChroma.fill(0);
    this.longChroma.fill(0);
    this.lastTickAt = 0;
    this.heldChord = null;
    this.heldSince = 0;
    this.candidateChordKey = '';
    this.candidateCount = 0;
    this.currentKey = { root: 0, mode: 'major' };
    this.keyConfidence = 0;
  }

  shiftStateBySemitones(deltaSemitones: number): void {
    const delta = Math.round(deltaSemitones);
    if (delta === 0) return;

    this.smoothChroma = rotateChromaArray(this.smoothChroma, delta);
    this.longChroma = rotateChromaArray(this.longChroma, delta);
    this.currentKey = {
      root: (((this.currentKey.root + delta) % 12) + 12) % 12,
      mode: this.currentKey.mode,
    };
    if (this.heldChord) {
      this.heldChord = {
        ...this.heldChord,
        root: (((this.heldChord.root + delta) % 12) + 12) % 12,
      };
    }
    this.candidateChordKey = '';
    this.candidateCount = 0;
  }

  getDetectedKey(): { key: KeySignature; confidence: number } {
    return { key: this.currentKey, confidence: this.keyConfidence };
  }

  process(
    video: HTMLVideoElement,
    options: {
      includeExtensions: boolean;
      smoothing: SmoothingPreset;
      pitchShiftSemitones: number;
    }
  ): {
    active: boolean;
    method: 'captureStream' | 'mediaElement' | 'none';
    pitchActive: boolean;
    pitchError: string;
    chroma: number[];
    chord: DetectedChord | null;
    key: KeySignature;
    keyConfidence: number;
  } {
    const handle = ensureAudioAnalyser(video, options.pitchShiftSemitones);
    if (!handle) {
      return {
        active: false,
        method: 'none',
        pitchActive: false,
        pitchError: '',
        chroma: [...this.smoothChroma],
        chord: this.heldChord,
        key: this.currentKey,
        keyConfidence: this.keyConfidence,
      };
    }

    const pitchActive =
      handle.method === 'mediaElement' &&
      handle.pitchNode !== null &&
      Math.abs(options.pitchShiftSemitones) > 0.001;

    handle.analyser.getFloatFrequencyData(handle.freqBins);
    const sampleRate = handle.ctx.sampleRate || 48000;
    const fftSize = handle.analyser.fftSize;
    const binHz = sampleRate / fftSize;

    const minBin = Math.max(1, Math.floor(65 / binHz));
    const maxBin = Math.min(handle.freqBins.length - 1, Math.ceil(1800 / binHz));

    let maxDb = -Infinity;
    for (let k = minBin; k <= maxBin; k++) {
      const db = handle.freqBins[k];
      if (Number.isFinite(db) && db > maxDb) maxDb = db;
    }

    if (!Number.isFinite(maxDb) || maxDb < -82) {
      if (!video.paused && !video.muted && video.volume > 0.05) {
        handle.silentFramesWhilePlaying++;
        if (handle.method === 'captureStream' && handle.silentFramesWhilePlaying >= 18) {
          fallbackToMediaElementIfSilent(video, options.pitchShiftSemitones);
        }
      }
      return {
        active: false,
        method: handle.method,
        pitchActive,
        pitchError: handle.pitchError,
        chroma: new Array<number>(12).fill(0),
        chord: null,
        key: this.currentKey,
        keyConfidence: this.keyConfidence,
      };
    }

    handle.silentFramesWhilePlaying = 0;
    const rawChroma = new Array<number>(12).fill(0);
    const floorDb = Math.max(-86, maxDb - 36);

    for (let k = minBin; k <= maxBin; k++) {
      const db = handle.freqBins[k];
      if (!Number.isFinite(db) || db <= floorDb) continue;

      const freq = k * binHz;
      const bandWeight = freq < 220 ? 1.35 : freq < 900 ? 1.0 : 0.55;
      const energy = Math.pow(10, (db - maxDb) / 20) * bandWeight;

      const midi = 69 + 12 * Math.log2(freq / 440);
      const lowIdx = Math.floor(midi);
      const frac = midi - lowIdx;
      const pc0 = ((lowIdx % 12) + 12) % 12;
      const pc1 = (pc0 + 1) % 12;

      rawChroma[pc0] += energy * (1 - frac);
      rawChroma[pc1] += energy * frac;
    }

    let maxRaw = 0;
    for (let i = 0; i < 12; i++) {
      if (rawChroma[i] > maxRaw) maxRaw = rawChroma[i];
    }
    if (maxRaw > 0) {
      for (let i = 0; i < 12; i++) rawChroma[i] /= maxRaw;
    }

    const now = performance.now();
    const dt = this.lastTickAt > 0 ? Math.min(0.5, (now - this.lastTickAt) / 1000) : 0.1;
    this.lastTickAt = now;

    const tau =
      options.smoothing === 'fast'
        ? 0.16
        : options.smoothing === 'smooth'
          ? 0.65
          : 0.34;
    const alpha = 1 - Math.exp(-dt / tau);

    for (let i = 0; i < 12; i++) {
      this.smoothChroma[i] += alpha * (rawChroma[i] - this.smoothChroma[i]);
      const keyAlpha = 1 - Math.exp(-dt / 16);
      this.longChroma[i] += keyAlpha * (rawChroma[i] - this.longChroma[i]);
    }

    const keyRes = detectKeyFromChroma(this.longChroma);
    this.currentKey = keyRes.key;
    this.keyConfidence = keyRes.confidence;

    const matched = matchChordFromChroma(this.smoothChroma, options.includeExtensions);
    if (!matched) {
      return {
        active: true,
        method: handle.method,
        pitchActive,
        pitchError: handle.pitchError,
        chroma: [...this.smoothChroma],
        chord: this.heldChord,
        key: this.currentKey,
        keyConfidence: this.keyConfidence,
      };
    }

    const minHoldMs =
      options.smoothing === 'fast' ? 220 : options.smoothing === 'smooth' ? 850 : 450;
    const minMargin =
      options.smoothing === 'fast' ? 0.02 : options.smoothing === 'smooth' ? 0.08 : 0.045;
    const neededStreak =
      options.smoothing === 'fast' ? 1 : options.smoothing === 'smooth' ? 3 : 2;

    const matchKey = `${matched.root}:${matched.quality}`;
    const heldKey = this.heldChord ? `${this.heldChord.root}:${this.heldChord.quality}` : '';

    if (!this.heldChord || matchKey === heldKey) {
      this.heldChord = matched;
      if (!this.heldSince) this.heldSince = now;
      this.candidateChordKey = '';
      this.candidateCount = 0;
    } else {
      if (matchKey === this.candidateChordKey) {
        this.candidateCount++;
      } else {
        this.candidateChordKey = matchKey;
        this.candidateCount = 1;
      }

      const heldLongEnough = now - this.heldSince >= minHoldMs;
      const clearImprovement = matched.confidence - this.heldChord.confidence >= minMargin;
      if (
        heldLongEnough &&
        this.candidateCount >= neededStreak &&
        (clearImprovement || matched.confidence >= 0.72)
      ) {
        this.heldChord = matched;
        this.heldSince = now;
        this.candidateChordKey = '';
        this.candidateCount = 0;
      }
    }

    return {
      active: true,
      method: handle.method,
      pitchActive,
      pitchError: handle.pitchError,
      chroma: [...this.smoothChroma],
      chord: this.heldChord,
      key: this.currentKey,
      keyConfidence: this.keyConfidence,
    };
  }
}
