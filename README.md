# ASCEND — Standalone AI Facial Harmony & Proportion Analyzer

> **"Understand Your Features. Refine Your Potential."**

**ASCEND** is a standalone **Windows 10 / 11 desktop application** built with **Electron, React, TypeScript, Vite, Tailwind CSS, Framer Motion, Recharts, and MediaPipe Face Landmarker**.

All facial tracking, geometric calculations, video frame analysis, and scoring run **100% locally on your PC** — no browser required, no cloud uploads, no external AI API keys.

---

## Download for Windows

[![Download ASCEND for Windows](https://img.shields.io/badge/Download-ASCEND%20Setup%20(.exe)-2ea44f?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/sarthakdoes/ASCEND-ai/releases/latest/download/ASCEND-Setup.exe)

**[⬇ Download the latest Windows installer (ASCEND-Setup.exe)](https://github.com/sarthakdoes/ASCEND-ai/releases/latest/download/ASCEND-Setup.exe)**

- **Requirements:** Windows 10 or Windows 11 (x64)
- **Install:** Run `ASCEND-Setup.exe` and follow the installer. It creates Desktop and Start Menu shortcuts.
- **All releases:** See the [Releases page](https://github.com/sarthakdoes/ASCEND-ai/releases) for version history and older installers.
- **Note:** The installer is not code-signed, so Windows SmartScreen may show *"Windows protected your PC"*. Click **More info → Run anyway** to continue.

---

## Key Features

- **Standalone Windows Desktop App** — Custom frameless window, multi-resolution icon, native open/save dialogs, single-instance lock, keyboard shortcuts (`Ctrl+1`–`Ctrl+7`), and NSIS installer (`ASCEND-Setup.exe`).
- **Real-Time Webcam Analysis** — Live 478-point MediaPipe Face Landmarker mesh with GPU (WebGL) acceleration & automatic CPU fallback, Rec.709 lighting diagnostics, head pose (yaw/pitch/roll) gating, framing guides, obstruction/multi-face checks, and smoothed live score updates.
- **Aspect-Ratio-Corrected Facial Geometry Engine** — Deterministic math covering Symmetry (14 bilateral midline pairs), Facial Thirds (with explicit hairline uncertainty), Facial Fifths, Eye Area (canthal tilt, palpebral fissure W:H, intercanthal spacing, IPD/face width, brow-to-lid gap), Midface (midface ratio, fWHR), Jawline & Chin, Cheekbone Balance, Nose Proportions, and Lips & Philtrum.
- **Multi-Frame Video & Photo Analyzer** — Native file picker or drag-and-drop for MP4, WebM, MOV videos (samples up to 36 evenly spaced frames, excludes low-quality frames, and aggregates via median statistics) plus JPG, PNG, WebP photos.
- **Interactive Anatomical Diagram** — Clickable SVG facial regions showing MediaPipe landmarks used, metric estimates, category scores, confidence badges, and midline/thirds/fifths overlay toggles.
- **Terminology Library** — Searchable glossary of 30+ entries clearly distinguishing anatomical definitions, geometric heuristics, internet slang (*hunter eyes*, *prey eyes*, *forward growth*), and unvalidated rating conventions (*PSL scale*, *golden ratio*).
- **Evidence-Grounded Recommendations** — Actionable guidance across Grooming, Skincare, Styling, Photography & Presentation, and Professional Advice.
- **Privacy & Responsible Design** — Mandatory 18+ adult consent gate before scoring, opt-in-only local history, temporary in-memory report snapshot (disk snapshot persistence strictly opt-in), zero identity matching, zero demographic inference, and local **PDF / PNG / JPG** report export.

---

## Requirements

- **Windows 10 or Windows 11 (x64)**
- **Development:** Node.js 20+ (tested on Node 26) and npm

---

## Installation & Development

```powershell
# 1. Install dependencies
npm install

# 2. Bundle local offline MediaPipe WASM runtime + face_landmarker.task model
npm run assets:fetch

# 3. Generate Windows application icon (.ico & .png)
npm run icon:generate

# 4. Run unit tests (Vitest)
npm test

# 5. Launch desktop app in development mode
npm run dev
```

---

## Building the Windows Installer (`ASCEND-Setup.exe`)

```powershell
# Build renderer + Electron main process + NSIS Windows installer
npm run dist:win
```

Output installer location:
`release/ASCEND-Setup.exe`

Unpacked portable directory test build:
```powershell
npm run pack:dir
```

### Publishing a new release

Pushing a version tag triggers the **Release Windows Installer** GitHub Actions workflow, which builds `ASCEND-Setup.exe` and attaches it to a GitHub Release:

```powershell
git tag v1.0.0
git push origin v1.0.0
```

You can also run the workflow manually from the **Actions** tab (`Release Windows Installer` → `Run workflow`); it publishes a release for the version in `package.json`.

---

## Offline Model Assets

`npm run assets:fetch` copies the local WASM runtime from `@mediapipe/tasks-vision/wasm` and downloads Google's `face_landmarker.task` float16 model (~3.6 MB) into `public/mediapipe/`. Both are bundled inside the Electron application package so ASCEND runs offline after installation.

---

## Architecture & Security

- `electron/main.ts` — Electron main process using privileged `app://ascend/` protocol for offline bundle loading, token-gated `ascend-media://` HTTP-Range streaming for user-selected local videos, strict CSP headers, and explicit camera permission scoping.
- `electron/preload.ts` — Minimal `contextBridge` API (`window.ascendAPI`) with `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`.
- `electron/store.ts` — Atomic local JSON storage in Windows `userData` for settings and opt-in history.
- `src/engine/` — Pure TypeScript facial landmark constants, quality gates, geometry math, weighted scoring rubric, temporal smoother, and multi-frame video aggregator.
- `METHODOLOGY.md` — Detailed explanation of landmark indices, formulas, rubric weights, and honest 2D webcam limitations.

---

## Disclaimer

ASCEND provides subjective geometric visual-harmony estimates derived from 2D facial landmarks. Results depend heavily on lighting, lens focal length, pose, facial expression, and heuristic rubric weights. ASCEND does not measure human worth, bone depth, medical conditions, ethnicity, personality, or identity.
