import { createServer } from 'http';
import { createServer as createHttpsServer } from 'https';
import { X509Certificate, randomUUID } from 'crypto';
import fs from 'fs';
import path from 'path';
import next from 'next';
import { WebSocketServer, WebSocket } from 'ws';
import os from 'os';
import { Bonjour } from 'bonjour-service';
import { generate as generateCert } from 'selfsigned';

const dev = process.env.NODE_ENV !== 'production';
const app = next({ dev });
const handle = app.getRequestHandler();

const MAIN_PORT = parseInt(process.env.PORT || '3000', 10);
const AUX_PORT = parseInt(process.env.AUX_PORT || '8080', 10);
// Browsers only allow camera access on localhost or HTTPS, so other laptops/phones
// opening /camera over the LAN need this HTTPS port. HTTPS_PORT=0 disables it.
const HTTPS_PORT = parseInt(process.env.HTTPS_PORT ?? '3443', 10) || 0;
const MAX_CAMERAS = 8;
// Speech-to-text sidecar (stt/). Browsers reach it through /stt on this server.
const STT_URL = process.env.STT_URL || 'ws://127.0.0.1:8765';

// HTTPS_CERT + HTTPS_KEY (e.g. from mkcert) give a warning-free cert. Otherwise a self-signed
// cert for this machine's IPs is cached in CERT_DIR, so each device accepts the warning only once.
async function loadTlsCert() {
  if (process.env.HTTPS_CERT && process.env.HTTPS_KEY) {
    return { cert: fs.readFileSync(process.env.HTTPS_CERT), key: fs.readFileSync(process.env.HTTPS_KEY) };
  }
  const dir = process.env.CERT_DIR || path.join(process.cwd(), '.certs');
  const files = { cert: path.join(dir, 'cert.pem'), key: path.join(dir, 'key.pem'), ips: path.join(dir, 'ips.txt') };
  const ips = [...new Set(['127.0.0.1', ...getLocalIps()])];

  try {
    const cert = fs.readFileSync(files.cert, 'utf8');
    const validForADay = new Date(new X509Certificate(cert).validTo) > new Date(Date.now() + 86_400_000);
    if (validForADay && fs.readFileSync(files.ips, 'utf8') === ips.join(',')) {
      return { cert, key: fs.readFileSync(files.key, 'utf8') };
    }
  } catch {
    // No cached cert yet: generate below.
  }

  const pems = await generateCert([{ name: 'commonName', value: 'CamStudio Local' }], {
    algorithm: 'sha256',
    extensions: [
      { name: 'basicConstraints', cA: false },
      { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
      { name: 'extKeyUsage', serverAuth: true },
      { name: 'subjectAltName', altNames: [{ type: 2, value: 'localhost' }, ...ips.map(ip => ({ type: 7, ip }))] },
    ],
  });
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(files.cert, pems.cert);
    fs.writeFileSync(files.key, pems.private);
    fs.writeFileSync(files.ips, ips.join(','));
  } catch (e) {
    console.log(`ℹ️ Could not cache HTTPS cert in ${dir} (${e.code}); devices will see a new cert after restart.`);
  }
  return { cert: pems.cert, key: pems.private };
}

// Helper: Get local IPv4 addresses
function getLocalIps() {
  const customIp = process.env.PUBLIC_IP || process.env.HOST_IP;
  if (customIp && customIp.trim()) {
    return [customIp.trim()];
  }
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        addresses.push(net.address);
      }
    }
  }
  return addresses.length > 0 ? addresses : ['127.0.0.1'];
}

// Studio Room State Manager
class StudioRoom {
  constructor() {
    this.otp = this.generateOtp();
    this.liveCameraId = null;
    this.cameras = new Map(); // cameraId -> { id, slot, name, socket, isLive, isAudioMuted, profile }
    this.directors = new Set(); // WebSocket connections for director web UI
    this.obsViewers = new Map(); // obsId -> { id, socket, source, connectedAt }
    this.obsPublisher = null; // Active director socket publishing streams to OBS viewers
    this.obsProgramState = null; // Latest visual/layout state synced for OBS Browser Sources
    this.obsSubtitles = null; // Latest live subtitle state synced for OBS Browser Sources
  }

  getObsViewersSummary() {
    return Array.from(this.obsViewers.values())
      .filter(v => v.source !== 'multiview')
      .map(v => ({
        id: v.id,
        source: v.source,
        connectedAt: v.connectedAt,
      }));
  }

  getAllStreamViewersSummary() {
    return Array.from(this.obsViewers.values()).map(v => ({
      id: v.id,
      source: v.source,
      connectedAt: v.connectedAt,
    }));
  }

  getStudioMetaPayload() {
    return {
      otp: this.otp,
      liveCameraId: this.liveCameraId,
      cameras: this.getCamerasSummary(),
      hostIps: getLocalIps(),
      mainPort: MAIN_PORT,
      auxPort: this.auxPort || null,
      httpsPort: this.httpsPort || null,
    };
  }

  broadcastStudioMeta() {
    this.broadcastToObsViewers({
      type: 'OBS_STUDIO_META',
      payload: this.getStudioMetaPayload(),
    });
  }

  broadcastObsViewers() {
    this.broadcastToDirectors({
      type: 'OBS_VIEWERS_UPDATE',
      payload: { viewers: this.getObsViewersSummary() },
    });
  }

  broadcastToObsViewers(message) {
    const raw = JSON.stringify(message);
    for (const viewer of this.obsViewers.values()) {
      if (viewer.socket && viewer.socket.readyState === WebSocket.OPEN) {
        try {
          viewer.socket.send(raw);
        } catch (_) {}
      }
    }
  }

  sendToObsViewer(obsId, message) {
    const viewer = this.obsViewers.get(obsId);
    if (viewer && viewer.socket && viewer.socket.readyState === WebSocket.OPEN) {
      try {
        viewer.socket.send(JSON.stringify(message));
      } catch (_) {}
    }
  }

  sendToObsPublisher(message) {
    const target =
      this.obsPublisher && this.obsPublisher.readyState === WebSocket.OPEN
        ? this.obsPublisher
        : null;
    if (target) {
      try {
        target.send(JSON.stringify(message));
      } catch (_) {}
    }
  }

  electObsPublisher() {
    if (this.obsPublisher && this.obsPublisher.readyState === WebSocket.OPEN) {
      return this.obsPublisher;
    }
    this.obsPublisher = null;
    for (const dir of this.directors) {
      if (dir._isObsPublisher && dir.readyState === WebSocket.OPEN) {
        this.obsPublisher = dir;
        break;
      }
    }
    return this.obsPublisher;
  }

  getPrimaryDirector() {
    const pub = this.electObsPublisher();
    if (pub) return pub;
    for (const dir of this.directors) {
      if (dir.readyState === WebSocket.OPEN) return dir;
    }
    return null;
  }

  sendToPrimaryDirector(message) {
    const target = this.getPrimaryDirector();
    if (target && target.readyState === WebSocket.OPEN) {
      try {
        target.send(JSON.stringify(message));
      } catch (_) {}
    }
  }

  generateOtp() {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  regenerateOtp() {
    this.otp = this.generateOtp();
    this.broadcastToDirectors({
      type: 'DIRECTOR_SYNC',
      payload: this.getSyncPayload(),
    });
    this.broadcastStudioMeta();
    return this.otp;
  }

  getAvailableSlot(preferredDeviceId) {
    if (this.cameras.has(preferredDeviceId)) {
      return this.cameras.get(preferredDeviceId).slot;
    }
    const takenSlots = new Set(Array.from(this.cameras.values()).map(c => c.slot));
    for (let i = 1; i <= MAX_CAMERAS; i++) {
      if (!takenSlots.has(i)) return i;
    }
    return null;
  }

  getCamerasSummary() {
    return Array.from(this.cameras.values())
      .map(c => ({
        id: c.id,
        slot: c.slot,
        name: c.name,
        isLive: c.isLive,
        isAudioMuted: c.isAudioMuted,
        profile: c.profile,
        sourceType: c.sourceType || 'camera',
      }))
      .sort((a, b) => a.slot - b.slot);
  }

  getSyncPayload() {
    return {
      otp: this.otp,
      liveCameraId: this.liveCameraId,
      cameras: this.getCamerasSummary(),
      hostIps: getLocalIps(),
      mainPort: MAIN_PORT,
      auxPort: this.auxPort || null,
      httpsPort: this.httpsPort || null,
      maxSlots: MAX_CAMERAS,
      obsViewers: this.getObsViewersSummary(),
      streamViewers: this.getAllStreamViewersSummary(),
    };
  }

  broadcastToDirectors(message) {
    const raw = JSON.stringify(message);
    for (const client of this.directors) {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.send(raw);
        } catch (_) {}
      }
    }
  }

  broadcastToCameras(message) {
    const raw = JSON.stringify(message);
    for (const cam of this.cameras.values()) {
      if (cam.socket && cam.socket.readyState === WebSocket.OPEN) {
        try {
          cam.socket.send(raw);
        } catch (_) {}
      }
    }
  }

  broadcastCameraList() {
    const list = this.getCamerasSummary();
    const message = {
      type: 'CAMERA_LIST_UPDATE',
      payload: { cameras: list },
    };
    this.broadcastToCameras(message);
    this.broadcastToDirectors(message);
    this.broadcastStudioMeta();
  }

  setLiveCamera(cameraId) {
    const prevLiveId = this.liveCameraId;
    this.liveCameraId = cameraId;

    // Update camera models
    for (const cam of this.cameras.values()) {
      const isNowLive = cam.id === cameraId;
      cam.isLive = isNowLive;
      cam.isAudioMuted = !isNowLive;
      cam.profile = isNowLive ? 'PROGRAM' : 'PREVIEW';
    }

    // Tell previous live camera to step down to PREVIEW
    if (prevLiveId && this.cameras.has(prevLiveId)) {
      this.sendToCamera(prevLiveId, {
        type: 'SET_STREAM_PROFILE',
        payload: { profile: 'PREVIEW' },
      });
    }

    // Tell new live camera to elevate to PROGRAM
    if (cameraId && this.cameras.has(cameraId)) {
      this.sendToCamera(cameraId, {
        type: 'SET_STREAM_PROFILE',
        payload: { profile: 'PROGRAM' },
      });
    }

    // Broadcast tally state
    const tallyMessage = {
      type: 'TALLY_STATE',
      payload: { liveCameraId: cameraId },
    };
    this.broadcastToCameras(tallyMessage);
    this.broadcastToDirectors(tallyMessage);
    this.broadcastCameraList();
  }

  renameCamera(cameraId, newName) {
    const cam = this.cameras.get(cameraId);
    if (!cam) return;
    cam.name = newName.trim();

    const renameMessage = {
      type: 'RENAME_DEVICE',
      payload: { cameraId, newName: cam.name },
    };
    this.broadcastToCameras(renameMessage);
    this.broadcastToDirectors(renameMessage);
    this.broadcastCameraList();
  }

  sendToCamera(cameraId, message) {
    const cam = this.cameras.get(cameraId);
    if (cam && cam.socket && cam.socket.readyState === WebSocket.OPEN) {
      try {
        cam.socket.send(JSON.stringify(message));
      } catch (e) {
        console.error(`Failed to send message to camera ${cameraId}:`, e);
      }
    }
  }

  removeCamera(cameraId) {
    const cam = this.cameras.get(cameraId);
    if (!cam) return;

    this.cameras.delete(cameraId);
    if (this.liveCameraId === cameraId) {
      this.liveCameraId = null;
      const tallyMessage = {
        type: 'TALLY_STATE',
        payload: { liveCameraId: null },
      };
      this.broadcastToCameras(tallyMessage);
      this.broadcastToDirectors(tallyMessage);
    }

    this.broadcastToDirectors({
      type: 'CAMERA_DISCONNECTED',
      payload: { cameraId },
    });
    this.broadcastCameraList();
  }
}

const studioRoom = new StudioRoom();

// Attach WebSocket Handlers
function setupWebSocketServer(wss) {
  wss.on('connection', (socket, req) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const role = url.searchParams.get('role');

    if (role === 'director') {
      const isObsPublisher = url.searchParams.get('obsPublisher') === '1';
      handleDirectorConnection(socket, isObsPublisher);
    } else if (role === 'obs') {
      const source = url.searchParams.get('source') || 'program';
      handleObsConnection(socket, source);
    } else {
      handleCameraConnection(socket);
    }
  });
}

function normalizeObsSource(rawSource) {
  const value = String(rawSource || 'program').trim().toLowerCase();
  if (value === 'multiview' || value === 'mv') return 'multiview';
  if (value === 'program' || value === 'pgm') return 'program';
  const match = value.match(/^(?:slot[-_]?|cam[-_]?)?([1-8])$/);
  if (match) return `slot-${match[1]}`;
  return 'program';
}

function kickCameraSocket(cameraId) {
  const cam = studioRoom.cameras.get(cameraId);
  if (cam && cam.socket) {
    try {
      cam.socket.send(
        JSON.stringify({
          type: 'DISCONNECT',
          payload: { reason: 'Kicked by director' },
        })
      );
    } catch (_) {}
    setTimeout(() => {
      try {
        cam.socket.close();
      } catch (_) {}
    }, 100);
  }
  studioRoom.removeCamera(cameraId);
}

function handleObsConnection(socket, rawSource) {
  const obsId = `obs-${randomUUID().slice(0, 8)}`;
  const source = normalizeObsSource(rawSource);

  studioRoom.obsViewers.set(obsId, {
    id: obsId,
    socket,
    source,
    connectedAt: Date.now(),
  });

  const hasPublisher = !!(
    studioRoom.obsPublisher && studioRoom.obsPublisher.readyState === WebSocket.OPEN
  );

  socket.send(
    JSON.stringify({
      type: 'OBS_INIT',
      payload: {
        obsId,
        source,
        directorOnline: hasPublisher,
        programState: studioRoom.obsProgramState,
        subtitles: studioRoom.obsSubtitles,
        ...studioRoom.getStudioMetaPayload(),
      },
    })
  );

  studioRoom.sendToObsPublisher({
    type: 'OBS_VIEWER_JOINED',
    payload: { obsId, source },
  });
  if (source !== 'multiview') {
    studioRoom.broadcastObsViewers();
  }

  socket.on('message', raw => {
    try {
      const msg = JSON.parse(raw.toString());
      switch (msg.type) {
        case 'OBS_WEBRTC_ANSWER': {
          const { sdp, sdpType } = msg.payload || {};
          studioRoom.sendToObsPublisher({
            type: 'OBS_WEBRTC_ANSWER',
            payload: { obsId, sdp, sdpType },
          });
          break;
        }

        case 'OBS_ICE_CANDIDATE': {
          const { candidate, sdpMid, sdpMLineIndex } = msg.payload || {};
          studioRoom.sendToObsPublisher({
            type: 'OBS_ICE_CANDIDATE',
            payload: { obsId, candidate, sdpMid, sdpMLineIndex },
          });
          break;
        }

        case 'OBS_REQUEST_STREAM': {
          studioRoom.sendToObsPublisher({
            type: 'OBS_VIEWER_JOINED',
            payload: { obsId, source },
          });
          break;
        }

        case 'MULTIVIEW_COMMAND': {
          const cmd = msg.payload || {};
          if (studioRoom.obsPublisher && studioRoom.obsPublisher.readyState === WebSocket.OPEN) {
            studioRoom.sendToObsPublisher({
              type: 'MULTIVIEW_COMMAND',
              payload: cmd,
            });
          } else {
            // Standalone fallback if Master Switcher tab is temporarily offline
            if (cmd.action === 'takeLive') {
              const target = studioRoom.liveCameraId === cmd.cameraId ? null : cmd.cameraId || null;
              studioRoom.setLiveCamera(target);
            } else if (cmd.action === 'rename' && cmd.cameraId && cmd.newName) {
              studioRoom.renameCamera(cmd.cameraId, cmd.newName);
            } else if (cmd.action === 'kick' && cmd.cameraId) {
              kickCameraSocket(cmd.cameraId);
            }
          }
          break;
        }

        default:
          break;
      }
    } catch (err) {
      console.error('Error handling OBS viewer message:', err);
    }
  });

  const cleanup = () => {
    if (!studioRoom.obsViewers.has(obsId)) return;
    studioRoom.obsViewers.delete(obsId);
    studioRoom.sendToObsPublisher({
      type: 'OBS_VIEWER_LEFT',
      payload: { obsId },
    });
    if (source !== 'multiview') {
      studioRoom.broadcastObsViewers();
    }
  };

  socket.on('close', cleanup);
  socket.on('error', cleanup);
}

function handleDirectorConnection(socket, isObsPublisher = false) {
  socket._isObsPublisher = isObsPublisher;
  studioRoom.directors.add(socket);

  if (isObsPublisher) {
    studioRoom.obsPublisher = socket;
    studioRoom.broadcastToObsViewers({
      type: 'OBS_DIRECTOR_STATUS',
      payload: { directorOnline: true },
    });
  }

  // Send full initial state sync to director
  socket.send(
    JSON.stringify({
      type: 'DIRECTOR_SYNC',
      payload: studioRoom.getSyncPayload(),
    })
  );

  // Request fresh WebRTC offer from any currently connected cameras ONLY if this is the first active director
  // (prevents secondary popout windows / multiview tabs from interrupting ongoing camera streams)
  if (studioRoom.directors.size === 1) {
    for (const cam of studioRoom.cameras.values()) {
      studioRoom.sendToCamera(cam.id, {
        type: 'REQUEST_OFFER',
        payload: {},
      });
    }
  }

  socket.on('message', raw => {
    try {
      const msg = JSON.parse(raw.toString());
      switch (msg.type) {
        case 'WEBRTC_ANSWER': {
          const { targetCameraId, sdp, sdpType } = msg.payload;
          studioRoom.sendToCamera(targetCameraId, {
            type: 'WEBRTC_ANSWER',
            payload: { fromId: 'host', sdp, sdpType },
          });
          break;
        }

        case 'ICE_CANDIDATE': {
          const { targetCameraId, candidate, sdpMid, sdpMLineIndex } = msg.payload;
          studioRoom.sendToCamera(targetCameraId, {
            type: 'ICE_CANDIDATE',
            payload: { fromId: 'host', candidate, sdpMid, sdpMLineIndex },
          });
          break;
        }

        case 'DIRECTOR_SWITCH_LIVE': {
          const { cameraId } = msg.payload;
          studioRoom.setLiveCamera(cameraId || null);
          break;
        }

        case 'DIRECTOR_RENAME': {
          const { cameraId, newName } = msg.payload;
          studioRoom.renameCamera(cameraId, newName);
          break;
        }

        case 'DIRECTOR_KICK': {
          const { cameraId } = msg.payload;
          kickCameraSocket(cameraId);
          break;
        }

        case 'DIRECTOR_NEW_OTP': {
          studioRoom.regenerateOtp();
          break;
        }

        case 'OBS_WEBRTC_OFFER': {
          const { targetObsId, sdp, sdpType } = msg.payload || {};
          studioRoom.sendToObsViewer(targetObsId, {
            type: 'OBS_WEBRTC_OFFER',
            payload: { sdp, sdpType },
          });
          break;
        }

        case 'OBS_ICE_CANDIDATE': {
          const { targetObsId, candidate, sdpMid, sdpMLineIndex } = msg.payload || {};
          studioRoom.sendToObsViewer(targetObsId, {
            type: 'OBS_ICE_CANDIDATE',
            payload: { candidate, sdpMid, sdpMLineIndex },
          });
          break;
        }

        case 'OBS_PROGRAM_STATE': {
          studioRoom.obsProgramState = msg.payload?.state || null;
          studioRoom.broadcastToObsViewers({
            type: 'OBS_PROGRAM_STATE',
            payload: { state: studioRoom.obsProgramState },
          });
          break;
        }

        case 'OBS_SUBTITLE_STATE': {
          studioRoom.obsSubtitles = msg.payload || null;
          studioRoom.broadcastToObsViewers({
            type: 'OBS_SUBTITLE_STATE',
            payload: studioRoom.obsSubtitles,
          });
          break;
        }

        default:
          break;
      }
    } catch (err) {
      console.error('Error handling director message:', err);
    }
  });

  const cleanupDirector = () => {
    studioRoom.directors.delete(socket);
    if (studioRoom.obsPublisher === socket) {
      studioRoom.obsPublisher = null;
      const promoted = studioRoom.electObsPublisher();
      if (promoted) {
        for (const viewer of studioRoom.obsViewers.values()) {
          studioRoom.sendToObsPublisher({
            type: 'OBS_VIEWER_JOINED',
            payload: { obsId: viewer.id, source: viewer.source },
          });
        }
      } else {
        studioRoom.broadcastToObsViewers({
          type: 'OBS_DIRECTOR_STATUS',
          payload: { directorOnline: false },
        });
      }
    }
  };

  socket.on('close', cleanupDirector);
  socket.on('error', cleanupDirector);
}

function handleCameraConnection(socket) {
  let registeredCameraId = null;

  socket.on('message', raw => {
    try {
      const msg = JSON.parse(raw.toString());
      switch (msg.type) {
        case 'JOIN_REQUEST': {
          const {
            otp = '',
            deviceId = '',
            deviceName = 'Camera',
            sourceType = 'camera',
          } = msg.payload || {};

          // 1. Validate OTP
          if (otp.toString().trim() !== studioRoom.otp.trim()) {
            socket.send(
              JSON.stringify({
                type: 'JOIN_RESPONSE',
                payload: {
                  success: false,
                  slot: null,
                  cameraId: null,
                  error: 'INVALID_OTP',
                },
              })
            );
            socket.close();
            return;
          }

          // 2. Validate Capacity (Max 8 cameras)
          const isExisting = studioRoom.cameras.has(deviceId);
          if (studioRoom.cameras.size >= MAX_CAMERAS && !isExisting) {
            socket.send(
              JSON.stringify({
                type: 'JOIN_RESPONSE',
                payload: {
                  success: false,
                  slot: null,
                  cameraId: null,
                  error: 'ROOM_FULL',
                },
              })
            );
            socket.close();
            return;
          }

          // 3. Assign Available Slot (1-8)
          const assignedSlot = studioRoom.getAvailableSlot(deviceId);
          if (!assignedSlot) {
            socket.send(
              JSON.stringify({
                type: 'JOIN_RESPONSE',
                payload: {
                  success: false,
                  slot: null,
                  cameraId: null,
                  error: 'ROOM_FULL',
                },
              })
            );
            socket.close();
            return;
          }

          // 4. Register Camera
          registeredCameraId = deviceId;
          const camName = deviceName.trim() ? deviceName.trim() : `CAM ${assignedSlot}`;
          const normalizedSourceType = sourceType === 'screen' ? 'screen' : 'camera';

          studioRoom.cameras.set(deviceId, {
            id: deviceId,
            slot: assignedSlot,
            name: camName,
            socket,
            isLive: false,
            isAudioMuted: true,
            profile: 'PREVIEW',
            sourceType: normalizedSourceType,
          });

          // 5. Send Success Response to Camera
          socket.send(
            JSON.stringify({
              type: 'JOIN_RESPONSE',
              payload: {
                success: true,
                slot: assignedSlot,
                cameraId: deviceId,
              },
            })
          );

          // Send current Tally state to newcomer
          socket.send(
            JSON.stringify({
              type: 'TALLY_STATE',
              payload: { liveCameraId: studioRoom.liveCameraId },
            })
          );

          // Broadcast camera updates
          studioRoom.broadcastCameraList();

          // Notify directors that camera joined
          studioRoom.broadcastToDirectors({
            type: 'CAMERA_JOINED',
            payload: {
              id: deviceId,
              slot: assignedSlot,
              name: camName,
            },
          });
          break;
        }

        case 'RENAME_DEVICE': {
          const { cameraId, newName } = msg.payload || {};
          if (cameraId && newName) {
            studioRoom.renameCamera(cameraId, newName);
          }
          break;
        }

        case 'SOURCE_TYPE_UPDATE': {
          const { cameraId, sourceType } = msg.payload || {};
          const cam = studioRoom.cameras.get(cameraId || registeredCameraId);
          if (cam) {
            cam.sourceType = sourceType === 'screen' ? 'screen' : 'camera';
            studioRoom.broadcastCameraList();
          }
          break;
        }

        case 'WEBRTC_OFFER': {
          const { fromId, sdp, sdpType } = msg.payload || {};
          console.log(`[Server] Relaying WEBRTC_OFFER from camera ${fromId}`);
          // Route to the single active primary director so secondary tabs never send duplicate answers.
          studioRoom.sendToPrimaryDirector({
            type: 'WEBRTC_OFFER',
            payload: { fromId, sdp, sdpType },
          });
          break;
        }

        case 'ICE_CANDIDATE': {
          const { fromId, candidate, sdpMid, sdpMLineIndex } = msg.payload || {};
          studioRoom.sendToPrimaryDirector({
            type: 'ICE_CANDIDATE',
            payload: { fromId, candidate, sdpMid, sdpMLineIndex },
          });
          break;
        }

        case 'DISCONNECT': {
          if (registeredCameraId) {
            studioRoom.removeCamera(registeredCameraId);
          }
          break;
        }

        default:
          break;
      }
    } catch (err) {
      console.error('Error handling camera message:', err);
    }
  });

  const cleanup = () => {
    if (registeredCameraId) {
      studioRoom.removeCamera(registeredCameraId);
      registeredCameraId = null;
    }
  };

  socket.on('close', cleanup);
  socket.on('error', cleanup);
}

// Start Server
app.prepare().then(() => {
  // Main Next.js + WebSocket Server (same handlers also serve the HTTPS port)
  const requestHandler = async (req, res) => {
    try {
      const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const { pathname } = parsedUrl;

      // Custom REST endpoints
      if (pathname === '/api/studio-info') {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.end(
          JSON.stringify({
            otp: studioRoom.otp,
            hostIps: getLocalIps(),
            mainPort: MAIN_PORT,
            auxPort: studioRoom.auxPort || null,
            httpsPort: studioRoom.httpsPort || null,
            maxSlots: MAX_CAMERAS,
            connectedCount: studioRoom.cameras.size,
            liveCameraId: studioRoom.liveCameraId,
            cameras: studioRoom.getCamerasSummary(),
            obsViewersCount: studioRoom.obsViewers.size,
            obsViewers: studioRoom.getObsViewersSummary(),
          })
        );
        return;
      }

      await handle(req, res);
    } catch (err) {
      console.error('Error handling request:', err);
      res.statusCode = 500;
      res.end('Internal Server Error');
    }
  };
  const mainServer = createServer(requestHandler);

  // Attach WebSocket to main server with selective upgrade handling
  const mainWss = new WebSocketServer({ noServer: true, perMessageDeflate: false });
  setupWebSocketServer(mainWss);
  const upgradeHandler = app.getUpgradeHandler();

  // /stt: pipe the browser's audio socket to the STT sidecar (same origin, so it also works over HTTPS)
  const sttWss = new WebSocketServer({ noServer: true, perMessageDeflate: false });
  const proxyStt = (req, socket, head, search) => {
    sttWss.handleUpgrade(req, socket, head, client => {
      const upstream = new WebSocket(STT_URL + search);
      const pending = [];
      // Keep the text/binary frame type: the voice upload ends with a text "save" message.
      upstream.on('open', () => pending.splice(0).forEach(([data, binary]) => upstream.send(data, { binary })));
      client.on('message', (data, binary) =>
        upstream.readyState === WebSocket.OPEN ? upstream.send(data, { binary }) : pending.push([data, binary])
      );
      upstream.on('message', (data, isBinary) => client.send(data, { binary: isBinary }));
      upstream.on('error', () => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(JSON.stringify({ type: 'error', message: `STT service unreachable at ${STT_URL}` }));
        }
      });
      upstream.on('close', () => client.close());
      client.on('close', () => (upstream.readyState === WebSocket.OPEN ? upstream.close() : upstream.terminate()));
      client.on('error', () => upstream.terminate());
    });
  };

  const handleUpgrade = async (req, socket, head) => {
    try {
      const { pathname, search } = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      // Pass Next.js internal HMR upgrades to Next.js handler
      if (pathname.startsWith('/_next')) {
        delete req.headers['sec-websocket-extensions'];
        await upgradeHandler(req, socket, head);
        return;
      }
      if (pathname === '/stt') {
        proxyStt(req, socket, head, search);
        return;
      }

      mainWss.handleUpgrade(req, socket, head, (ws) => {
        mainWss.emit('connection', ws, req);
      });
    } catch (_) {
      socket.destroy();
    }
  };
  mainServer.on('upgrade', handleUpgrade);

  if (HTTPS_PORT) {
    loadTlsCert()
      .then(tls => {
        const httpsServer = createHttpsServer(tls, requestHandler);
        httpsServer.on('upgrade', handleUpgrade);
        httpsServer.on('error', err => {
          studioRoom.httpsPort = null;
          console.log(`ℹ️ HTTPS port ${HTTPS_PORT} unavailable (${err.code}). Web cameras on other devices won't get camera access.`);
        });
        studioRoom.httpsPort = HTTPS_PORT;
        httpsServer.listen(HTTPS_PORT, () => {
          getLocalIps().forEach(ip => {
            console.log(`🔒 Web Camera link (HTTPS): https://${ip}:${HTTPS_PORT}/camera`);
          });
        });
      })
      .catch(err => console.log(`ℹ️ HTTPS disabled: ${err.message}`));
  }

  mainServer.listen(MAIN_PORT, () => {
    const ips = getLocalIps();
    console.log(`\n======================================================`);
    console.log(`🎥 Cam Studio Web Host running!`);
    console.log(`📡 Local Web Switcher:  http://localhost:${MAIN_PORT}`);
    ips.forEach(ip => {
      console.log(`📶 Network Studio URL:  http://${ip}:${MAIN_PORT}`);
      console.log(`📲 Flutter Connect IP:  ${ip}:${MAIN_PORT}`);
    });
    console.log(`🔑 6-Digit Pairing OTP: [ ${studioRoom.otp} ]`);
    console.log(`======================================================\n`);
  });

  // Optional: Start Auxiliary listener on port 8080 (Flutter default port)
  if (AUX_PORT !== MAIN_PORT) {
    const auxServer = createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('Cam Studio Auxiliary WebSocket Port active.');
    });

    const auxWss = new WebSocketServer({ server: auxServer, perMessageDeflate: false });
    setupWebSocketServer(auxWss);

    auxServer.on('error', err => {
      console.log(`ℹ️ Note: Auxiliary port ${AUX_PORT} was unavailable (${err.code}). Using port ${MAIN_PORT} for both Web and Mobile.`);
      studioRoom.auxPort = null;
    });

    auxServer.listen(AUX_PORT, () => {
      studioRoom.auxPort = AUX_PORT;
      console.log(`🔌 Auxiliary Flutter WebSocket listener active on port ${AUX_PORT}`);
    });
  }

  // Publish mDNS Bonjour service for CamStudio-Host (_camstudio._tcp) on dedicated Flutter port
  try {
    const bonjour = new Bonjour();
    bonjour.publish({
      name: 'CamStudio-Host',
      type: 'camstudio',
      protocol: 'tcp',
      port: AUX_PORT,
      txt: {
        version: '1.0.0',
        app: 'camstudio-web',
        maxCameras: '8',
      },
    });
    console.log(`📡 mDNS service advertised as "_camstudio._tcp" on dedicated Flutter port ${AUX_PORT}`);
  } catch (e) {
    console.log(`ℹ️ Note: Local mDNS advertising skipped: ${e.message}`);
  }
});
