# Changelog

All notable changes to **CamStudio Web** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- **Android APK Download (`MobileConnectModal`, `README.md`)**: Added a **Download APK** button and scannable Phone QR toggle linking directly to `Cam-Studio-Flutter`'s automated `latest-debug` GitHub Release APK, plus the app logo and **Download APK** badge in `README.md`.

### Changed
- Removed all `Sparkles` icons and `✨` UI sparkles across studio components (`ProgramMonitor`, `VisualFxControlPanel`, `CameraSlotCard`, `ObsConnectModal`, and `EasyProductionStage`) in favor of standard studio icons (`Sliders`, `Bot`, `Radio`, `Tv2`).

### Fixed
- Fixed `null === null` camera slot matching when `liveCameraId` or `previewCameraId` was `null`, which falsely showed `CAM 1` as `LIVE` / `CONNECTING LIVE FEED` when no cameras were connected; added an actionable **No Cameras Connected** onboarding slate with quick **Connect Phone** and **Start Simulator** actions in both Easy and Pro Program monitors.
- Persisted the Easy / Pro switcher mode (`camstudio.uiMode`) in `localStorage` via `useSyncExternalStore` so reopening or refreshing the studio restores the last selected mode instead of resetting to Easy mode.

## [0.2.0] - 2026-11-29

### Added
- **OBS Studio Browser Source Output (`/obs`)**: Added a chromeless, full-viewport output route (`src/app/obs/page.tsx`, `src/components/studio/ObsOutputView.tsx`) built for OBS Studio Browser Sources, supporting both the switched Master Program feed (`/obs`) and individual camera slots (`/obs?slot=1`–`/obs?slot=8`).
- **Direct Director-to-OBS WebRTC Relay (`src/lib/obs-publisher.ts`, `server.mjs`)**: Added WebSocket role `role=obs` and `ObsPublisher` fixed-transceiver WebRTC forwarding (4 video channels + 1 audio channel for Program, 1 video + 1 audio for individual slots) using `RTCRtpSender.replaceTrack()` for low-latency switching across phones, local webcams, and simulator feeds without background-tab canvas throttling, including `.local` mDNS + LAN IPv4 ICE fallbacks.
- **Multi-Cam, FX & Subtitle Sync in OBS**: Synced `SOLO`, `PIP`, `SPLIT`, and `QUAD` compositions, CSS color-grading filters, Lower-Third banners, watermark bug, and live subtitles (`OBS_PROGRAM_STATE` / `OBS_SUBTITLE_STATE`) from the Director to `/obs`, with URL toggles (`?audio=1|0`, `?fx=1|0`, `?cc=1|0`, `?labels=0|1`, `?fit=contain|cover`, `?standby=transparent|black|slate`).
- **OBS Connect Dialog & Header Indicator (`src/components/studio/ObsConnectModal.tsx`, `src/components/studio/StudioHeader.tsx`)**: Added an accessible native `<dialog>` setup modal with live connected-source badges, localhost/LAN URL builder, per-slot quick copy buttons, and 4-step OBS Studio setup instructions, plus a live `OBS (<count>)` status button in the studio header.
- **Shared Video FX Filter Helper (`src/lib/video-fx.ts`)**: Extracted `computeVideoFilterCss` for reuse across `ProgramMonitor` and `ObsOutputView`.
- **Documentation**: Added OBS Studio Browser Source setup documentation to `README.md`.

### Fixed
- Avoided SSR/client hydration mismatches in `ObsConnectModal` by reading `window.location` origin details via `useSyncExternalStore`.
- Enabled genuine alpha transparency on `/obs?standby=transparent` via `html.obs-transparent` styling in `src/app/globals.css`.

## [0.1.0] - 2026-11-26

### Added
- **8-Camera Wireless Studio Switcher**: Built Next.js 16 + custom HTTP/HTTPS/WebSocket signaling server (`server.mjs`) with 6-digit OTP pairing, mDNS (`_camstudio._tcp`) discovery, QR code onboarding (`MobileConnectModal`), mobile browser camera unit (`/camera`), and SMPTE virtual simulator feeds.
- **Easy & Pro Switcher Modes**: Added two-up `EasyProductionStage` and 12-column `ProgramMonitor` + `TransitionConsole` with T-bar fader, `CUT`/`AUTO` transitions, recording (`MediaRecorder`), snapshots, and pop-out/dedicated `/multiview` grid.
- **Multi-Cam Layouts, Visual FX & AI Auto-Director**: Added `SOLO`, `PIP`, `SPLIT`, and `QUAD` compositions, 8 color grading presets, calibration sliders, lower-thirds, watermark bug, and client-side `VisionAnalyzer` motion/clarity scoring.
- **Local Webcam Support**: Added local USB/built-in webcam capture (`src/lib/webcam.ts`) directly into studio slots.
- **Live Subtitles, Translation & Dubbing Sidecar (`stt/`)**: Added Dockerized local STT (`Moonshine`, `Faster Whisper`, `FunASR SenseVoice`), offline/LLM subtitle translation (`Argos Translate`, `OpenRouter`), and voice-cloned audio dubbing (`Pocket TTS`, `Chatterbox Multilingual`).
- **Containerization**: Added `Dockerfile` and `docker-compose.yml` for studio + STT sidecar deployment.

[Unreleased]: https://github.com/miteshviras/cam-studio-web/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/miteshviras/cam-studio-web/compare/f4e08a8...v0.2.0
[0.1.0]: https://github.com/miteshviras/cam-studio-web/compare/f9f7b03...f4e08a8
