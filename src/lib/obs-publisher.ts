import {
  CameraSlotData,
  MultiCamLayout,
  MultiviewSlotTelemetry,
  SignalMessage,
} from '@/types/cam-studio';

export interface ObsPublisherSnapshot {
  uiMode: 'easy' | 'pro';
  slots: CameraSlotData[];
  liveCameraId: string | null;
  previewCameraId: string | null;
  multiCamLayout: MultiCamLayout;
}

interface PlaceholderVideo {
  track: MediaStreamTrack;
  stream: MediaStream;
  stop: () => void;
}

interface PlaceholderAudio {
  track: MediaStreamTrack | null;
  stream: MediaStream;
  stop: () => void;
}

interface ObsPeerEntry {
  obsId: string;
  source: string;
  pc: RTCPeerConnection;
  videoSenders: RTCRtpSender[];
  audioSender: RTCRtpSender | null;
  dataChannel?: RTCDataChannel;
  lastVideoIds: string[];
  lastAudioId: string;
  clonedAudio?: { sourceId: string; track: MediaStreamTrack };
  remoteDescSet: boolean;
  pendingCandidates: RTCIceCandidateInit[];
}

function createPlaceholderVideo(): PlaceholderVideo {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 36;
  const ctx = canvas.getContext('2d');
  const draw = () => {
    if (ctx) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  };
  draw();
  const stream = canvas.captureStream(1);
  const track = stream.getVideoTracks()[0];
  // 1 Hz black frame keeps the RTP stream active on initial handshake until a real camera replaces it.
  const timer = setInterval(draw, 1000);
  return {
    track,
    stream,
    stop: () => {
      clearInterval(timer);
      track.stop();
    },
  };
}

function createPlaceholderAudio(): PlaceholderAudio {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      const dest = ctx.createMediaStreamDestination();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(gain);
      gain.connect(dest);
      osc.start();
      const track = dest.stream.getAudioTracks()[0] ?? null;
      return {
        track,
        stream: dest.stream,
        stop: () => {
          try {
            osc.stop();
            osc.disconnect();
          } catch {}
          ctx.close().catch(() => {});
          track?.stop();
        },
      };
    }
  } catch {
    // Fall back to empty stream if Web Audio is unavailable.
  }
  const stream = new MediaStream();
  return { track: null, stream, stop: () => {} };
}

/**
 * Publishes live CamStudio video & audio tracks to connected OBS Browser Source viewers
 * over direct WebRTC peer connections without canvas re-encoding or background-tab throttling.
 */
export class ObsPublisher {
  private peers = new Map<string, ObsPeerEntry>();
  private placeholderVideos: PlaceholderVideo[] = [];
  private placeholderAudio: PlaceholderAudio | null = null;
  private snapshot: ObsPublisherSnapshot;
  private sendMessage: (msg: SignalMessage) => void;
  private getPrimaryIp: () => string;
  private lastTelemetrySentAt = 0;

  constructor(
    initialSnapshot: ObsPublisherSnapshot,
    sendMessage: (msg: SignalMessage) => void,
    getPrimaryIp: () => string
  ) {
    this.snapshot = initialSnapshot;
    this.sendMessage = sendMessage;
    this.getPrimaryIp = getPrimaryIp;
  }

  private ensurePlaceholders(videoCount: number, needAudio: boolean) {
    while (this.placeholderVideos.length < videoCount) {
      this.placeholderVideos.push(createPlaceholderVideo());
    }
    if (needAudio && !this.placeholderAudio) {
      this.placeholderAudio = createPlaceholderAudio();
    }
  }

  private releasePlaceholdersIfIdle() {
    if (this.peers.size > 0) return;
    this.placeholderVideos.forEach(p => p.stop());
    this.placeholderVideos = [];
    this.placeholderAudio?.stop();
    this.placeholderAudio = null;
  }

  private resolveTracks(peer: ObsPeerEntry): {
    videoTracks: (MediaStreamTrack | null)[];
    audioTrack: MediaStreamTrack | null;
  } {
    const { slots, liveCameraId, previewCameraId, multiCamLayout, uiMode } = this.snapshot;

    if (peer.source === 'multiview') {
      return {
        videoTracks: Array.from({ length: 8 }, (_, idx) => {
          const targetSlot = slots.find(s => s.slot === idx + 1) || null;
          return targetSlot?.stream?.getVideoTracks()[0] ?? null;
        }),
        audioTrack: null,
      };
    }

    if (peer.source === 'program') {
      const liveSlot = liveCameraId ? slots.find(s => s.id === liveCameraId) || null : null;
      const previewSlot = previewCameraId ? slots.find(s => s.id === previewCameraId) || null : null;
      const secondarySlot =
        previewSlot ||
        slots.find(s => s.isConnected && s.id && s.id !== liveSlot?.id) ||
        slots[1] ||
        null;

      const effectiveLayout: MultiCamLayout = uiMode === 'easy' ? 'SOLO' : multiCamLayout;

      let targetSlots: (CameraSlotData | null)[] = [liveSlot, null, null, null];
      if (!liveSlot) {
        targetSlots = [null, null, null, null];
      } else if (effectiveLayout === 'PIP' || effectiveLayout === 'SPLIT') {
        targetSlots = [liveSlot, secondarySlot, null, null];
      } else if (effectiveLayout === 'QUAD') {
        const first = liveSlot;
        const second = secondarySlot;
        const remaining = slots.filter(s => s.id !== first?.id && s.id !== second?.id);
        targetSlots = [
          first,
          second,
          remaining[0] || slots[2] || null,
          remaining[1] || slots[3] || null,
        ];
      }

      return {
        videoTracks: targetSlots.map(s => s?.stream?.getVideoTracks()[0] ?? null),
        audioTrack: liveSlot?.stream?.getAudioTracks()[0] ?? null,
      };
    }

    // Individual slot feed: "slot-1" .. "slot-8"
    const slotNum = parseInt(peer.source.replace('slot-', ''), 10);
    const targetSlot = slots.find(s => s.slot === slotNum) || null;
    const videoTrack = targetSlot?.stream?.getVideoTracks()[0] ?? null;
    const rawAudio = targetSlot?.stream?.getAudioTracks()[0] ?? null;

    let audioTrack: MediaStreamTrack | null = null;
    if (rawAudio) {
      // Clone slot audio so individual OBS Browser Sources can hear audio even when updateAudioRouting disables the director track.
      if (peer.clonedAudio && peer.clonedAudio.sourceId === rawAudio.id) {
        audioTrack = peer.clonedAudio.track;
      } else {
        peer.clonedAudio?.track.stop();
        const cloned = rawAudio.clone();
        cloned.enabled = true;
        peer.clonedAudio = { sourceId: rawAudio.id, track: cloned };
        audioTrack = cloned;
      }
    } else if (peer.clonedAudio) {
      peer.clonedAudio.track.stop();
      peer.clonedAudio = undefined;
    }

    return {
      videoTracks: [videoTrack],
      audioTrack,
    };
  }

  private async syncPeerTracks(peer: ObsPeerEntry) {
    const { videoTracks, audioTrack } = this.resolveTracks(peer);

    for (let i = 0; i < peer.videoSenders.length; i++) {
      const sender = peer.videoSenders[i];
      const placeholder = this.placeholderVideos[i]?.track ?? null;
      const nextTrack = videoTracks[i] ?? placeholder;
      const nextId = nextTrack?.id ?? 'none';

      if (peer.lastVideoIds[i] !== nextId) {
        peer.lastVideoIds[i] = nextId;
        try {
          await sender.replaceTrack(nextTrack);
        } catch (err) {
          console.warn(`[OBS Publisher ${peer.obsId}] replaceTrack video[${i}] failed:`, err);
        }
      }
    }

    if (peer.audioSender) {
      const nextAudio = audioTrack ?? this.placeholderAudio?.track ?? null;
      const nextAudioId = nextAudio?.id ?? 'none';
      if (peer.lastAudioId !== nextAudioId) {
        peer.lastAudioId = nextAudioId;
        try {
          await peer.audioSender.replaceTrack(nextAudio);
        } catch (err) {
          console.warn(`[OBS Publisher ${peer.obsId}] replaceTrack audio failed:`, err);
        }
      }
    }
  }

  private async applyBitrateHints(peer: ObsPeerEntry) {
    for (let i = 0; i < peer.videoSenders.length; i++) {
      const sender = peer.videoSenders[i];
      try {
        const params = sender.getParameters();
        if (!params.encodings || params.encodings.length === 0) {
          params.encodings = [{}];
        }
        if (peer.source === 'multiview') {
          params.encodings[0].maxBitrate = 1_500_000;
        } else {
          params.encodings[0].maxBitrate = i === 0 ? 4_000_000 : 1_500_000;
        }
        await sender.setParameters(params);
      } catch {
        // Ignore if browser rejects parameter mutation on a given track state.
      }
    }
  }

  async handleViewerJoined(obsId: string, source: string) {
    // Tear down stale entry if re-requested
    this.handleViewerLeft(obsId);

    const videoCount = source === 'multiview' ? 8 : source === 'program' ? 4 : 1;
    const includeAudio = source !== 'multiview';
    this.ensurePlaceholders(videoCount, includeAudio);

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      bundlePolicy: 'max-bundle',
    });

    let dataChannel: RTCDataChannel | undefined;
    if (source === 'multiview') {
      try {
        dataChannel = pc.createDataChannel('multiview-telemetry', {
          ordered: false,
          maxRetransmits: 0,
        });
      } catch {
        // DataChannel telemetry is optional.
      }
    }

    const videoSenders: RTCRtpSender[] = [];
    for (let i = 0; i < videoCount; i++) {
      const placeholder = this.placeholderVideos[i];
      const transceiver = pc.addTransceiver(placeholder.track, {
        direction: 'sendonly',
        streams: [placeholder.stream],
      });
      videoSenders.push(transceiver.sender);
    }

    let audioSender: RTCRtpSender | null = null;
    if (includeAudio) {
      const audioPlaceholder = this.placeholderAudio;
      const audioTransceiver = audioPlaceholder?.track
        ? pc.addTransceiver(audioPlaceholder.track, {
            direction: 'sendonly',
            streams: [audioPlaceholder.stream],
          })
        : pc.addTransceiver('audio', { direction: 'sendonly' });
      audioSender = audioTransceiver.sender;
    }

    const entry: ObsPeerEntry = {
      obsId,
      source,
      pc,
      videoSenders,
      audioSender,
      dataChannel,
      lastVideoIds: new Array(videoCount).fill(''),
      lastAudioId: '',
      remoteDescSet: false,
      pendingCandidates: [],
    };

    this.peers.set(obsId, entry);

    pc.onicecandidate = event => {
      if (!event.candidate) return;
      const candStr = event.candidate.candidate;
      const emit = (candidate: string) => {
        this.sendMessage({
          type: 'OBS_ICE_CANDIDATE',
          payload: {
            targetObsId: obsId,
            candidate,
            sdpMid: event.candidate?.sdpMid,
            sdpMLineIndex: event.candidate?.sdpMLineIndex,
          },
        });
      };

      emit(candStr);
      const primaryIp = this.getPrimaryIp();
      if (primaryIp && candStr.includes('.local')) {
        emit(candStr.replace(/[\w-]+\.local/g, primaryIp));
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        void this.applyBitrateHints(entry);
      }
    };

    // Bind active tracks immediately so initial stream starts with live video if already running
    await this.syncPeerTracks(entry);

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.sendMessage({
        type: 'OBS_WEBRTC_OFFER',
        payload: {
          targetObsId: obsId,
          sdp: offer.sdp,
          sdpType: offer.type,
        },
      });
    } catch (err) {
      console.error(`[OBS Publisher ${obsId}] Failed to create WebRTC offer:`, err);
    }
  }

  async handleAnswer(obsId: string, sdp: string, sdpType: RTCSdpType) {
    const entry = this.peers.get(obsId);
    if (!entry) return;
    try {
      await entry.pc.setRemoteDescription(new RTCSessionDescription({ type: sdpType, sdp }));
      entry.remoteDescSet = true;
      for (const cand of entry.pendingCandidates) {
        try {
          await entry.pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch {}
      }
      entry.pendingCandidates = [];
      await this.applyBitrateHints(entry);
    } catch (err) {
      console.error(`[OBS Publisher ${obsId}] Failed to set remote answer:`, err);
    }
  }

  async handleRemoteCandidate(
    obsId: string,
    candidate: string,
    sdpMid?: string,
    sdpMLineIndex?: number
  ) {
    if (!candidate || !candidate.trim()) return;
    const entry = this.peers.get(obsId);
    if (!entry) return;

    const init: RTCIceCandidateInit = { candidate, sdpMid, sdpMLineIndex };
    if (entry.remoteDescSet) {
      try {
        await entry.pc.addIceCandidate(new RTCIceCandidate(init));
      } catch {}
    } else {
      entry.pendingCandidates.push(init);
    }
  }

  handleViewerLeft(obsId: string) {
    const entry = this.peers.get(obsId);
    if (!entry) return;
    entry.clonedAudio?.track.stop();
    try {
      entry.dataChannel?.close();
    } catch {}
    try {
      entry.pc.close();
    } catch {}
    this.peers.delete(obsId);
    this.releasePlaceholdersIfIdle();
  }

  sendMultiviewTelemetry(slots: MultiviewSlotTelemetry[]) {
    const now = Date.now();
    if (now - this.lastTelemetrySentAt < 120) return;

    let serialized: string | null = null;
    for (const peer of this.peers.values()) {
      if (peer.source === 'multiview' && peer.dataChannel?.readyState === 'open') {
        if (!serialized) {
          serialized = JSON.stringify({ slots });
        }
        try {
          peer.dataChannel.send(serialized);
        } catch {}
      }
    }
    if (serialized) {
      this.lastTelemetrySentAt = now;
    }
  }

  syncViewers(viewers: { id: string; source: string }[]) {
    const activeIds = new Set(viewers.map(v => v.id));
    for (const obsId of this.peers.keys()) {
      if (!activeIds.has(obsId)) {
        this.handleViewerLeft(obsId);
      }
    }
    for (const viewer of viewers) {
      if (!this.peers.has(viewer.id)) {
        void this.handleViewerJoined(viewer.id, viewer.source);
      }
    }
  }

  updateSnapshot(nextSnapshot: ObsPublisherSnapshot) {
    this.snapshot = nextSnapshot;
    for (const entry of this.peers.values()) {
      void this.syncPeerTracks(entry);
    }
  }

  destroy() {
    for (const obsId of Array.from(this.peers.keys())) {
      this.handleViewerLeft(obsId);
    }
    this.releasePlaceholdersIfIdle();
  }
}
