# CamStudio Web — 8-Camera Wireless Video Studio Switcher

A high-performance, real-time wireless multi-camera video production switcher built in **Next.js 16** (App Router, React 19, TypeScript, Tailwind CSS, WebRTC).

It functions as the **Director Host Studio** where up to **8 mobile cameras** (running the companion [Cam-Studio-Flutter](file:///C:/Users/mitesh/StudioProjects/Cam-Studio-Flutter) app or mobile browsers) can connect wirelessly over local Wi-Fi or hotspot.

---

## Key Features

1. **Host Studio Room & OTP Pairing:**
   - Automatically initializes a studio room with a secure **6-digit OTP pairing code**.
   - Displays local Wi-Fi/Ethernet IP (e.g., `192.168.29.8:3000`).
   - Integrated **mDNS / Bonjour broadcaster** (`_camstudio._tcp` on port 3000) allowing the Flutter app to auto-discover the host with zero typing.
   - Auxiliary port listener on port `8080` (the default port in Flutter) for instant out-of-the-box connection.

2. **8-Camera Multiview Switcher Grid (CAM 1 to CAM 8):**
   - 8 dedicated camera slots with real-time video rendering.
   - **Tally Feedback System**:
     - **RED Border & Badge** for `LIVE • ON AIR`
     - **GREEN Border & Badge** for `STANDBY` (connected & ready)
     - **Dashed Border** for `EMPTY SLOT`
   - Real-time **Audio VU Meters** (animated green-amber-red level bars).
   - One-touch **`CUT / TAKE LIVE`** camera switching.
   - **Bidirectional Live Renaming**: Director can rename any camera slot live, instantly synchronizing with the camera unit.
   - Camera management: Kick/disconnect units.

3. **Program (PGM) Monitor:**
   - Prominent 16:9 broadcast monitor showing the switched live camera output.
   - Active tally glow (`#EF4444`, 4px).
   - Dynamic WebRTC dual-profile scaling (elevates live camera to `PROGRAM` 1280x720 @ 30fps, 3.5 Mbps; sets standby cameras to `PREVIEW` 640x360 @ 20fps, 600 kbps).
   - Audio routing: unmuting only the active live camera to prevent acoustic echo and feedback.
   - Master volume slider and audio mute controls.
   - **Snapshot Capture**: Capture full-resolution PNG stills from the live program feed.
   - **Program Recording**: Record live video broadcast with `MediaRecorder` and download as WebM.

4. **Multi-Platform Camera Support:**
   - **Native Mobile App**: Connects directly with [Cam-Studio-Flutter](file:///C:/Users/mitesh/StudioProjects/Cam-Studio-Flutter) on Android and iOS.
   - **Web Camera Unit (`/camera`)**: Direct browser-based camera unit for zero-install connections on mobile Safari or Chrome.
   - **Built-in Virtual Simulator**: 1-click test button to spawn virtual SMPTE test camera feeds (with color bars, bouncing indicators, timecodes, and audio tone) into any of the 8 slots.

---

## Getting Started

### 1. Start the Web Host Server

```bash
cd c:\Users\mitesh\PersonalProjects\cam-studio-web
npm run dev
```

The server will start and output:
```
🎥 Cam Studio Web Host running!
📡 Local Web Switcher:  http://localhost:3000
📶 Network Studio URL:  http://192.168.29.8:3000
📲 Flutter Connect IP:  192.168.29.8:3000 (or :8080)
🔑 6-Digit Pairing OTP: [ 482910 ]
```

Open `http://localhost:3000` in your web browser.

---

### 2. Connect Mobile Camera Phones

#### Option A: Using the Flutter Mobile App (Recommended)
1. Ensure both your computer and phone are connected to the same Wi-Fi network or phone mobile hotspot.
2. Open the **Cam Studio** Flutter app on your phone.
3. Tap **Join as Camera**.
4. The app will auto-discover **CamStudio-Host** (via mDNS), or enter `192.168.29.8:3000`.
5. Enter the **6-digit OTP code** shown in the Web Studio header.
6. Tap **Join Studio Session**.
7. The camera feed will instantly appear in the next available slot (`CAM 1` to `CAM 8`)!

#### Option B: Using Mobile Browser (No App Installation Required)
1. In the Web Studio header, click **Connect Mobile** to reveal the QR code.
2. Scan the QR code with your phone's camera, or visit `http://<Host-IP>:3000/camera`.
3. Enter the 6-digit OTP and tap **Connect as Camera Unit**.

#### Option C: Built-in Simulator
1. In the Web Studio header, click **Simulator**.
2. Up to 8 virtual camera feeds will spawn instantly to test multiview, tally switching, and recording.

---

## WebRTC LAN Signaling Protocol

The Web Host implements the exact protocol used by the Flutter mobile client:

| Signal Type | Description |
| :--- | :--- |
| `JOIN_REQUEST` | Camera authenticates with OTP, deviceId, deviceName |
| `JOIN_RESPONSE` | Host assigns slot (1–8) or returns `INVALID_OTP` / `ROOM_FULL` |
| `WEBRTC_OFFER` | Camera sends SDP offer for LAN WebRTC connection |
| `WEBRTC_ANSWER` | Host creates WebRTC answer to receive audio & video tracks |
| `ICE_CANDIDATE` | Peer-to-peer ICE candidate exchange across LAN |
| `SET_STREAM_PROFILE` | Commands camera to elevate to `PROGRAM` (720p 30fps) or standby `PREVIEW` (360p 20fps) |
| `TALLY_STATE` | Broadcasts current live camera ID (tally border red vs green) |
| `RENAME_DEVICE` | Bidirectional device renaming synchronized across all devices |
| `CAMERA_LIST_UPDATE` | Real-time state synchronization of all 8 slots |
| `DISCONNECT` | Graceful peer disconnection |
