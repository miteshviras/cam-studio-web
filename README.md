<div align="center">
  <img src="src/app/apple-icon.png" alt="CamStudio Web Logo" width="96" height="96" />
  <h1>CamStudio Web — 8-Camera Wireless Video Studio Switcher</h1>
  <p>
    <a href="https://github.com/miteshviras/Cam-Studio-Flutter/releases/download/latest-debug/cam-studio-debug.apk">
      <img src="https://img.shields.io/badge/Download_APK-Android_Latest-10B981?style=for-the-badge&logo=android&logoColor=white" alt="Download APK" />
    </a>
    <a href="https://github.com/miteshviras/Cam-Studio-Flutter/releases">
      <img src="https://img.shields.io/badge/All_Releases-Cam--Studio--Flutter-1D212D?style=for-the-badge&logo=github&logoColor=white" alt="All Flutter Releases" />
    </a>
  </p>
</div>

A high-performance, real-time wireless multi-camera video production switcher built with **Next.js 16 (Turbopack)**, **React 19**, **TypeScript**, **Tailwind CSS**, and low-latency **LAN WebRTC**.

CamStudio Web operates as the **Director Host Studio** where up to **8 mobile cameras** (running the companion [Cam-Studio-Flutter](https://github.com/miteshviras/Cam-Studio-Flutter) app or mobile browsers) connect wirelessly over local Wi-Fi or hotspot.

---

## 🚀 Quick Start with Docker (Single Command)

You can launch the entire production studio with a single command using Docker and Docker Compose.

### 1. Prerequisites
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows / macOS / Linux)

### 2. Start Studio with Docker Compose
Clone or navigate to the directory and run:

```bash
# Start in detached background mode with automatic build
docker compose up -d --build
```

Or using npm:
```bash
npm run docker:up
```

That's it! The container will compile the optimized Next.js production build, launch the custom WebRTC signaling server, and expose the ports:
- **Director Web Switcher**: [http://localhost:3000](http://localhost:3000)
- **Auxiliary Mobile Signaling Port**: `ws://<HOST_IP>:8080` (or `ws://<HOST_IP>:3000/ws`)

### 3. Docker Management Commands
```bash
# View live server logs (OTP pairing code & connected devices)
docker compose logs -f

# Stop the studio container
docker compose down

# Restart the container
docker compose restart
```

### 4. Docker Environment Configuration (Optional)
If running inside a Docker bridge network where you want the exact LAN IP shown on the on-screen pairing QR code and console, you can pass `PUBLIC_IP` in `docker-compose.yml`:

```yaml
environment:
  - NODE_ENV=production
  - PORT=3000
  - AUX_PORT=8080
  - PUBLIC_IP=192.168.29.8  # Your computer's local Wi-Fi IP
```

---

## 🛠️ Alternative Setup: Running Natively without Docker

### 1. Install Dependencies
```bash
npm install
```

### 2. Development Mode
```bash
npm run dev
```

### 3. Production Mode (Optimized)
```bash
npm run build
npm start
```

When started, your terminal displays:
```
======================================================
🎥 Cam Studio Web Host running!
📡 Local Web Switcher:  http://localhost:3000
📶 Network Studio URL:  http://192.168.29.8:3000
📲 Flutter Connect IP:  192.168.29.8:3000 (aux: 8080)
🔑 6-Digit Pairing OTP: [ 476783 ]
======================================================
```

---

## 📱 Connecting Mobile Camera Units

### Option A: Using the Flutter Mobile App (Recommended)

📱 **Mobile Companion App Repository**: [github.com/miteshviras/Cam-Studio-Flutter](https://github.com/miteshviras/Cam-Studio-Flutter)

The dedicated native Flutter app turns any Android or iOS device into a professional wireless studio camera unit.

[![Download APK](https://img.shields.io/badge/Download_APK-cam--studio--debug.apk-10B981?style=for-the-badge&logo=android&logoColor=white)](https://github.com/miteshviras/Cam-Studio-Flutter/releases/download/latest-debug/cam-studio-debug.apk)

- **Direct Android APK Download (GitHub Workflow Release):** [cam-studio-debug.apk (`latest-debug`)](https://github.com/miteshviras/Cam-Studio-Flutter/releases/download/latest-debug/cam-studio-debug.apk)
- **All Versioned Releases:** [Cam-Studio-Flutter Releases](https://github.com/miteshviras/Cam-Studio-Flutter/releases)

> On Android, open the downloaded `.apk` and allow **Install unknown apps** if prompted.

#### Key Mobile App Features:
- 📷 **Integrated QR Scanner**: Point camera at the Web Studio header QR code to auto-fill the host address, port, and 6-digit OTP pairing PIN instantly.
- 🔍 **mDNS Auto-Discovery**: Automatically discovers `CamStudio-Host` (`_camstudio._tcp`) on the local network without needing manual IP entry.
- 🚨 **Live Studio Tally Light**: Fullscreen border color indicating camera status (🔴 **RED** = LIVE On Air on Program PGM, 🟢 **GREEN/EMERALD** = Standby Preview PVW).
- 🔄 **Front & Back Lens Switching**: Seamlessly toggle between front selfie camera and rear wide/telephoto cameras, with flashlight torch toggle.
- ⚡ **Low-Latency Hardware-Accelerated WebRTC**: Smooth 720p 30fps video stream with dynamic bitrate adaptation.
- 🔌 **Two-Way Lifecycle Sync**: Disconnecting on mobile instantly frees the slot on the Director web switcher; removing or kicking a camera from the web console cleanly tears down the mobile stream.

#### 🚀 Mobile App Quick Start:
```bash
# Clone the Flutter companion app repository
git clone https://github.com/miteshviras/Cam-Studio-Flutter.git
cd Cam-Studio-Flutter

# Install dependencies
flutter pub get

# Run on your connected phone
flutter run --release
```

#### 📶 Connecting Phone to Web Studio:
1. Ensure both your computer and phone are connected to the same Wi-Fi network or phone mobile hotspot.
2. Open the **Cam Studio** app on your phone.
3. Tap **Join as Camera**.
4. Tap **Scan QR Code** to scan the code from the Web Studio header, or select the auto-discovered host from the list.
5. Confirm or enter the **6-digit Pairing PIN** shown in the Web Studio header.
6. Tap **Join Studio Session** — the phone camera feed immediately pairs into the next available slot (`CAM 1` to `CAM 8`)!

### Option B: Zero-Install Mobile Browser (`/camera`)
1. In the Web Studio header, click **Connect Mobile** to reveal the QR code.
2. Scan the QR code with your phone camera, or navigate to `http://<HOST_IP>:3000/camera`.
3. Enter the 6-digit PIN and tap **Connect as Camera Unit**.

### Option C: Built-in Multi-Feed Simulator
1. In the Web Studio header, click **Simulator**.
2. Instantly spawns up to 8 virtual camera feeds with SMPTE color bars, bouncing indicators, real-time timecodes, and audio tone generators to test switching without physical hardware.

---

## 🎛️ Key Features & Capabilities

### 1. Multi-Cam Screen Composition
Composite multiple camera feeds onto the Program (PGM) broadcast output:
- **`SOLO`**: Standard fullscreen 1-Up master view.
- **`PIP` (Picture-in-Picture)**: Master live stream with an inset preview feed in any corner (`Top-Left`, `Top-Right`, `Bottom-Left`, `Bottom-Right`). Click the PiP window anytime to swap/cut live.
- **`SPLIT` (2-Up Side-by-Side)**: Dual-camera view with individual LIVE and PVW tally indicators.
- **`QUAD` (4-Up 2x2 Matrix)**: 4 camera feeds displayed simultaneously with click-to-cut functionality.
- Quick-switch layout toolbar available directly above the Program Monitor.

### 2. Studio Visual Effects & Color Grading
Access the visual effects suite by clicking **`Visual FX & Auto-Director`**:
- **8 Color Grading Presets**: `Raw / Clean`, `Cinematic`, `Teal & Orange`, `Noir B&W`, `Vivid Studio`, `Warm Golden`, `Vintage VHS`, and `Cyber Neon`.
- **Image Calibration**: Real-time sliders for Brightness (50%–150%), Contrast (50%–150%), Saturation (0%–200%), and Soft Blur / Glow (0–8px).
- **Lower-Third Broadcast Banner**: Customizable speaker name and subtitle badge.
- **Watermark Bug**: Live broadcast bug (`● LIVE • CAMSTUDIO`).

### 3. Motion Detection & AI Vision Quality Auto-Director
- **Real-Time Client-Side Vision Analyzer**: Downsamples video frames to measure temporal pixel displacement (`motionScore` 0–100%) and spatial gradient variance (`clarityScore` 0–100%).
- **Live Quality Badges**: Real-time scores and motion indicators displayed on every camera card.
- **AI Auto-Director**: Automatically cuts to the camera with active motion and highest clarity score, with configurable sensitivity and minimum shot hold duration (default 4s) to prevent erratic switching.

### 4. Dual Switcher Operating Modes
- **Easy Mode**: Streamlined two-up broadcast stage with Preview (Next Up) and Program (Live On Air), Style transitions (Mix, Dip, Wipe, Stinger), and collapsible audio drawer.
- **Pro Mode**: Full 12-column broadcast switcher deck featuring Master PGM Monitor, tactile T-Bar transition fader, 4-channel audio DSP strips, and 8-channel Crosspoint hardware bus.
- **Pop-Out Multiview**: Detach the 8-channel camera grid into an independent floating window or open the dedicated `/multiview` tab for dual-monitor or multi-screen control rooms.

### 5. Live Subtitles (Local Speech-to-Text)
The `stt` container (started by `docker compose up`) transcribes the LIVE camera's audio and shows subtitles on the Program monitor. Nothing leaves your machine. Open **CC** in the header (`/settings/stt`) to turn it on and pick an engine:
- **Moonshine**: best on old CPUs (ONNX Runtime). 10 languages: en, es, ar, zh, de, ja, ko, tl, uk, vi.
- **Faster Whisper**: 99+ languages. Use `tiny`/`base` on CPU (int8); set `STT_DEVICE=cuda` with a CUDA-enabled image for float16 on an NVIDIA GPU.
- **FunASR SenseVoice**: fast Chinese, Cantonese, English, Japanese and Korean.

Only the selected model is loaded into RAM. The first use downloads it into the `stt-models` volume, so use **Load & test model** before going live. When running `npm run dev` natively, start just the sidecar with `docker compose up -d stt`.

**Translation and voice dub.** On the same page, pick a **Translate into** language to show the translation under each original line. Then pick a dub engine to speak the translation on the Program monitor in the speaker's cloned voice, with the original audio ducked.
- Translators: **Argos Translate** works offline and needs a fixed STT language. **OpenRouter** gives better quality and covers more languages, but sends subtitle text to openrouter.ai; set `OPENROUTER_API_KEY` (and optionally `OPENROUTER_MODEL`) in `.env`.
- Dub engines: **Pocket TTS** runs in real time on an old CPU and speaks en, fr, de, it, es, pt and nl. With no setup it dubs in a stock voice for the language. To clone the recorded voice, accept the terms at huggingface.co/kyutai/pocket-tts and set `HF_TOKEN` in `.env` (the cloning weights are gated). **Chatterbox Multilingual** covers 23 languages, including hi, zh, ja, ko and ar, but needs an NVIDIA GPU (`STT_DEVICE=cuda`) to keep up live.
- Record a 10 s voice sample on the settings page first. It is stored in the `stt-models` volume. The dub is heard on the monitor only, not in recordings.

### 6. OBS Studio Integration (Browser Source Clean Feed)
Click **OBS Studio** in the Web Studio header to configure and copy clean Browser Source URLs for OBS Studio:
- **Master Program Output (`/obs`)**: Frameless 16:9 feed carrying your active live camera, multi-cam compositions (`SOLO`, `PIP`, `SPLIT`, `QUAD`), Visual FX grading, Lower-Thirds, Watermark, Live Subtitles, and switched Program audio.
- **Individual Camera Slots (`/obs?slot=1` .. `/obs?slot=8`)**: Output any single camera slot as its own OBS Browser Source for multi-scene OBS setups.
- **Real-Time Live Output Controls**: Toggling **Stream Audio**, **Camera Labels**, **FX & Lower Thirds**, **Live Subtitles (CC)**, **Standby** (`transparent`, `black`, `slate`), or **Framing** (`Fit`, `Fill 16:9`) inside the **OBS Studio** dialog updates all connected OBS Browser Sources in real time without re-pasting URLs. (Optional per-URL query overrides like `?standby=slate&audio=0&lock=1` can still lock an individual source.) Keep the CamStudio Director tab open while streaming or recording in OBS Studio.

---

## 🔌 Network & Port Mapping

| Port | Protocol | Purpose |
| :--- | :--- | :--- |
| **`3000`** | `HTTP / WebSocket` | Director Web Switcher UI, REST API (`/api/studio-info`), Web Camera (`/camera`), Multiview (`/multiview`), and Primary WebSocket signaling. |
| **`8080`** | `WebSocket` | Dedicated auxiliary WebSocket listener for companion Flutter app auto-connections. |
| **`5353`** | `UDP (mDNS)` | Local Bonjour discovery (`_camstudio._tcp`). |
| **`8765`** | `WebSocket` | STT sidecar (localhost only). Browsers reach it through `/stt` on the studio port. |

---

## 🛡️ LAN WebRTC Signaling Protocol

| Signal Type | Description |
| :--- | :--- |
| `JOIN_REQUEST` | Camera authenticates with OTP, deviceId, deviceName |
| `JOIN_RESPONSE` | Host assigns slot (1–8) or returns error (`INVALID_OTP`, `ROOM_FULL`) |
| `WEBRTC_OFFER` | Camera sends SDP offer for LAN WebRTC stream |
| `WEBRTC_ANSWER` | Host creates WebRTC answer to receive audio & video tracks |
| `ICE_CANDIDATE` | Bidirectional ICE candidate exchange across LAN |
| `SET_STREAM_PROFILE` | Commands camera to switch between `PROGRAM` (720p 30fps) and `PREVIEW` (360p 20fps) |
| `TALLY_STATE` | Broadcasts live camera ID (tally border red vs emerald) |
| `RENAME_DEVICE` | Bidirectional device renaming synchronized in real-time |
| `CAMERA_LIST_UPDATE` | State synchronization across all 8 camera channels |
| `DISCONNECT` | Graceful peer teardown and slot release |

---

## 📄 License
MIT License. Created for high-performance multi-camera live video production.
