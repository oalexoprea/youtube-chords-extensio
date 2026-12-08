# Privacy Policy — YouTube Chords AI

**Last updated:** December 8, 2026

YouTube Chords AI runs **100% locally inside your browser** using the Web Audio API and an offline `AudioWorklet`.

## Data Collection and Processing

- **No audio streams, frequency data, pitch-shifted audio, detected chords, or viewing history are collected, stored remotely, or transmitted** to any external server or third party.
- User preferences (notation mode, classic style, audio pitch shift semitones, key lock, HUD toggles, smoothing preset, and language) are stored strictly locally in your browser via `chrome.storage.local`.
- Exported `TXT`, `CSV`, and `JSON` chord logs are generated locally on your device only when you explicitly click an export button.

## Permissions

- `storage`: used solely to persist your local extension preferences.
- `https://www.youtube.com/*`: used solely to analyze/transpose video audio locally and render the chord HUD on the YouTube player.
