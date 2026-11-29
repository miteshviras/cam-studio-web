# Changelog

All notable changes to **CamStudio Web** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- **Multi-Slot Screen Sharing (Web Studio, `/camera`, & Android Signaling)**: Added per-slot **Screen** capture buttons (`src/lib/screenshare.ts`, `CameraSlotCard`, `MultiviewGrid`, `useStudioDirector`) so users can share different displays, application windows, or browser tabs simultaneously across slots `1`–`8`, added **Camera / Screen Share** mode & live switching on `/camera`, added `SOURCE_TYPE_UPDATE` + `sourceType` metadata (`server.mjs`, `types/cam-studio.ts`) so screen shares use `object-contain` scaling and `SCREEN` badges across `/` and `/multiview`, and preserved mic audio when switching sources.
- **Android APK Download (`MobileConnectModal`, `README.md`)**: Added a **Download APK** button and scannable Phone QR toggle linking directly to `Cam-Studio-Flutter`'s automated `latest-debug` GitHub Release APK, plus the app logo and **Download APK** badge in `README.md`.

### Changed
- Added explicit draft vs local-saved configuration tracking on `/settings/stt` (`Unsaved changes` / `Saved locally` indicators, **Save settings**, **Discard**, and **Load, test & save models** when changes are unsaved), clearing stale test-ready status whenever model/translation settings change.
- Synced OBS Studio output settings (`Stream Audio`, `Camera Labels`, `FX & Lower Thirds`, `Live Subtitles`, `Standby`, and `Framing`) in real time from the Director (`camstudio.obsSettings` -> `OBS_PROGRAM_STATE`) so toggling options in `ObsConnectModal` immediately updates connected OBS Browser Sources without re-pasting URLs.
- Removed all `Sparkles` icons and `✨` UI sparkles across studio components (`ProgramMonitor`, `VisualFxControlPanel`, `CameraSlotCard`, `ObsConnectModal`, and `EasyProductionStage`) in favor of standard studio icons (`Sliders`, `Bot`, `Radio`, `Tv2`).

### Fixed
- Fixed **Camera Sources -> New Window / New Tab** (`/multiview`) flickering, reloading, and failing to show camera streams: switched **New Window** to open `/multiview` cleanly in an independent window without closing/reopening on every studio timer/telemetry render, replaced **New Tab** with a native `/multiview` hyperlink, routed camera WebRTC offers exclusively to the primary Studio Director (`server.mjs`), added an 8-channel `multiview` WebRTC + DataChannel relay (`ObsPublisher`, `useStudioRelayViewer`) syncing phones, webcams, virtual cameras, and switcher commands bidirectionally across tabs/windows without inflating OBS viewer counts, and added a Web Worker background ticker in `createVirtualCameraStream` so virtual test feeds keep animating when the main tab is backgrounded.
- Made STT model loading offline-first (`_funasr_local_path` for FunASR, `local_files_only=True` fallback for Faster Whisper, language-independent RAM caching for FunASR/Whisper) and added `?mode=status` cache status reporting on `/settings/stt` so cached models load from disk without re-checking remote hubs or showing misleading first-run download messages; stopped `startStt` from opening and retrying WebSocket connections on insecure HTTP tabs.
- Fixed `copyToClipboard` failing inside top-layer `<dialog>` modals (such as `ObsConnectModal`) on non-HTTPS LAN URLs by mounting the fallback `<textarea>` inside the active open `<dialog>` rather than the inert `document.body`.
- Auto-selected the **This PC (`localhost`)** vs **Network PC** host tab in `ObsConnectModal` based on the current page hostname.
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
