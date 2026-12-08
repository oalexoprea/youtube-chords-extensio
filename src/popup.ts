import { getStrings, normalizeLanguage } from './i18n';
import {
  formatClassicChord,
  formatKeyName,
  formatRomanChord,
  getAllKeys,
  parseKeyId,
  type KeySignature,
} from './musicTheory';
import {
  DEFAULT_SETTINGS,
  type ChordNotation,
  type ChordStatsSnapshot,
  type ClassicStyle,
  type ExtensionSettings,
  type LanguageCode,
  type SmoothingPreset,
} from './shared';

const selLang = document.getElementById('sel-lang') as HTMLSelectElement;
const chkEnabled = document.getElementById('chk-enabled') as HTMLInputElement;
const btnNotClassic = document.getElementById('btn-not-classic') as HTMLButtonElement;
const btnNotRoman = document.getElementById('btn-not-roman') as HTMLButtonElement;
const selClassicStyle = document.getElementById('sel-classic-style') as HTMLSelectElement;
const chkSecondary = document.getElementById('chk-secondary') as HTMLInputElement;
const selKeyLock = document.getElementById('sel-key-lock') as HTMLSelectElement;

const btnPitchMinus = document.getElementById('btn-pitch-minus') as HTMLButtonElement;
const btnPitchPlus = document.getElementById('btn-pitch-plus') as HTMLButtonElement;
const btnPitchReset = document.getElementById('btn-pitch-reset') as HTMLButtonElement;
const valPitchShiftEl = document.getElementById('val-pitch-shift')!;
const selTargetKey = document.getElementById('sel-target-key') as HTMLSelectElement;

const chkHud = document.getElementById('chk-hud') as HTMLInputElement;
const chkChroma = document.getElementById('chk-chroma') as HTMLInputElement;
const chkExt = document.getElementById('chk-ext') as HTMLInputElement;
const selSmoothing = document.getElementById('sel-smoothing') as HTMLSelectElement;

const videoTitleEl = document.getElementById('video-title')!;
const liveChordBoxEl = document.getElementById('live-chord-box')!;
const livePrimaryEl = document.getElementById('live-primary')!;
const liveSecondaryEl = document.getElementById('live-secondary')!;
const liveKeyBadgeEl = document.getElementById('live-key-badge')!;
const liveConfEl = document.getElementById('live-conf')!;
const progLabelEl = document.getElementById('prog-label')!;
const progChipsEl = document.getElementById('prog-chips')!;

const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
const btnExportTxt = document.getElementById('btn-export-txt') as HTMLButtonElement;
const btnExportCsv = document.getElementById('btn-export-csv') as HTMLButtonElement;
const btnExportJson = document.getElementById('btn-export-json') as HTMLButtonElement;

let activeSettings: ExtensionSettings = { ...DEFAULT_SETTINGS };
let currentStats: ChordStatsSnapshot | null = null;
let lastTargetKeySig = '';

function clampSemitones(val: number): number {
  return Math.max(-12, Math.min(12, Math.round(val)));
}

function setText(id: string, text: string): void {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function populateKeyLockOptions(): void {
  const t = getStrings(activeSettings.language);
  const currentVal = activeSettings.keyLock || 'auto';
  selKeyLock.innerHTML = '';

  const autoOpt = document.createElement('option');
  autoOpt.value = 'auto';
  autoOpt.textContent = t.keyAutoOpt;
  selKeyLock.appendChild(autoOpt);

  for (const item of getAllKeys()) {
    const opt = document.createElement('option');
    opt.value = item.id;
    opt.textContent = formatKeyName(item.key, activeSettings.classicStyle, {
      major: t.majorLabel,
      minor: t.minorLabel,
    });
    selKeyLock.appendChild(opt);
  }
  selKeyLock.value = currentVal;
}

function getBaseOriginalKey(stats: ChordStatsSnapshot | null): KeySignature {
  const locked = parseKeyId(activeSettings.keyLock);
  if (locked) return locked;
  if (stats) return stats.originalDetectedKey;
  return { root: 0, mode: 'major' };
}

function populateTargetKeyOptions(stats: ChordStatsSnapshot | null): void {
  if (document.activeElement === selTargetKey) return;

  const t = getStrings(activeSettings.language);
  const origKey = getBaseOriginalKey(stats);
  const shift = clampSemitones(activeSettings.pitchShiftSemitones);
  const sig = `${activeSettings.language}:${activeSettings.classicStyle}:${origKey.root}:${origKey.mode}:${shift}`;
  if (sig === lastTargetKeySig && selTargetKey.options.length > 0) return;
  lastTargetKeySig = sig;

  const modeLabels = { major: t.majorLabel, minor: t.minorLabel };
  const origStr = formatKeyName(origKey, activeSettings.classicStyle, modeLabels);

  selTargetKey.innerHTML = '';

  const origOpt = document.createElement('option');
  origOpt.value = '0';
  origOpt.textContent = t.pitchOriginalOpt(origStr);
  selTargetKey.appendChild(origOpt);

  // Chromatic offsets centered around original (-5..+6)
  const offsets = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6];
  for (const delta of offsets) {
    const targetRoot = (((origKey.root + delta) % 12) + 12) % 12;
    const keyStr = formatKeyName(
      { root: targetRoot, mode: origKey.mode },
      activeSettings.classicStyle,
      modeLabels
    );
    const sign = delta > 0 ? `+${delta}` : String(delta);
    const opt = document.createElement('option');
    opt.value = String(delta);
    opt.textContent = `${keyStr} (${sign} ${t.pitchUnitShort})`;
    selTargetKey.appendChild(opt);
  }

  // If user stepped outside -5..+6 (e.g. +8 or -12), keep an exact matching option selected
  if (shift < -5 || shift > 6) {
    const targetRoot = (((origKey.root + shift) % 12) + 12) % 12;
    const keyStr = formatKeyName(
      { root: targetRoot, mode: origKey.mode },
      activeSettings.classicStyle,
      modeLabels
    );
    const sign = shift > 0 ? `+${shift}` : String(shift);
    const extraOpt = document.createElement('option');
    extraOpt.value = String(shift);
    extraOpt.textContent = `${keyStr} (${sign} ${t.pitchUnitShort})`;
    selTargetKey.appendChild(extraOpt);
  }

  selTargetKey.value = String(shift);
}

function updatePitchControlsUI(): void {
  const t = getStrings(activeSettings.language);
  const shift = clampSemitones(activeSettings.pitchShiftSemitones);
  const sign = shift > 0 ? `+${shift}` : String(shift);
  valPitchShiftEl.textContent = `${sign} ${t.pitchUnitShort}`;
  btnPitchMinus.disabled = shift <= -12;
  btnPitchPlus.disabled = shift >= 12;
  btnPitchReset.disabled = shift === 0;
  populateTargetKeyOptions(currentStats);
}

function applyLanguage(lang: LanguageCode): void {
  activeSettings.language = lang;
  const t = getStrings(lang);

  document.documentElement.lang = lang;
  document.title = t.popupTitle;

  setText('txt-title', t.popupTitle);
  setText('txt-subtitle', t.popupSubtitle);
  const enableSwitch = document.getElementById('lbl-enable-switch');
  if (enableSwitch) enableSwitch.title = t.enableSwitchTitle;

  setText('txt-lang-label', t.languageLabel);
  selLang.setAttribute('aria-label', t.languageLabel);

  setText('txt-notation-heading', t.notationHeading);
  btnNotClassic.textContent = t.notationClassicBtn;
  btnNotRoman.textContent = t.notationRomanBtn;
  setText('txt-classic-style', t.classicStyleLabel);
  setText('opt-classic-letter', t.classicLetterOpt);
  setText('opt-classic-solfege', t.classicSolfegeOpt);
  setText('txt-show-secondary', t.showSecondaryLabel);
  setText('txt-key-label', t.keyLabel);

  setText('txt-pitch-heading', t.pitchHeading);
  setText('txt-pitch-shift-label', t.pitchShiftLabel);
  setText('txt-pitch-target-key', t.pitchTargetKeyLabel);
  btnPitchReset.textContent = t.pitchResetBtn;

  setText('txt-live-heading', t.liveHeading);
  btnReset.textContent = t.resetBtn;
  setText('prog-label', t.progressionLabel);
  btnExportTxt.textContent = t.exportTxt;
  btnExportCsv.textContent = t.exportCsv;
  btnExportJson.textContent = t.exportJson;

  setText('txt-settings-heading', t.settingsHeading);
  setText('txt-show-hud', t.showHudLabel);
  setText('txt-show-chroma', t.showChromaLabel);
  setText('txt-include-ext', t.includeExtLabel);
  setText('txt-smoothing', t.smoothingLabel);
  setText('opt-smooth-fast', t.smoothFast);
  setText('opt-smooth-balanced', t.smoothBalanced);
  setText('opt-smooth-slow', t.smoothSlow);

  populateKeyLockOptions();
  updatePitchControlsUI();
}

function syncNotationButtons(notation: ChordNotation): void {
  btnNotClassic.classList.toggle('active', notation === 'classic');
  btnNotRoman.classList.toggle('active', notation === 'roman');
}

function applySettingsToControls(raw: Partial<ExtensionSettings> | undefined): void {
  activeSettings = {
    ...DEFAULT_SETTINGS,
    ...(raw || {}),
    language: normalizeLanguage(raw?.language ?? DEFAULT_SETTINGS.language),
    pitchShiftSemitones: clampSemitones(raw?.pitchShiftSemitones ?? DEFAULT_SETTINGS.pitchShiftSemitones),
  };
  selLang.value = activeSettings.language;
  chkEnabled.checked = activeSettings.enabled;
  syncNotationButtons(activeSettings.notation);
  selClassicStyle.value = activeSettings.classicStyle;
  chkSecondary.checked = activeSettings.showSecondary;
  chkHud.checked = activeSettings.showHud;
  chkChroma.checked = activeSettings.showChromaBars;
  chkExt.checked = activeSettings.includeExtensions;
  selSmoothing.value = activeSettings.smoothing;
  applyLanguage(activeSettings.language);
}

async function saveSettings(partial: Partial<ExtensionSettings>): Promise<void> {
  const res = await chrome.storage.local.get('ytChordsSettings');
  const next: ExtensionSettings = {
    ...DEFAULT_SETTINGS,
    ...((res.ytChordsSettings as Partial<ExtensionSettings> | undefined) || {}),
    ...partial,
  };
  activeSettings = next;
  await chrome.storage.local.set({ ytChordsSettings: next });
}

function resolveEffectiveKey(stats: ChordStatsSnapshot): KeySignature {
  const locked = parseKeyId(activeSettings.keyLock);
  if (locked) {
    return {
      root: (((locked.root + activeSettings.pitchShiftSemitones) % 12) + 12) % 12,
      mode: locked.mode,
    };
  }
  return stats.detectedKey;
}

function formatPrimary(
  root: number,
  quality: ChordStatsSnapshot['timeline'][number]['quality'],
  confidence: number,
  key: KeySignature
): string {
  const chord = { root, quality, confidence };
  return activeSettings.notation === 'roman'
    ? formatRomanChord(chord, key)
    : formatClassicChord(chord, key, activeSettings.classicStyle);
}

function formatAlternate(
  root: number,
  quality: ChordStatsSnapshot['timeline'][number]['quality'],
  confidence: number,
  key: KeySignature
): string {
  const chord = { root, quality, confidence };
  return activeSettings.notation === 'roman'
    ? formatClassicChord(chord, key, activeSettings.classicStyle)
    : formatRomanChord(chord, key);
}

function renderStats(stats: ChordStatsSnapshot | null): void {
  currentStats = stats;
  const t = getStrings(activeSettings.language);
  populateTargetKeyOptions(stats);

  if (!stats) {
    videoTitleEl.textContent = t.openYoutubeHint;
    liveChordBoxEl.classList.add('hidden');
    progLabelEl.classList.add('hidden');
    progChipsEl.innerHTML = '';
    btnExportTxt.disabled = true;
    btnExportCsv.disabled = true;
    btnExportJson.disabled = true;
    return;
  }

  videoTitleEl.textContent = stats.videoTitle || stats.url;
  const hasTimeline = stats.timeline.length > 0;
  btnExportTxt.disabled = !hasTimeline;
  btnExportCsv.disabled = !hasTimeline;
  btnExportJson.disabled = !hasTimeline;

  const effectiveKey = resolveEffectiveKey(stats);
  const keyText = formatKeyName(effectiveKey, activeSettings.classicStyle, {
    major: t.majorLabel,
    minor: t.minorLabel,
  });

  if (!activeSettings.enabled) {
    liveChordBoxEl.classList.add('hidden');
    progLabelEl.classList.add('hidden');
    progChipsEl.innerHTML = `<span class="muted">${t.disabledLabel}</span>`;
    return;
  }

  if (stats.status === 'error') {
    liveChordBoxEl.classList.add('hidden');
    progLabelEl.classList.add('hidden');
    progChipsEl.innerHTML = `<span class="muted" style="color:#fda4af;">${t.errorPrefix}: ${stats.errorMessage}</span>`;
    return;
  }

  if (stats.currentChord) {
    liveChordBoxEl.classList.remove('hidden');
    const c = stats.currentChord;
    livePrimaryEl.textContent = formatPrimary(c.root, c.quality, c.confidence, effectiveKey);
    if (activeSettings.showSecondary) {
      liveSecondaryEl.textContent = formatAlternate(c.root, c.quality, c.confidence, effectiveKey);
      liveSecondaryEl.style.display = 'block';
    } else {
      liveSecondaryEl.style.display = 'none';
    }
    liveKeyBadgeEl.textContent = `${t.hudKeyPrefix}: ${keyText}`;
    liveConfEl.textContent =
      stats.status === 'paused' ? t.pausedLabel : t.hudConfidence(Math.round(c.confidence * 100));
  } else {
    liveChordBoxEl.classList.add('hidden');
  }

  if (stats.recentProgression.length > 0) {
    progLabelEl.classList.remove('hidden');
    progChipsEl.innerHTML = '';
    stats.recentProgression.forEach((entry, idx) => {
      const chip = document.createElement('span');
      chip.className =
        idx === stats.recentProgression.length - 1 ? 'prog-chip latest' : 'prog-chip';
      chip.textContent = formatPrimary(entry.root, entry.quality, entry.confidence, effectiveKey);
      progChipsEl.appendChild(chip);
    });
  } else {
    progLabelEl.classList.add('hidden');
    progChipsEl.innerHTML = `<span class="muted">${
      stats.status === 'paused' ? t.pausedLabel : t.listeningHint
    }</span>`;
  }
}

async function getActiveTabId(): Promise<number | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id ?? null;
}

async function pollStats(): Promise<void> {
  const tabId = await getActiveTabId();
  if (!tabId) {
    renderStats(null);
    return;
  }
  try {
    const res = (await chrome.tabs.sendMessage(tabId, {
      type: 'GET_CHORD_STATS',
    })) as ChordStatsSnapshot;
    renderStats(res);
  } catch {
    renderStats(null);
  }
}

function setPitchShift(nextVal: number): void {
  const clamped = clampSemitones(nextVal);
  activeSettings.pitchShiftSemitones = clamped;
  updatePitchControlsUI();
  void saveSettings({ pitchShiftSemitones: clamped });
}

selLang.addEventListener('change', () => {
  const lang = normalizeLanguage(selLang.value);
  applyLanguage(lang);
  renderStats(currentStats);
  void saveSettings({ language: lang });
});

chkEnabled.addEventListener('change', () => {
  void saveSettings({ enabled: chkEnabled.checked });
});

btnNotClassic.addEventListener('click', () => {
  syncNotationButtons('classic');
  void saveSettings({ notation: 'classic' }).then(() => renderStats(currentStats));
});

btnNotRoman.addEventListener('click', () => {
  syncNotationButtons('roman');
  void saveSettings({ notation: 'roman' }).then(() => renderStats(currentStats));
});

selClassicStyle.addEventListener('change', () => {
  const style = selClassicStyle.value as ClassicStyle;
  activeSettings.classicStyle = style;
  populateKeyLockOptions();
  updatePitchControlsUI();
  renderStats(currentStats);
  void saveSettings({ classicStyle: style });
});

chkSecondary.addEventListener('change', () => {
  void saveSettings({ showSecondary: chkSecondary.checked }).then(() => renderStats(currentStats));
});

selKeyLock.addEventListener('change', () => {
  lastTargetKeySig = '';
  void saveSettings({ keyLock: selKeyLock.value }).then(() => {
    updatePitchControlsUI();
    renderStats(currentStats);
  });
});

btnPitchMinus.addEventListener('click', () => {
  setPitchShift(activeSettings.pitchShiftSemitones - 1);
});

btnPitchPlus.addEventListener('click', () => {
  setPitchShift(activeSettings.pitchShiftSemitones + 1);
});

btnPitchReset.addEventListener('click', () => {
  setPitchShift(0);
});

selTargetKey.addEventListener('change', () => {
  setPitchShift(Number(selTargetKey.value));
});

chkHud.addEventListener('change', () => {
  void saveSettings({ showHud: chkHud.checked });
});

chkChroma.addEventListener('change', () => {
  void saveSettings({ showChromaBars: chkChroma.checked });
});

chkExt.addEventListener('change', () => {
  void saveSettings({ includeExtensions: chkExt.checked });
});

selSmoothing.addEventListener('change', () => {
  void saveSettings({ smoothing: selSmoothing.value as SmoothingPreset });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.ytChordsSettings?.newValue) {
    applySettingsToControls(changes.ytChordsSettings.newValue as Partial<ExtensionSettings>);
    renderStats(currentStats);
  }
});

btnReset.addEventListener('click', async () => {
  const tabId = await getActiveTabId();
  if (!tabId) return;
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'RESET_CHORD_STATS' });
    await pollStats();
  } catch {
    // Ignore
  }
});

function downloadBlob(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function formatTimeSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

btnExportTxt.addEventListener('click', () => {
  if (!currentStats) return;
  const effectiveKey = resolveEffectiveKey(currentStats);
  const lines = [
    `Title: ${currentStats.videoTitle || currentStats.url}`,
    `URL: ${currentStats.url}`,
    `Key: ${formatKeyName(effectiveKey, activeSettings.classicStyle)}`,
    `Pitch shift: ${activeSettings.pitchShiftSemitones} st`,
    `Notation: ${activeSettings.notation}`,
    '',
    ...currentStats.timeline.map((e) => {
      const classic = formatClassicChord(
        { root: e.root, quality: e.quality, confidence: e.confidence },
        effectiveKey,
        activeSettings.classicStyle
      );
      const roman = formatRomanChord(
        { root: e.root, quality: e.quality, confidence: e.confidence },
        effectiveKey
      );
      return `[${formatTimeSec(e.videoTimeSec)}] ${
        activeSettings.notation === 'roman' ? `${roman} (${classic})` : `${classic} (${roman})`
      }`;
    }),
  ];
  downloadBlob(lines.join('\n'), `youtube-chords-${Date.now()}.txt`, 'text/plain;charset=utf-8');
});

btnExportCsv.addEventListener('click', () => {
  if (!currentStats) return;
  const effectiveKey = resolveEffectiveKey(currentStats);
  const header = 'videoTimeSec,timestamp,classic,roman,key,pitchShiftSt,confidence\n';
  const rows = currentStats.timeline
    .map((e) => {
      const classic = formatClassicChord(
        { root: e.root, quality: e.quality, confidence: e.confidence },
        effectiveKey,
        activeSettings.classicStyle
      );
      const roman = formatRomanChord(
        { root: e.root, quality: e.quality, confidence: e.confidence },
        effectiveKey
      );
      const keyStr = formatKeyName(effectiveKey, activeSettings.classicStyle);
      return `${e.videoTimeSec},${new Date(e.timestamp).toISOString()},${classic},${roman},${keyStr},${activeSettings.pitchShiftSemitones},${e.confidence}`;
    })
    .join('\n');
  downloadBlob(header + rows, `youtube-chords-${Date.now()}.csv`, 'text/csv;charset=utf-8');
});

btnExportJson.addEventListener('click', () => {
  if (!currentStats) return;
  const effectiveKey = resolveEffectiveKey(currentStats);
  const payload = {
    ...currentStats,
    effectiveKey: formatKeyName(effectiveKey, activeSettings.classicStyle),
    pitchShiftSemitones: activeSettings.pitchShiftSemitones,
    notation: activeSettings.notation,
  };
  downloadBlob(
    JSON.stringify(payload, null, 2),
    `youtube-chords-${Date.now()}.json`,
    'application/json'
  );
});

async function init(): Promise<void> {
  const res = await chrome.storage.local.get('ytChordsSettings');
  applySettingsToControls(res.ytChordsSettings as Partial<ExtensionSettings> | undefined);
  await pollStats();
  window.setInterval(() => void pollStats(), 400);
}

void init();
