# YouTube Chords AI (Chrome Extension MV3)

Chrome extension (Manifest V3) that detects musical chords and song key in real time on YouTube videos — and lets you shift the song's audio pitch/key in real time while preserving tempo, running 100% locally in your browser.

## Features (v1.1.0)

- **Classic & Roman Numeral Notation**: instant 1-click toggle directly on the YouTube player HUD or in the popup between:
  - **Classic**: standard chord symbols (`C`, `Am`, `F`, `G7`) with optional Solfège labels (`Do`, `Lam`, `Fa`, `Sol7`)
  - **Roman**: scale-degree numerals (`I`, `vi`, `IV`, `V7`) computed relative to the detected or locked key
- **Real-time Audio Key / Pitch Shift (`-12` to `+12` semitones)**:
  - Tempo-preserving local `AudioWorklet` pitch shifter (`public/pitch-worklet.js`).
  - Increment/decrement by `1` semitone (`-` / `+`) right on the YouTube HUD or popup, pick a **Target Key** directly from a dropdown, or reset to `0 (Original)` anytime.
  - The chord & key detector updates automatically to match the shifted audio.
- **Auto Key Detection + Key Reference Lock**: estimates Major/Minor key via Krumhansl-Schmuckler profiles (with optional manual key reference lock for Roman numerals).
- **Live Player HUD**: shows primary chord, optional secondary notation underneath, detected key, pitch controls, recent chord progression chips, and a 12-note live chroma meter.
- **Export**: save detected chord progressions as `TXT`, `CSV`, or `JSON`.
- **Multi-language**: English (default), Romanian (`Română`), and French (`Français`).
- **100% Local**: zero audio leaves your device; no external servers.

## Build & Install

```bash
npm install
npm run build
```

Load `dist/` via `chrome://extensions` → **Developer mode** → **Load unpacked**, or upload `../youtube-chords-extension-v1.1.0.zip` to the Chrome Web Store.
