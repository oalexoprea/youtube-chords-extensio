import type { ChordQuality, KeySignature } from './musicTheory';

export type LanguageCode = 'en' | 'ro' | 'fr';
export type ChordNotation = 'classic' | 'roman';
export type ClassicStyle = 'letter' | 'solfege';
export type SmoothingPreset = 'fast' | 'balanced' | 'smooth';

export interface ExtensionSettings {
  language: LanguageCode;
  enabled: boolean;
  notation: ChordNotation;
  classicStyle: ClassicStyle;
  showSecondary: boolean;
  showHud: boolean;
  showChromaBars: boolean;
  includeExtensions: boolean; // 7th / maj7 / m7 / sus4
  smoothing: SmoothingPreset;
  keyLock: string; // 'auto' or '<root>:<major|minor>'
  pitchShiftSemitones: number; // -12..+12 real-time audio pitch shift
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  language: 'en',
  enabled: true,
  notation: 'classic',
  classicStyle: 'letter',
  showSecondary: true,
  showHud: true,
  showChromaBars: true,
  includeExtensions: true,
  smoothing: 'balanced',
  keyLock: 'auto',
  pitchShiftSemitones: 0,
};

export interface ChordTimelineEntry {
  videoTimeSec: number;
  timestamp: number;
  root: number;
  quality: ChordQuality;
  confidence: number;
  key: KeySignature;
}

export interface ChordStatsSnapshot {
  videoTitle: string;
  url: string;
  status: 'ok' | 'waiting' | 'paused' | 'disabled' | 'error';
  errorMessage: string;
  captureMethod: 'captureStream' | 'mediaElement' | 'none';
  pitchShiftSemitones: number;
  pitchActive: boolean;
  currentChord: {
    root: number;
    quality: ChordQuality;
    confidence: number;
  } | null;
  detectedKey: KeySignature;
  originalDetectedKey: KeySignature;
  keyConfidence: number;
  chroma: number[]; // 12 pitch classes 0..1
  recentProgression: ChordTimelineEntry[];
  timeline: ChordTimelineEntry[];
}
