import type { LanguageCode } from './shared';

export function normalizeLanguage(lang: unknown): LanguageCode {
  if (lang === 'ro' || lang === 'fr' || lang === 'en') return lang;
  return 'en';
}

export interface LocaleStrings {
  popupTitle: string;
  popupSubtitle: string;
  enableSwitchTitle: string;
  languageLabel: string;
  notationHeading: string;
  notationClassicBtn: string;
  notationRomanBtn: string;
  classicStyleLabel: string;
  classicLetterOpt: string;
  classicSolfegeOpt: string;
  showSecondaryLabel: string;
  keyLabel: string;
  keyAutoOpt: string;
  pitchHeading: string;
  pitchTargetKeyLabel: string;
  pitchOriginalOpt: (keyStr: string) => string;
  pitchShiftLabel: string;
  pitchResetBtn: string;
  pitchUnitShort: string;
  majorLabel: string;
  minorLabel: string;
  liveHeading: string;
  resetBtn: string;
  openYoutubeHint: string;
  listeningHint: string;
  noChordYet: string;
  pausedLabel: string;
  disabledLabel: string;
  progressionLabel: string;
  exportTxt: string;
  exportCsv: string;
  exportJson: string;
  settingsHeading: string;
  showHudLabel: string;
  showChromaLabel: string;
  includeExtLabel: string;
  smoothingLabel: string;
  smoothFast: string;
  smoothBalanced: string;
  smoothSlow: string;
  hudTitle: string;
  hudClassicChip: string;
  hudRomanChip: string;
  hudToggleTitle: string;
  hudResetTitle: string;
  hudCollapseTitle: string;
  hudPitchMinusTitle: string;
  hudPitchPlusTitle: string;
  hudPitchResetTitle: string;
  hudTargetKeyTitle: string;
  hudKeyPrefix: string;
  hudWaiting: string;
  hudPaused: string;
  hudConfidence: (pct: number) => string;
  errorPrefix: string;
}

const TRANSLATIONS: Record<LanguageCode, LocaleStrings> = {
  en: {
    popupTitle: 'YouTube Chords AI',
    popupSubtitle: 'Live audio chord & key detector',
    enableSwitchTitle: 'Enable/Disable on YouTube',
    languageLabel: 'Language',
    notationHeading: 'Chord notation',
    notationClassicBtn: 'Classic (C, Am, F)',
    notationRomanBtn: 'Roman (I, vi, IV)',
    classicStyleLabel: 'Classic labels',
    classicLetterOpt: 'Letters (C, D, E)',
    classicSolfegeOpt: 'Solfège (Do, Re, Mi)',
    showSecondaryLabel: 'Show alternate notation underneath',
    keyLabel: 'Roman key reference',
    keyAutoOpt: 'Auto-detect',
    pitchHeading: 'Audio key / transpose',
    pitchTargetKeyLabel: 'Target key',
    pitchOriginalOpt: (keyStr) => `Original (${keyStr})`,
    pitchShiftLabel: 'Semitones',
    pitchResetBtn: '0 (Orig)',
    pitchUnitShort: 'st',
    majorLabel: 'Major',
    minorLabel: 'Minor',
    liveHeading: 'Current chord (active tab)',
    resetBtn: 'Reset',
    openYoutubeHint: 'Open and play a video on youtube.com',
    listeningHint: 'Play the video to detect chords...',
    noChordYet: 'Listening for harmony...',
    pausedLabel: 'Paused',
    disabledLabel: 'Disabled',
    progressionLabel: 'Recent progression',
    exportTxt: 'Export TXT',
    exportCsv: 'Export CSV',
    exportJson: 'Export JSON',
    settingsHeading: 'Detection settings',
    showHudLabel: 'Show HUD on YouTube player',
    showChromaLabel: 'Show 12-note chroma meter',
    includeExtLabel: 'Detect 7th & sus4 chords',
    smoothingLabel: 'Transition smoothing',
    smoothFast: 'Fast (Responsive)',
    smoothBalanced: 'Balanced',
    smoothSlow: 'Smooth (Stable)',
    hudTitle: 'Chords',
    hudClassicChip: 'Classic',
    hudRomanChip: 'Roman',
    hudToggleTitle: 'Switch between Classic and Roman notation',
    hudResetTitle: 'Reset key & progression',
    hudCollapseTitle: 'Collapse/Expand',
    hudPitchMinusTitle: 'Lower key by 1 semitone',
    hudPitchPlusTitle: 'Raise key by 1 semitone',
    hudPitchResetTitle: 'Reset pitch to original key',
    hudTargetKeyTitle: 'Choose target audio key directly',
    hudKeyPrefix: 'Key',
    hudWaiting: 'Play video to detect chords...',
    hudPaused: 'Paused',
    hudConfidence: (pct) => `Match ${pct}%`,
    errorPrefix: 'Error',
  },
  ro: {
    popupTitle: 'YouTube Chords AI',
    popupSubtitle: 'Detecție acorduri & tonalitate live',
    enableSwitchTitle: 'Activează/Dezactivează pe YouTube',
    languageLabel: 'Limbă',
    notationHeading: 'Tip acorduri afișate',
    notationClassicBtn: 'Clasic (C, Am, F)',
    notationRomanBtn: 'Roman (I, vi, IV)',
    classicStyleLabel: 'Stil clasic',
    classicLetterOpt: 'Litere (C, D, E)',
    classicSolfegeOpt: 'Solfegiu (Do, Re, Mi)',
    showSecondaryLabel: 'Arată și notația secundară dedesubt',
    keyLabel: 'Referință gamă (Roman)',
    keyAutoOpt: 'Auto-detecție',
    pitchHeading: 'Schimbare tonalitate audio',
    pitchTargetKeyLabel: 'Tonalitate dorită',
    pitchOriginalOpt: (keyStr) => `Originală (${keyStr})`,
    pitchShiftLabel: 'Semitonuri',
    pitchResetBtn: '0 (Orig)',
    pitchUnitShort: 'st',
    majorLabel: 'Major',
    minorLabel: 'Minor',
    liveHeading: 'Acord curent (tab activ)',
    resetBtn: 'Resetează',
    openYoutubeHint: 'Deschide și pornește un video pe youtube.com',
    listeningHint: 'Pornește videoclipul pentru a detecta acordurile...',
    noChordYet: 'Ascult armonia...',
    pausedLabel: 'Pauză',
    disabledLabel: 'Dezactivat',
    progressionLabel: 'Progresie recentă',
    exportTxt: 'Export TXT',
    exportCsv: 'Export CSV',
    exportJson: 'Export JSON',
    settingsHeading: 'Setări detecție',
    showHudLabel: 'Panou HUD pe playerul YouTube',
    showChromaLabel: 'Afișează barele pe 12 note',
    includeExtLabel: 'Detectează acorduri cu septimă (7 / sus4)',
    smoothingLabel: 'Stabilizare tranziție',
    smoothFast: 'Rapidă',
    smoothBalanced: 'Echilibrată',
    smoothSlow: 'Lină (Stabilă)',
    hudTitle: 'Acorduri',
    hudClassicChip: 'Clasic',
    hudRomanChip: 'Roman',
    hudToggleTitle: 'Comută între notație Clasică și Romană',
    hudResetTitle: 'Resetează gama și progresia',
    hudCollapseTitle: 'Restrânge/Extinde',
    hudPitchMinusTitle: 'Coboară tonalitatea cu 1 semiton',
    hudPitchPlusTitle: 'Ridică tonalitatea cu 1 semiton',
    hudPitchResetTitle: 'Revino la tonalitatea originală',
    hudTargetKeyTitle: 'Alege direct tonalitatea dorită',
    hudKeyPrefix: 'Gamă',
    hudWaiting: 'Pornește video pentru acorduri...',
    hudPaused: 'Pauză',
    hudConfidence: (pct) => `Potrivire ${pct}%`,
    errorPrefix: 'Eroare',
  },
  fr: {
    popupTitle: 'YouTube Chords AI',
    popupSubtitle: 'Détecteur d’accords & tonalité en direct',
    enableSwitchTitle: 'Activer/Désactiver sur YouTube',
    languageLabel: 'Langue',
    notationHeading: 'Notation des accords',
    notationClassicBtn: 'Classique (C, Am, F)',
    notationRomanBtn: 'Romaine (I, vi, IV)',
    classicStyleLabel: 'Style classique',
    classicLetterOpt: 'Lettres (C, D, E)',
    classicSolfegeOpt: 'Solfège (Do, Ré, Mi)',
    showSecondaryLabel: "Afficher l'autre notation dessous",
    keyLabel: 'Référence tonalité (Romain)',
    keyAutoOpt: 'Détection auto',
    pitchHeading: 'Transposition audio (tonalité)',
    pitchTargetKeyLabel: 'Tonalité cible',
    pitchOriginalOpt: (keyStr) => `Originale (${keyStr})`,
    pitchShiftLabel: 'Demi-tons',
    pitchResetBtn: '0 (Orig)',
    pitchUnitShort: 'dt',
    majorLabel: 'Majeur',
    minorLabel: 'Mineur',
    liveHeading: 'Accord actuel (onglet actif)',
    resetBtn: 'Réinitialiser',
    openYoutubeHint: 'Ouvrez et lancez une vidéo sur youtube.com',
    listeningHint: 'Lancez la vidéo pour détecter les accords...',
    noChordYet: "Écoute de l'harmonie...",
    pausedLabel: 'En pause',
    disabledLabel: 'Désactivé',
    progressionLabel: 'Progression récente',
    exportTxt: 'Exporter TXT',
    exportCsv: 'Exporter CSV',
    exportJson: 'Exporter JSON',
    settingsHeading: 'Paramètres de détection',
    showHudLabel: 'Panneau HUD sur le lecteur YouTube',
    showChromaLabel: 'Afficher les 12 notes (chroma)',
    includeExtLabel: 'Détecter accords 7e & sus4',
    smoothingLabel: 'Lissage des transitions',
    smoothFast: 'Rapide',
    smoothBalanced: 'Équilibré',
    smoothSlow: 'Doux (Stable)',
    hudTitle: 'Accords',
    hudClassicChip: 'Classique',
    hudRomanChip: 'Romain',
    hudToggleTitle: 'Basculer entre notation Classique et Romaine',
    hudResetTitle: 'Réinitialiser tonalité et progression',
    hudCollapseTitle: 'Réduire/Développer',
    hudPitchMinusTitle: 'Baisser de 1 demi-ton',
    hudPitchPlusTitle: 'Monter de 1 demi-ton',
    hudPitchResetTitle: 'Revenir à la tonalité originale',
    hudTargetKeyTitle: 'Choisir directement la tonalité cible',
    hudKeyPrefix: 'Tonalité',
    hudWaiting: 'Lancez la vidéo pour les accords...',
    hudPaused: 'En pause',
    hudConfidence: (pct) => `Accord ${pct}%`,
    errorPrefix: 'Erreur',
  },
};

export function getStrings(lang: LanguageCode | unknown): LocaleStrings {
  return TRANSLATIONS[normalizeLanguage(lang)];
}
