import { ChordDetectorEngine } from './audioChords';
import { getStrings, normalizeLanguage } from './i18n';
import {
  formatClassicChord,
  formatKeyName,
  formatRomanChord,
  getNoteName,
  parseKeyId,
  prefersFlats,
  type DetectedChord,
  type KeySignature,
} from './musicTheory';
import {
  DEFAULT_SETTINGS,
  type ChordStatsSnapshot,
  type ChordTimelineEntry,
  type ExtensionSettings,
} from './shared';

let settings: ExtensionSettings = { ...DEFAULT_SETTINGS };
const engine = new ChordDetectorEngine();

let currentVideo: HTMLVideoElement | null = null;
let hudEl: HTMLDivElement | null = null;
let loopTimer: number | null = null;

let lastVideoUrl = location.href;
let currentStatus: ChordStatsSnapshot['status'] = 'waiting';
let lastError = '';
let captureMethod: ChordStatsSnapshot['captureMethod'] = 'none';
let pitchActive = false;
let currentChord: DetectedChord | null = null;
let detectedKey: KeySignature = { root: 0, mode: 'major' };
let keyConfidence = 0;
let lastChroma: number[] = new Array<number>(12).fill(0);
let timeline: ChordTimelineEntry[] = [];
let recentProgression: ChordTimelineEntry[] = [];
let lastRecordedChordSig = '';
let lastRecordedAt = 0;
let lastAppliedPitch = 0;
let lastHudKeySelectSig = '';

function clampSemitones(val: number): number {
  return Math.max(-12, Math.min(12, Math.round(val)));
}

function findPrimaryVideo(): HTMLVideoElement | null {
  const candidates = Array.from(
    document.querySelectorAll<HTMLVideoElement>(
      'video.html5-main-video, #movie_player video, ytd-reel-video-renderer[is-active] video, video'
    )
  );
  if (!candidates.length) return null;

  const scored = candidates
    .map((v) => {
      const r = v.getBoundingClientRect();
      const area = r.width * r.height;
      const inView = r.width > 120 && r.height > 120 && r.bottom > 0 && r.right > 0;
      const ready = v.readyState >= 1;
      const playing = !v.paused && !v.ended;
      const score =
        (playing ? 1_000_000 : 0) +
        (ready ? 100_000 : 0) +
        (inView ? 10_000 : 0) +
        area;
      return { v, score, inView };
    })
    .filter((x) => x.inView)
    .sort((a, b) => b.score - a.score);

  return scored[0]?.v || null;
}

function getOriginalDetectedKey(): KeySignature {
  const shift = clampSemitones(settings.pitchShiftSemitones);
  return {
    root: (((detectedKey.root - shift) % 12) + 12) % 12,
    mode: detectedKey.mode,
  };
}

function getBaseOriginalKey(): KeySignature {
  const locked = parseKeyId(settings.keyLock);
  if (locked) return locked;
  return getOriginalDetectedKey();
}

function resolveEffectiveKey(): KeySignature {
  const locked = parseKeyId(settings.keyLock);
  if (locked) {
    const shift = clampSemitones(settings.pitchShiftSemitones);
    return {
      root: (((locked.root + shift) % 12) + 12) % 12,
      mode: locked.mode,
    };
  }
  return detectedKey;
}

function getVideoTitle(): string {
  const h1 = document.querySelector<HTMLElement>(
    'h1.ytd-watch-metadata yt-formatted-string, #title h1'
  );
  return h1?.innerText?.trim() || document.title.replace(' - YouTube', '').trim();
}

function applyPitchChange(nextPitchRaw: number): void {
  const nextPitch = clampSemitones(nextPitchRaw);
  const delta = nextPitch - lastAppliedPitch;
  settings.pitchShiftSemitones = nextPitch;
  lastAppliedPitch = nextPitch;

  if (delta !== 0) {
    engine.shiftStateBySemitones(delta);
    const updated = engine.getDetectedKey();
    detectedKey = updated.key;
    if (currentChord) {
      currentChord = {
        ...currentChord,
        root: (((currentChord.root + delta) % 12) + 12) % 12,
      };
    }
  }
}

function syncPitchBarOnHUD(el: HTMLDivElement): void {
  const t = getStrings(settings.language);
  const shift = clampSemitones(settings.pitchShiftSemitones);

  const minusBtn = el.querySelector('[data-pitch="-1"]') as HTMLButtonElement | null;
  const plusBtn = el.querySelector('[data-pitch="+1"]') as HTMLButtonElement | null;
  const resetPill = el.querySelector('[data-pitch="reset"]') as HTMLButtonElement | null;
  const keySelect = el.querySelector('#yt-chords-hud-target-key') as HTMLSelectElement | null;

  if (minusBtn) minusBtn.title = t.hudPitchMinusTitle;
  if (plusBtn) plusBtn.title = t.hudPitchPlusTitle;
  if (resetPill) {
    const sign = shift > 0 ? `+${shift}` : String(shift);
    resetPill.textContent = `${sign}${t.pitchUnitShort}`;
    resetPill.title = t.hudPitchResetTitle;
    resetPill.classList.toggle('shifted', shift !== 0);
  }

  if (keySelect && document.activeElement !== keySelect) {
    keySelect.title = t.hudTargetKeyTitle;
    const origKey = getBaseOriginalKey();
    const sig = `${settings.language}:${settings.classicStyle}:${origKey.root}:${origKey.mode}:${shift}`;
    if (sig !== lastHudKeySelectSig || keySelect.options.length === 0) {
      lastHudKeySelectSig = sig;
      const modeLabels = { major: t.majorLabel, minor: t.minorLabel };
      const origStr = formatKeyName(origKey, settings.classicStyle, modeLabels);
      keySelect.innerHTML = '';

      const origOpt = document.createElement('option');
      origOpt.value = '0';
      origOpt.textContent = t.pitchOriginalOpt(origStr);
      keySelect.appendChild(origOpt);

      for (const delta of [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6]) {
        const targetRoot = (((origKey.root + delta) % 12) + 12) % 12;
        const keyStr = formatKeyName(
          { root: targetRoot, mode: origKey.mode },
          settings.classicStyle,
          modeLabels
        );
        const sign = delta > 0 ? `+${delta}` : String(delta);
        const opt = document.createElement('option');
        opt.value = String(delta);
        opt.textContent = `${keyStr} (${sign})`;
        keySelect.appendChild(opt);
      }

      if (shift < -5 || shift > 6) {
        const targetRoot = (((origKey.root + shift) % 12) + 12) % 12;
        const keyStr = formatKeyName(
          { root: targetRoot, mode: origKey.mode },
          settings.classicStyle,
          modeLabels
        );
        const sign = shift > 0 ? `+${shift}` : String(shift);
        const extraOpt = document.createElement('option');
        extraOpt.value = String(shift);
        extraOpt.textContent = `${keyStr} (${sign})`;
        keySelect.appendChild(extraOpt);
      }
      keySelect.value = String(shift);
    }
  }
}

function applyHUDLabels(el: HTMLDivElement): void {
  const t = getStrings(settings.language);
  const titleEl = el.querySelector('#yt-chords-hud-title');
  if (titleEl) titleEl.textContent = t.hudTitle;

  const toggleGroup = el.querySelector('#yt-chords-toggle');
  if (toggleGroup) toggleGroup.setAttribute('title', t.hudToggleTitle);

  const btnClassic = el.querySelector('[data-not="classic"]') as HTMLButtonElement | null;
  const btnRoman = el.querySelector('[data-not="roman"]') as HTMLButtonElement | null;
  if (btnClassic) {
    btnClassic.textContent = t.hudClassicChip;
    btnClassic.classList.toggle('active', settings.notation === 'classic');
  }
  if (btnRoman) {
    btnRoman.textContent = t.hudRomanChip;
    btnRoman.classList.toggle('active', settings.notation === 'roman');
  }

  const resetBtn = el.querySelector('[data-act="reset"]') as HTMLButtonElement | null;
  if (resetBtn) {
    resetBtn.title = t.hudResetTitle;
  }
  const collapseBtn = el.querySelector('[data-act="collapse"]') as HTMLButtonElement | null;
  if (collapseBtn) {
    collapseBtn.title = t.hudCollapseTitle;
  }
  syncPitchBarOnHUD(el);
}

function ensureHUD(video: HTMLVideoElement): void {
  const player =
    video.closest('#movie_player') ||
    video.closest('ytd-player') ||
    video.parentElement;
  if (!player) return;

  if (hudEl && hudEl.isConnected && hudEl.parentElement === player) {
    hudEl.style.display = settings.showHud && settings.enabled ? 'block' : 'none';
    applyHUDLabels(hudEl);
    return;
  }

  hudEl?.remove();
  hudEl = document.createElement('div');
  hudEl.className = 'yt-chords-hud';
  hudEl.innerHTML = `
    <div class="yt-chords-hud-head">
      <span class="yt-chords-hud-title" id="yt-chords-hud-title"></span>
      <div class="yt-chords-hud-actions">
        <div class="yt-chords-pill-toggle" id="yt-chords-toggle">
          <button type="button" class="yt-chords-pill-btn" data-not="classic"></button>
          <button type="button" class="yt-chords-pill-btn" data-not="roman"></button>
        </div>
        <button type="button" class="yt-chords-icon-btn" data-act="reset">↺</button>
        <button type="button" class="yt-chords-icon-btn" data-act="collapse">–</button>
      </div>
    </div>
    <div class="yt-chords-hud-body">
      <div id="yt-chords-hud-live"></div>
      <div class="yt-chords-pitch-bar" id="yt-chords-pitch-bar">
        <div class="yt-chords-stepper">
          <button type="button" class="yt-chords-step-btn" data-pitch="-1">–</button>
          <button type="button" class="yt-chords-pitch-pill" data-pitch="reset">0st</button>
          <button type="button" class="yt-chords-step-btn" data-pitch="+1">+</button>
        </div>
        <select class="yt-chords-key-select" id="yt-chords-hud-target-key"></select>
      </div>
      <div id="yt-chords-hud-extra"></div>
    </div>
  `;
  lastHudKeySelectSig = '';
  applyHUDLabels(hudEl);

  hudEl.querySelectorAll<HTMLButtonElement>('[data-not]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nextNot = btn.dataset.not === 'roman' ? 'roman' : 'classic';
      settings.notation = nextNot;
      void chrome.storage.local.set({ ytChordsSettings: settings });
      if (hudEl) applyHUDLabels(hudEl);
      updateHUD();
    });
  });

  hudEl.querySelector('[data-pitch="-1"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    applyPitchChange(settings.pitchShiftSemitones - 1);
    void chrome.storage.local.set({ ytChordsSettings: settings });
    if (hudEl) syncPitchBarOnHUD(hudEl);
    updateHUD();
  });

  hudEl.querySelector('[data-pitch="+1"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    applyPitchChange(settings.pitchShiftSemitones + 1);
    void chrome.storage.local.set({ ytChordsSettings: settings });
    if (hudEl) syncPitchBarOnHUD(hudEl);
    updateHUD();
  });

  hudEl.querySelector('[data-pitch="reset"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    applyPitchChange(0);
    void chrome.storage.local.set({ ytChordsSettings: settings });
    if (hudEl) syncPitchBarOnHUD(hudEl);
    updateHUD();
  });

  const targetKeySelect = hudEl.querySelector('#yt-chords-hud-target-key') as HTMLSelectElement | null;
  targetKeySelect?.addEventListener('click', (e) => e.stopPropagation());
  targetKeySelect?.addEventListener('change', (e) => {
    e.stopPropagation();
    const val = Number(targetKeySelect.value);
    applyPitchChange(val);
    void chrome.storage.local.set({ ytChordsSettings: settings });
    if (hudEl) syncPitchBarOnHUD(hudEl);
    updateHUD();
  });

  hudEl.querySelector('[data-act="reset"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    resetStats();
  });

  hudEl.querySelector('[data-act="collapse"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    hudEl?.classList.toggle('collapsed');
  });

  if (getComputedStyle(player).position === 'static') {
    (player as HTMLElement).style.position = 'relative';
  }
  player.appendChild(hudEl);
  hudEl.style.display = settings.showHud && settings.enabled ? 'block' : 'none';
}

function formatChordByNotation(
  chord: DetectedChord,
  key: KeySignature,
  notation: 'classic' | 'roman'
): string {
  return notation === 'roman'
    ? formatRomanChord(chord, key)
    : formatClassicChord(chord, key, settings.classicStyle);
}

function updateHUD(): void {
  if (!hudEl || !settings.showHud || !settings.enabled) return;
  const liveEl = hudEl.querySelector('#yt-chords-hud-live') as HTMLElement | null;
  const extraEl = hudEl.querySelector('#yt-chords-hud-extra') as HTMLElement | null;
  if (!liveEl || !extraEl) return;

  syncPitchBarOnHUD(hudEl);

  const t = getStrings(settings.language);
  const effectiveKey = resolveEffectiveKey();
  const keyStr = formatKeyName(effectiveKey, settings.classicStyle, {
    major: t.majorLabel,
    minor: t.minorLabel,
  });

  if (lastError) {
    liveEl.innerHTML = `<div class="yt-chords-status" style="color:#fda4af;">${t.errorPrefix}: ${lastError}</div>`;
    extraEl.innerHTML = '';
    return;
  }

  if (!currentChord) {
    const msg = currentStatus === 'paused' ? t.hudPaused : t.hudWaiting;
    liveEl.innerHTML = `<div class="yt-chords-status">${msg}</div>`;
    extraEl.innerHTML = '';
    return;
  }

  const primary = formatChordByNotation(currentChord, effectiveKey, settings.notation);
  const altNotation = settings.notation === 'roman' ? 'classic' : 'roman';
  const secondary = settings.showSecondary
    ? formatChordByNotation(currentChord, effectiveKey, altNotation)
    : '';
  const confText =
    currentStatus === 'paused'
      ? t.hudPaused
      : t.hudConfidence(Math.round(currentChord.confidence * 100));

  liveEl.innerHTML = `
    <div class="yt-chords-main-box">
      <div>
        <div class="yt-chords-primary">${primary}</div>
        ${secondary ? `<div class="yt-chords-secondary">${secondary}</div>` : ''}
      </div>
      <div class="yt-chords-meta">
        <span class="yt-chords-key-badge">${t.hudKeyPrefix}: ${keyStr}</span>
        <span class="yt-chords-conf">${confText}</span>
      </div>
    </div>
  `;

  const trailHtml = recentProgression
    .map((entry, idx) => {
      const lbl = formatChordByNotation(
        { root: entry.root, quality: entry.quality, confidence: entry.confidence },
        effectiveKey,
        settings.notation
      );
      return `<span class="${
        idx === recentProgression.length - 1 ? 'yt-chords-chip latest' : 'yt-chords-chip'
      }">${lbl}</span>`;
    })
    .join('');

  let chromaHtml = '';
  if (settings.showChromaBars) {
    const flats = prefersFlats(effectiveKey);
    const cols = lastChroma
      .map((val, pc) => {
        const h = Math.max(8, Math.round(val * 100));
        const noteLbl = getNoteName(pc, flats, 'letter');
        return `
          <div class="yt-chords-chroma-col">
            <div class="yt-chords-chroma-bar" style="height:${h}%"></div>
            <div class="yt-chords-chroma-lbl">${noteLbl}</div>
          </div>
        `;
      })
      .join('');
    chromaHtml = `<div class="yt-chords-chroma">${cols}</div>`;
  }

  extraEl.innerHTML = `
    ${trailHtml ? `<div class="yt-chords-trail">${trailHtml}</div>` : ''}
    ${chromaHtml}
  `;
}

function resetStats(): void {
  engine.reset();
  currentStatus = 'waiting';
  lastError = '';
  currentChord = null;
  detectedKey = { root: 0, mode: 'major' };
  keyConfidence = 0;
  lastChroma = new Array<number>(12).fill(0);
  timeline = [];
  recentProgression = [];
  lastRecordedChordSig = '';
  lastRecordedAt = 0;
  lastHudKeySelectSig = '';
  updateHUD();
}

function processTick(): void {
  if (location.href !== lastVideoUrl) {
    lastVideoUrl = location.href;
    resetStats();
  }

  if (!settings.enabled) {
    currentStatus = 'disabled';
    if (hudEl) hudEl.style.display = 'none';
    return;
  }

  const video = findPrimaryVideo();
  if (!video) {
    currentStatus = 'waiting';
    return;
  }

  currentVideo = video;
  ensureHUD(video);

  if (video.paused || video.ended) {
    currentStatus = 'paused';
    updateHUD();
    return;
  }

  try {
    const res = engine.process(video, {
      includeExtensions: settings.includeExtensions,
      smoothing: settings.smoothing,
      pitchShiftSemitones: settings.pitchShiftSemitones,
    });
    captureMethod = res.method;
    pitchActive = res.pitchActive;
    lastChroma = res.chroma;
    detectedKey = res.key;
    keyConfidence = res.keyConfidence;
    lastError = res.pitchError || '';

    if (res.active && res.chord) {
      currentStatus = 'ok';
      currentChord = res.chord;

      const sig = `${res.chord.root}:${res.chord.quality}`;
      const now = Date.now();
      if (sig !== lastRecordedChordSig || now - lastRecordedAt >= 4000) {
        lastRecordedChordSig = sig;
        lastRecordedAt = now;
        const entry: ChordTimelineEntry = {
          videoTimeSec: Number(video.currentTime.toFixed(1)),
          timestamp: now,
          root: res.chord.root,
          quality: res.chord.quality,
          confidence: Number(res.chord.confidence.toFixed(3)),
          key: resolveEffectiveKey(),
        };
        timeline.push(entry);
        if (timeline.length > 3600) timeline.shift();

        recentProgression.push(entry);
        if (recentProgression.length > 7) recentProgression.shift();
      }
    } else if (!lastError) {
      currentStatus = 'waiting';
    } else {
      currentStatus = 'error';
    }
  } catch (err) {
    currentStatus = 'error';
    lastError = err instanceof Error ? err.message.slice(0, 70) : String(err);
  }

  updateHUD();
}

async function loadSettings(): Promise<void> {
  try {
    const res = await chrome.storage.local.get('ytChordsSettings');
    const raw = res.ytChordsSettings as Partial<ExtensionSettings> | undefined;
    if (raw) {
      settings = {
        ...DEFAULT_SETTINGS,
        ...raw,
        language: normalizeLanguage(raw.language ?? DEFAULT_SETTINGS.language),
        pitchShiftSemitones: clampSemitones(
          raw.pitchShiftSemitones ?? DEFAULT_SETTINGS.pitchShiftSemitones
        ),
      };
      lastAppliedPitch = settings.pitchShiftSemitones;
    }
  } catch {
    // Fallback to defaults
  }
}

function startLoop(): void {
  if (loopTimer !== null) window.clearInterval(loopTimer);
  loopTimer = window.setInterval(() => {
    processTick();
  }, 100);
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.ytChordsSettings?.newValue) {
    const raw = changes.ytChordsSettings.newValue as Partial<ExtensionSettings>;
    const nextPitch = clampSemitones(
      raw.pitchShiftSemitones ?? DEFAULT_SETTINGS.pitchShiftSemitones
    );
    settings = {
      ...DEFAULT_SETTINGS,
      ...raw,
      language: normalizeLanguage(raw.language ?? DEFAULT_SETTINGS.language),
      pitchShiftSemitones: nextPitch,
    };
    if (nextPitch !== lastAppliedPitch) {
      applyPitchChange(nextPitch);
    }
    if (currentVideo) {
      ensureHUD(currentVideo);
    } else if (hudEl) {
      hudEl.style.display = settings.showHud && settings.enabled ? 'block' : 'none';
    }
    updateHUD();
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'GET_CHORD_STATS') {
    const snap: ChordStatsSnapshot = {
      videoTitle: getVideoTitle(),
      url: location.href,
      status: currentStatus,
      errorMessage: lastError,
      captureMethod,
      pitchShiftSemitones: settings.pitchShiftSemitones,
      pitchActive,
      currentChord,
      detectedKey,
      originalDetectedKey: getOriginalDetectedKey(),
      keyConfidence,
      chroma: lastChroma,
      recentProgression,
      timeline,
    };
    sendResponse(snap);
    return true;
  }
  if (msg?.type === 'RESET_CHORD_STATS') {
    resetStats();
    sendResponse({ ok: true });
    return true;
  }
  return false;
});

window.addEventListener('yt-navigate-finish', () => {
  lastVideoUrl = location.href;
  resetStats();
});

async function main(): Promise<void> {
  await loadSettings();
  startLoop();
}

void main();
