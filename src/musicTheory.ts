export type ChordQuality = 'maj' | 'min' | '7' | 'maj7' | 'm7' | 'dim' | 'sus4';
export type KeyMode = 'major' | 'minor';

export interface KeySignature {
  root: number; // 0 = C .. 11 = B
  mode: KeyMode;
}

export interface DetectedChord {
  root: number; // 0..11
  quality: ChordQuality;
  confidence: number;
}

export const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export const SOLFEGE_SHARP = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
export const SOLFEGE_FLAT = ['Do', 'Reb', 'Re', 'Mib', 'Mi', 'Fa', 'Solb', 'Sol', 'Lab', 'La', 'Sib', 'Si'];

// Major keys that conventionally use flats (F, Bb, Eb, Ab, Db, Gb)
const FLAT_MAJOR_ROOTS = new Set([5, 10, 3, 8, 1, 6]);
// Minor keys that conventionally use flats (Dm, Gm, Cm, Fm, Bbm, Ebm)
const FLAT_MINOR_ROOTS = new Set([2, 7, 0, 5, 10, 3]);

export function prefersFlats(key: KeySignature): boolean {
  return key.mode === 'major'
    ? FLAT_MAJOR_ROOTS.has(key.root)
    : FLAT_MINOR_ROOTS.has(key.root);
}

export function getNoteName(
  pc: number,
  useFlats: boolean,
  style: 'letter' | 'solfege' = 'letter'
): string {
  const idx = ((pc % 12) + 12) % 12;
  if (style === 'solfege') {
    return useFlats ? SOLFEGE_FLAT[idx] : SOLFEGE_SHARP[idx];
  }
  return useFlats ? NOTE_NAMES_FLAT[idx] : NOTE_NAMES_SHARP[idx];
}

export function formatKeyName(
  key: KeySignature,
  style: 'letter' | 'solfege' = 'letter',
  modeLabels?: { major: string; minor: string }
): string {
  const flats = prefersFlats(key);
  const rootName = getNoteName(key.root, flats, style);
  const modeLabel = modeLabels
    ? key.mode === 'major'
      ? modeLabels.major
      : modeLabels.minor
    : key.mode === 'major'
      ? 'Major'
      : 'Minor';
  return `${rootName} ${modeLabel}`;
}

export function formatClassicChord(
  chord: DetectedChord,
  key: KeySignature,
  style: 'letter' | 'solfege' = 'letter'
): string {
  const flats = prefersFlats(key);
  const rootName = getNoteName(chord.root, flats, style);
  switch (chord.quality) {
    case 'maj':
      return rootName;
    case 'min':
      return `${rootName}m`;
    case '7':
      return `${rootName}7`;
    case 'maj7':
      return `${rootName}maj7`;
    case 'm7':
      return `${rootName}m7`;
    case 'dim':
      return `${rootName}°`;
    case 'sus4':
      return `${rootName}sus4`;
  }
}

// Semitone offset -> degree label in Major vs Minor
// Major scale degrees: 0=I, 2=II, 4=III, 5=IV, 7=V, 9=VI, 11=VII
const MAJOR_INTERVAL_MAP: Record<number, string> = {
  0: 'I',
  1: 'bII',
  2: 'II',
  3: 'bIII',
  4: 'III',
  5: 'IV',
  6: '#IV',
  7: 'V',
  8: 'bVI',
  9: 'VI',
  10: 'bVII',
  11: 'VII',
};

// Natural minor scale degrees: 0=I, 2=II, 3=III, 5=IV, 7=V, 8=VI, 10=VII
const MINOR_INTERVAL_MAP: Record<number, string> = {
  0: 'I',
  1: 'bII',
  2: 'II',
  3: 'III',
  4: '#III',
  5: 'IV',
  6: '#IV',
  7: 'V',
  8: 'VI',
  9: '#VI',
  10: 'VII',
  11: '#VII',
};

export function formatRomanChord(chord: DetectedChord, key: KeySignature): string {
  const interval = (((chord.root - key.root) % 12) + 12) % 12;
  const map = key.mode === 'major' ? MAJOR_INTERVAL_MAP : MINOR_INTERVAL_MAP;
  const baseUpper = map[interval] || 'I';

  const isMinorCase =
    chord.quality === 'min' || chord.quality === 'm7' || chord.quality === 'dim';
  const numeral = isMinorCase ? baseUpper.toLowerCase() : baseUpper;

  switch (chord.quality) {
    case 'maj':
      return numeral;
    case 'min':
      return numeral;
    case '7':
      return `${numeral}7`;
    case 'maj7':
      return `${numeral}maj7`;
    case 'm7':
      return `${numeral}7`;
    case 'dim':
      return `${numeral}°`;
    case 'sus4':
      return `${numeral}sus4`;
  }
}

// Krumhansl-Schmuckler key profiles
const KRUMHANSL_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KRUMHANSL_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function pearsonCorrelation(a: number[], b: number[]): number {
  const n = a.length;
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < n; i++) {
    sumA += a[i];
    sumB += b[i];
  }
  const meanA = sumA / n;
  const meanB = sumB / n;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < n; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  const den = Math.sqrt(denA * denB);
  return den > 0 ? num / den : 0;
}

export function detectKeyFromChroma(chroma: number[]): {
  key: KeySignature;
  confidence: number;
} {
  let bestRoot = 0;
  let bestMode: KeyMode = 'major';
  let bestCorr = -Infinity;

  for (let root = 0; root < 12; root++) {
    const rotated = new Array<number>(12);
    for (let i = 0; i < 12; i++) {
      rotated[i] = chroma[(root + i) % 12];
    }

    const corrMaj = pearsonCorrelation(rotated, KRUMHANSL_MAJOR);
    if (corrMaj > bestCorr) {
      bestCorr = corrMaj;
      bestRoot = root;
      bestMode = 'major';
    }

    const corrMin = pearsonCorrelation(rotated, KRUMHANSL_MINOR);
    if (corrMin > bestCorr) {
      bestCorr = corrMin;
      bestRoot = root;
      bestMode = 'minor';
    }
  }

  return {
    key: { root: bestRoot, mode: bestMode },
    confidence: Math.max(0, Math.min(1, (bestCorr + 1) / 2)),
  };
}

interface ChordTemplate {
  quality: ChordQuality;
  weights: number[];
  penalty: number; // Slight preference for clean triads unless 7th/dim clearly present
}

const CHORD_TEMPLATES: ChordTemplate[] = [
  {
    quality: 'maj',
    weights: [1.0, 0, 0, 0, 0.85, 0, 0, 0.9, 0, 0, 0, 0],
    penalty: 1.0,
  },
  {
    quality: 'min',
    weights: [1.0, 0, 0, 0.85, 0, 0, 0, 0.9, 0, 0, 0, 0],
    penalty: 1.0,
  },
  {
    quality: '7',
    weights: [1.0, 0, 0, 0, 0.8, 0, 0, 0.85, 0, 0, 0.72, 0],
    penalty: 0.95,
  },
  {
    quality: 'm7',
    weights: [1.0, 0, 0, 0.8, 0, 0, 0, 0.85, 0, 0, 0.72, 0],
    penalty: 0.95,
  },
  {
    quality: 'maj7',
    weights: [1.0, 0, 0, 0, 0.8, 0, 0, 0.85, 0, 0, 0, 0.72],
    penalty: 0.95,
  },
  {
    quality: 'dim',
    weights: [1.0, 0, 0, 0.85, 0, 0, 0.85, 0, 0, 0, 0, 0],
    penalty: 0.93,
  },
  {
    quality: 'sus4',
    weights: [1.0, 0, 0, 0, 0, 0.85, 0, 0.9, 0, 0, 0, 0],
    penalty: 0.94,
  },
];

// Pre-normalize template vectors
const NORMALIZED_TEMPLATES = CHORD_TEMPLATES.map((tpl) => {
  const norm = Math.sqrt(tpl.weights.reduce((acc, v) => acc + v * v, 0));
  return {
    ...tpl,
    unit: tpl.weights.map((v) => v / (norm || 1)),
  };
});

export function matchChordFromChroma(
  chroma: number[],
  includeExtensions: boolean
): DetectedChord | null {
  let chromaNorm = 0;
  for (let i = 0; i < 12; i++) chromaNorm += chroma[i] * chroma[i];
  chromaNorm = Math.sqrt(chromaNorm);
  if (chromaNorm < 1e-6) return null;

  let bestScore = -1;
  let bestRoot = 0;
  let bestQuality: ChordQuality = 'maj';

  for (const tpl of NORMALIZED_TEMPLATES) {
    if (
      !includeExtensions &&
      (tpl.quality === '7' || tpl.quality === 'm7' || tpl.quality === 'maj7' || tpl.quality === 'sus4')
    ) {
      continue;
    }
    for (let root = 0; root < 12; root++) {
      let dot = 0;
      for (let i = 0; i < 12; i++) {
        dot += (chroma[(root + i) % 12] / chromaNorm) * tpl.unit[i];
      }
      const score = dot * tpl.penalty;
      if (score > bestScore) {
        bestScore = score;
        bestRoot = root;
        bestQuality = tpl.quality;
      }
    }
  }

  if (bestScore < 0.45) return null;

  return {
    root: bestRoot,
    quality: bestQuality,
    confidence: Math.min(1, bestScore),
  };
}

export function getAllKeys(): Array<{ id: string; key: KeySignature }> {
  const list: Array<{ id: string; key: KeySignature }> = [];
  for (let root = 0; root < 12; root++) {
    list.push({ id: `${root}:major`, key: { root, mode: 'major' } });
  }
  for (let root = 0; root < 12; root++) {
    list.push({ id: `${root}:minor`, key: { root, mode: 'minor' } });
  }
  return list;
}

export function parseKeyId(id: string): KeySignature | null {
  if (!id || id === 'auto') return null;
  const [rStr, mode] = id.split(':');
  const root = Number(rStr);
  if (!Number.isInteger(root) || root < 0 || root > 11) return null;
  if (mode !== 'major' && mode !== 'minor') return null;
  return { root, mode };
}
