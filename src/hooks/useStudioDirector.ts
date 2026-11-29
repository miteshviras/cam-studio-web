'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  CameraSlotData,
  SignalMessage,
  CameraPeerSummary,
  TransitionType,
  MultiCamLayout,
  MultiviewCommandAction,
  PipPosition,
  VideoFxSettings,
  AutoDirectorConfig,
  ObsViewerSummary,
  ObsSubtitleState,
  ObsProgramState,
} from '@/types/cam-studio';
import { AudioMeter } from '@/lib/audio-meter';
import { createVirtualCameraStream } from '@/lib/virtual-camera';
import { openScreenShare, screenShareLabel } from '@/lib/screenshare';
import { openWebcam, WebcamDevice } from '@/lib/webcam';
import { VisionAnalyzer } from '@/lib/vision-analyzer';
import { ObsPublisher } from '@/lib/obs-publisher';
import { useObsSettings } from '@/lib/obs-settings';

const TOTAL_SLOTS = 8;

export interface UseStudioDirectorOptions {
  publishObs?: boolean;
  uiMode?: 'easy' | 'pro';
}

export function useStudioDirector(options: UseStudioDirectorOptions = {}) {
  const { publishObs = false, uiMode = 'easy' } = options;
  const [slots, setSlots] = useState<CameraSlotData[]>(() =>
    Array.from({ length: TOTAL_SLOTS }, (_, i) => ({
      slot: i + 1,
      id: null,
      name: `CAM ${i + 1}`,
      isLive: false,
      isPreview: false,
      isAudioMuted: true,
      profile: 'PREVIEW',
      isConnected: false,
      stream: null,
      audioLevel: 0,
      resolution: '640x360',
      fps: 20,
    }))
  );

  const [liveCameraId, setLiveCameraId] = useState<string | null>(null);
  const [previewCameraId, setPreviewCameraId] = useState<string | null>(null);
  const [transitionType, setTransitionType] = useState<TransitionType>('MIX');
  const [tbarPosition, setTbarPosition] = useState<number>(0);
  const [isTransitioning, setIsTransitioning] = useState<boolean>(false);
  const [uptimeSeconds, setUptimeSeconds] = useState<number>(0);
  const [otp, setOtp] = useState<string>('------');
  const [hostIps, setHostIps] = useState<string[]>([]);
  const [mainPort, setMainPort] = useState<number>(3000);
  const [auxPort, setAuxPort] = useState<number | null>(null);
  const [httpsPort, setHttpsPort] = useState<number | null>(null);
  const [isWsConnected, setIsWsConnected] = useState<boolean>(false);
  const [masterVolume, setMasterVolume] = useState<number>(80);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordDuration, setRecordDuration] = useState<number>(0);

  // Multi-Cam Composition Layout & Effects States
  const [multiCamLayout, setMultiCamLayout] = useState<MultiCamLayout>('SOLO');
  const [pipPosition, setPipPosition] = useState<PipPosition>('bottom-right');
  const [videoFx, setVideoFx] = useState<VideoFxSettings>({
    preset: 'none',
    brightness: 100,
    contrast: 100,
    saturate: 100,
    blur: 0,
    showLowerThird: false,
    lowerThirdTitle: 'Cam Studio Host',
    lowerThirdSubtitle: 'Live Studio Production',
    showWatermark: true,
  });

  // AI Auto-Director Configuration State
  const [autoDirectorConfig, setAutoDirectorConfig] = useState<AutoDirectorConfig>({
    enabled: false,
    sensitivity: 45,
    minShotDurationSeconds: 4,
    prioritizeMotion: true,
    prioritizeClarity: true,
  });
  const [autoDirectorLog, setAutoDirectorLog] = useState<string | null>(null);
  const [obsViewers, setObsViewers] = useState<ObsViewerSummary[]>([]);
  const obsSettings = useObsSettings();

  // References to preserve instances across re-renders
  const slotsRef = useRef<CameraSlotData[]>(slots);
  slotsRef.current = slots;
  const uiModeRef = useRef<'easy' | 'pro'>(uiMode);
  useEffect(() => {
    uiModeRef.current = uiMode;
  }, [uiMode]);
  const liveCameraIdRef = useRef<string | null>(null);
  const previewCameraIdRef = useRef<string | null>(null);
  const hostIpsRef = useRef<string[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const obsPublisherRef = useRef<ObsPublisher | null>(null);
  const lastObsStateKeyRef = useRef<string>('');
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteDescSetRef = useRef<Map<string, boolean>>(new Map());
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const audioMetersRef = useRef<Map<string, AudioMeter>>(new Map());
  const streamsRef = useRef<Map<string, MediaStream>>(new Map());
  const virtualCleanupsRef = useRef<Map<number, () => void>>(new Map());
  const visionAnalyzerRef = useRef<VisionAnalyzer | null>(null);
  const autoDirectorConfigRef = useRef(autoDirectorConfig);
  autoDirectorConfigRef.current = autoDirectorConfig;
  const lastAutoSwitchTimeRef = useRef<number>(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Initialize auto switch baseline time on client mount
  useEffect(() => {
    lastAutoSwitchTimeRef.current = Date.now();
  }, []);

  // Uptime ticker
  useEffect(() => {
    const timer = setInterval(() => {
      setUptimeSeconds(prev => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Keep refs in sync with state
  useEffect(() => {
    liveCameraIdRef.current = liveCameraId;
  }, [liveCameraId]);

  useEffect(() => {
    previewCameraIdRef.current = previewCameraId;
  }, [previewCameraId]);

  // Initialize Vision Analyzer
  useEffect(() => {
    const analyzer = new VisionAnalyzer(scores => {
      setSlots(prev =>
        prev.map(slot => {
          const score = slot.id ? scores[slot.id] : undefined;
          return score ? { ...slot, visionScore: score } : slot;
        })
      );
    });
    visionAnalyzerRef.current = analyzer;

    return () => {
      analyzer.destroy();
      visionAnalyzerRef.current = null;
    };
  }, []);

  useEffect(() => {
    hostIpsRef.current = hostIps;
  }, [hostIps]);

  // Send message to server
  const sendMessage = useCallback((msg: SignalMessage) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);
  const sendMessageRef = useRef(sendMessage);
  sendMessageRef.current = sendMessage;

  const publishObsSubtitles = useCallback(
    (subState: ObsSubtitleState) => {
      if (!publishObs) return;
      sendMessageRef.current({
        type: 'OBS_SUBTITLE_STATE',
        payload: subState,
      });
    },
    [publishObs]
  );

  // Initialize OBS WebRTC Publisher only when this Director session owns OBS output
  useEffect(() => {
    if (!publishObs) return;
    const publisher = new ObsPublisher(
      {
        uiMode: uiModeRef.current,
        slots: slotsRef.current,
        liveCameraId: liveCameraIdRef.current,
        previewCameraId: previewCameraIdRef.current,
        multiCamLayout,
      },
      msg => sendMessageRef.current(msg),
      () => {
        const host =
          typeof window !== 'undefined' &&
          window.location.hostname !== 'localhost' &&
          window.location.hostname !== '127.0.0.1'
            ? window.location.hostname
            : '';
        return host || hostIpsRef.current[0] || '';
      }
    );
    obsPublisherRef.current = publisher;
    return () => {
      publisher.destroy();
      obsPublisherRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publishObs]);

  // Keep OBS WebRTC tracks and synced program layout state up to date
  useEffect(() => {
    if (!publishObs) return;
    obsPublisherRef.current?.updateSnapshot({
      uiMode,
      slots,
      liveCameraId,
      previewCameraId,
      multiCamLayout,
    });
    obsPublisherRef.current?.sendMultiviewTelemetry(
      slots.map(s => ({
        slot: s.slot,
        audioLevel: s.audioLevel || 0,
        fps: s.fps,
        resolution: s.resolution,
        visionScore: s.visionScore,
      }))
    );

    if (!isWsConnected) return;

    const slotMeta = slots.map(s => ({
      slot: s.slot,
      id: s.id,
      name: s.name,
      isConnected: s.isConnected,
      isLive: s.isLive,
      isPreview: s.isPreview,
      localSource: s.localSource,
      sourceType: s.sourceType,
      hasStream: !!s.stream,
    }));

    const statePayload: ObsProgramState = {
      uiMode,
      liveCameraId,
      previewCameraId,
      multiCamLayout,
      pipPosition,
      videoFx,
      transitionType,
      slots: slotMeta,
      obsSettings,
    };

    const nextKey = JSON.stringify(statePayload);
    if (nextKey !== lastObsStateKeyRef.current) {
      lastObsStateKeyRef.current = nextKey;
      sendMessageRef.current({
        type: 'OBS_PROGRAM_STATE',
        payload: { state: statePayload },
      });
    }
  }, [
    publishObs,
    isWsConnected,
    uiMode,
    slots,
    liveCameraId,
    previewCameraId,
    multiCamLayout,
    pipPosition,
    videoFx,
    transitionType,
    obsSettings,
  ]);

  // Set audio routing based on live camera
  const updateAudioRouting = useCallback((activeLiveId: string | null) => {
    streamsRef.current.forEach((stream, camId) => {
      const isLive = activeLiveId === camId;
      stream.getAudioTracks().forEach(track => {
        track.enabled = isLive;
      });
    });
  }, []);
  const updateAudioRoutingRef = useRef(updateAudioRouting);
  updateAudioRoutingRef.current = updateAudioRouting;

  // Handle incoming remote offer from camera unit
  const handleRemoteOffer = useCallback(async (fromId: string, sdp: string, sdpType: string) => {
    try {
      console.log(`[WebRTC] Received offer from camera: ${fromId}`);
      let pc = peerConnectionsRef.current.get(fromId);
      if (pc) {
        try { pc.close(); } catch (_) {}
      }
      streamsRef.current.delete(fromId);

      remoteDescSetRef.current.set(fromId, false);
      pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
        ],
        bundlePolicy: 'max-bundle',
      });
      peerConnectionsRef.current.set(fromId, pc);

      pc.oniceconnectionstatechange = () => {
        console.log(`[WebRTC CAM ${fromId}] ICE state:`, pc?.iceConnectionState);
      };

      pc.onconnectionstatechange = () => {
        console.log(`[WebRTC CAM ${fromId}] PeerConnection state:`, pc?.connectionState);
      };

      pc.onicecandidate = event => {
        if (event.candidate) {
          let candidateStr = event.candidate.candidate;
          // Determine best LAN IP to replace .local mDNS anonymization
          const primaryIp =
            hostIpsRef.current[0] ||
            (typeof window !== 'undefined' && window.location.hostname !== 'localhost'
              ? window.location.hostname
              : '192.168.29.8');

          if (primaryIp && candidateStr.includes('.local')) {
            candidateStr = candidateStr.replace(/[\w-]+\.local/g, primaryIp);
          }

          sendMessageRef.current({
            type: 'ICE_CANDIDATE',
            payload: {
              fromId: 'host',
              targetCameraId: fromId,
              candidate: candidateStr,
              sdpMid: event.candidate.sdpMid,
              sdpMLineIndex: event.candidate.sdpMLineIndex,
            },
          });
        }
      };

      pc.ontrack = event => {
        console.log(`[WebRTC CAM ${fromId}] Track received:`, event.track.kind, event.track.id);

        // One stream per camera: senders that put audio and video in separate streams (Flutter APK
        // <= 1.1.0) would otherwise leave the slot with whichever track unmuted last.
        let stream = streamsRef.current.get(fromId) ?? event.streams?.[0];
        if (!stream) {
          stream = new MediaStream([event.track]);
        } else if (!stream.getTracks().some(t => t.id === event.track.id)) {
          stream.addTrack(event.track);
        }

        streamsRef.current.set(fromId, stream);
        event.track.enabled = true;

        const syncStreamToState = () => {
          if (visionAnalyzerRef.current && stream.getVideoTracks().length > 0) {
            visionAnalyzerRef.current.registerCamera(fromId, stream);
          }
          setSlots(prev =>
            prev.map(slot => (slot.id === fromId ? { ...slot, stream } : slot))
          );
        };

        // When track un-mutes (RTP packets actively flowing from camera), update React state
        event.track.onunmute = () => {
          console.log(`[WebRTC CAM ${fromId}] Media flowing (unmuted):`, event.track.kind);
          syncStreamToState();
        };

        // Audio meter setup
        let meter = audioMetersRef.current.get(fromId);
        if (!meter) {
          meter = new AudioMeter(level => {
            setSlots(prev =>
              prev.map(slot => (slot.id === fromId ? { ...slot, audioLevel: level } : slot))
            );
          });
          audioMetersRef.current.set(fromId, meter);
        }
        meter.attachStream(stream);

        // Apply audio routing
        updateAudioRoutingRef.current(liveCameraIdRef.current);

        // Update React state
        syncStreamToState();
      };

      // Set Remote Description (Offer)
      await pc.setRemoteDescription(
        new RTCSessionDescription({
          type: sdpType as RTCSdpType,
          sdp,
        })
      );
      remoteDescSetRef.current.set(fromId, true);

      // Drain queued ICE candidates
      const queued = pendingCandidatesRef.current.get(fromId) || [];
      for (const cand of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch (e) {
          console.warn('Error adding queued candidate:', e);
        }
      }
      pendingCandidatesRef.current.delete(fromId);

      // Create Answer
      const answer = await pc.createAnswer();

      // Pass the untouched answer directly into setLocalDescription
      await pc.setLocalDescription(answer);

      // Sanitize SDP candidate IPs for local network connection on Android
      let sanitizedSdp = answer.sdp || '';
      const primaryIp =
        hostIpsRef.current[0] ||
        (typeof window !== 'undefined' && window.location.hostname !== 'localhost'
          ? window.location.hostname
          : '192.168.29.8');

      if (primaryIp) {
        sanitizedSdp = sanitizedSdp.replace(/[\w-]+\.local/g, primaryIp);
      }

      sendMessageRef.current({
        type: 'WEBRTC_ANSWER',
        payload: {
          fromId: 'host',
          targetCameraId: fromId,
          sdp: sanitizedSdp,
          sdpType: answer.type,
        },
      });
      console.log(`[WebRTC CAM ${fromId}] Answer sent back to camera successfully`);
    } catch (err) {
      console.error('Error handling WebRTC offer for', fromId, err);
    }
  }, []);
  const handleRemoteOfferRef = useRef(handleRemoteOffer);
  handleRemoteOfferRef.current = handleRemoteOffer;

  // Handle incoming remote ICE Candidate
  const handleRemoteCandidate = useCallback(
    async (fromId: string, candidate: string, sdpMid?: string, sdpMLineIndex?: number) => {
      if (!candidate || !candidate.trim()) return;

      const pc = peerConnectionsRef.current.get(fromId);
      const isRemoteSet = remoteDescSetRef.current.get(fromId);

      if (pc && isRemoteSet) {
        try {
          await pc.addIceCandidate(
            new RTCIceCandidate({
              candidate,
              sdpMid,
              sdpMLineIndex,
            })
          );
        } catch (err) {
          console.error('Error adding ICE candidate for', fromId, err);
        }
      } else {
        const queue = pendingCandidatesRef.current.get(fromId) || [];
        queue.push({ candidate, sdpMid, sdpMLineIndex });
        pendingCandidatesRef.current.set(fromId, queue);
      }
    },
    []
  );
  const handleRemoteCandidateRef = useRef(handleRemoteCandidate);
  handleRemoteCandidateRef.current = handleRemoteCandidate;

  // Sync Camera List from Server
  const applyCameraList = useCallback((cameras: CameraPeerSummary[]) => {
    setSlots(prev => {
      return prev.map(slot => {
        if (slot.isVirtual) return slot;

        const peer = cameras.find(c => c.slot === slot.slot);
        if (peer) {
          // Keep existing slot.stream if active, else lookup from streamsRef
          const existingStream = slot.stream || streamsRef.current.get(peer.id) || null;
          return {
            ...slot,
            id: peer.id,
            name: peer.name,
            isLive: peer.isLive,
            isAudioMuted: peer.isAudioMuted,
            profile: peer.profile,
            sourceType: peer.sourceType || 'camera',
            isConnected: true,
            stream: existingStream,
            resolution: peer.profile === 'PROGRAM' ? '1280x720' : '640x360',
            fps: peer.profile === 'PROGRAM' ? 30 : 20,
          };
        } else {
          return {
            slot: slot.slot,
            id: null,
            name: `CAM ${slot.slot}`,
            isLive: false,
            isAudioMuted: true,
            profile: 'PREVIEW',
            isConnected: false,
            stream: null,
            audioLevel: 0,
            resolution: '640x360',
            fps: 20,
          };
        }
      });
    });
  }, []);
  const applyCameraListRef = useRef(applyCameraList);
  applyCameraListRef.current = applyCameraList;

  // Pre-fetch studio info once on initial mount
  useEffect(() => {
    fetch('/api/studio-info')
      .then(res => res.json())
      .then(data => {
        if (data.otp) setOtp(data.otp);
        if (data.hostIps && data.hostIps.length > 0) {
          setHostIps(data.hostIps);
          hostIpsRef.current = data.hostIps;
        }
        if (data.mainPort) setMainPort(data.mainPort);
        if (data.auxPort) setAuxPort(data.auxPort);
        if (data.httpsPort) setHttpsPort(data.httpsPort);
        if (data.cameras) applyCameraListRef.current(data.cameras);
      })
      .catch(err => console.warn('Could not pre-fetch studio info:', err));
  }, []);

  // Connect WebSocket to Server (Runs ONCE on mount with stable lifecycle)
  useEffect(() => {
    let isMounted = true;
    let retryTimer: NodeJS.Timeout | null = null;
    let ws: WebSocket | null = null;

    const connectWs = () => {
      if (!isMounted) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws?role=director${publishObs ? '&obsPublisher=1' : ''}`;

      ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!isMounted) {
          ws?.close();
          return;
        }
        lastObsStateKeyRef.current = '';
        setIsWsConnected(true);
      };

      ws.onmessage = event => {
        if (!isMounted) return;
        try {
          const msg: SignalMessage = JSON.parse(event.data);
          switch (msg.type) {
            case 'DIRECTOR_SYNC': {
              const { otp, liveCameraId: syncLiveId, cameras, hostIps: syncIps, mainPort: mPort, auxPort: aPort, httpsPort: hPort, obsViewers: syncObsViewers, streamViewers: syncStreamViewers } = msg.payload;
              if (otp) setOtp(otp);
              if (syncLiveId !== undefined) {
                setLiveCameraId(syncLiveId);
                liveCameraIdRef.current = syncLiveId;
              }
              if (syncIps && syncIps.length > 0) {
                setHostIps(syncIps);
                hostIpsRef.current = syncIps;
              }
              if (mPort) setMainPort(mPort);
              if (aPort) setAuxPort(aPort);
              if (hPort) setHttpsPort(hPort);
              applyCameraListRef.current(cameras || []);
              if (Array.isArray(syncObsViewers)) {
                setObsViewers(syncObsViewers);
              }
              const allViewers = Array.isArray(syncStreamViewers)
                ? syncStreamViewers
                : syncObsViewers;
              if (publishObs && Array.isArray(allViewers)) {
                obsPublisherRef.current?.syncViewers(allViewers);
              }
              break;
            }

            case 'MULTIVIEW_COMMAND': {
              if (publishObs && msg.payload) {
                multiviewCommandHandlerRef.current(msg.payload as MultiviewCommandAction);
              }
              break;
            }

            case 'OBS_VIEWERS_UPDATE': {
              setObsViewers(msg.payload?.viewers || []);
              break;
            }

            case 'OBS_VIEWER_JOINED': {
              if (publishObs && msg.payload?.obsId) {
                void obsPublisherRef.current?.handleViewerJoined(
                  msg.payload.obsId,
                  msg.payload.source || 'program'
                );
              }
              break;
            }

            case 'OBS_VIEWER_LEFT': {
              if (publishObs && msg.payload?.obsId) {
                obsPublisherRef.current?.handleViewerLeft(msg.payload.obsId);
              }
              break;
            }

            case 'OBS_WEBRTC_ANSWER': {
              if (publishObs && msg.payload?.obsId) {
                void obsPublisherRef.current?.handleAnswer(
                  msg.payload.obsId,
                  msg.payload.sdp,
                  msg.payload.sdpType
                );
              }
              break;
            }

            case 'OBS_ICE_CANDIDATE': {
              if (publishObs && msg.payload?.obsId) {
                void obsPublisherRef.current?.handleRemoteCandidate(
                  msg.payload.obsId,
                  msg.payload.candidate,
                  msg.payload.sdpMid,
                  msg.payload.sdpMLineIndex
                );
              }
              break;
            }

            case 'CAMERA_LIST_UPDATE': {
              const { cameras } = msg.payload;
              applyCameraListRef.current(cameras || []);
              break;
            }

            case 'TALLY_STATE': {
              const { liveCameraId: newLiveId } = msg.payload;
              setLiveCameraId(newLiveId);
              liveCameraIdRef.current = newLiveId;
              updateAudioRoutingRef.current(newLiveId);
              setSlots(prev =>
                prev.map(slot => {
                  const isNowLive = !!newLiveId && slot.id === newLiveId;
                  return {
                    ...slot,
                    isLive: isNowLive,
                    isAudioMuted: !isNowLive,
                    profile: isNowLive ? 'PROGRAM' : 'PREVIEW',
                    resolution: isNowLive ? '1280x720' : '640x360',
                    fps: isNowLive ? 30 : 20,
                  };
                })
              );
              break;
            }

            case 'WEBRTC_OFFER': {
              const { fromId, sdp, sdpType } = msg.payload;
              handleRemoteOfferRef.current(fromId, sdp, sdpType);
              break;
            }

            case 'ICE_CANDIDATE': {
              const { fromId, candidate, sdpMid, sdpMLineIndex } = msg.payload;
              handleRemoteCandidateRef.current(fromId, candidate, sdpMid, sdpMLineIndex);
              break;
            }

            case 'CAMERA_DISCONNECTED': {
              const { cameraId } = msg.payload;
              const pc = peerConnectionsRef.current.get(cameraId);
              if (pc) {
                pc.close();
                peerConnectionsRef.current.delete(cameraId);
              }
              const meter = audioMetersRef.current.get(cameraId);
              if (meter) {
                meter.destroy();
                audioMetersRef.current.delete(cameraId);
              }
              streamsRef.current.delete(cameraId);
              remoteDescSetRef.current.delete(cameraId);
              pendingCandidatesRef.current.delete(cameraId);
              if (visionAnalyzerRef.current) {
                visionAnalyzerRef.current.unregisterCamera(cameraId);
              }

              setLiveCameraId(prev => (prev === cameraId ? null : prev));
              if (liveCameraIdRef.current === cameraId) {
                liveCameraIdRef.current = null;
              }
              if (previewCameraIdRef.current === cameraId) {
                previewCameraIdRef.current = null;
                setPreviewCameraId(null);
              }

              setSlots(prev =>
                prev.map(slot =>
                  slot.id === cameraId
                    ? {
                        slot: slot.slot,
                        id: null,
                        name: `CAM ${slot.slot}`,
                        isLive: false,
                        isPreview: false,
                        isAudioMuted: true,
                        profile: 'PREVIEW',
                        isConnected: false,
                        stream: null,
                        audioLevel: 0,
                        resolution: '640x360',
                        fps: 20,
                      }
                    : slot
                )
              );
              break;
            }

            default:
              break;
          }
        } catch (err) {
          console.error('Error parsing director WebSocket message:', err);
        }
      };

      ws.onclose = () => {
        if (!isMounted) return;
        setIsWsConnected(false);
        if (!retryTimer) {
          retryTimer = setTimeout(() => {
            retryTimer = null;
            connectWs();
          }, 2500);
        }
      };

      ws.onerror = () => {
        if (ws?.readyState === WebSocket.OPEN) {
          ws.close();
        }
      };
    };

    connectWs();

    return () => {
      isMounted = false;
      if (retryTimer) clearTimeout(retryTimer);
      if (wsRef.current) {
        const socket = wsRef.current;
        wsRef.current = null;
        if (socket.readyState === WebSocket.OPEN) {
          socket.close();
        } else if (socket.readyState === WebSocket.CONNECTING) {
          socket.onopen = () => socket.close();
        }
      }
    };
  }, [publishObs]);

  const multiviewCommandHandlerRef = useRef<(cmd: MultiviewCommandAction) => void>(() => {});
  const takeLive = useCallback(
    (cameraId: string | null) => {
      const currentLive = liveCameraIdRef.current;
      const targetId = currentLive === cameraId ? null : cameraId;

      setLiveCameraId(targetId);
      liveCameraIdRef.current = targetId;
      lastAutoSwitchTimeRef.current = Date.now();
      updateAudioRoutingRef.current(targetId);

      // If we took preview live, move previous live to preview (flip-flop)
      if (targetId && previewCameraIdRef.current === targetId) {
        const nextPreview = currentLive;
        setPreviewCameraId(nextPreview);
        previewCameraIdRef.current = nextPreview;
      }

      // Instant UI update for zero latency
      setSlots(prev =>
        prev.map(slot => {
          const isNowLive = !!targetId && slot.id === targetId;
          const isNowPreview = !!previewCameraIdRef.current && slot.id === previewCameraIdRef.current;
          return {
            ...slot,
            isLive: isNowLive,
            isPreview: isNowPreview,
            isAudioMuted: !isNowLive,
            profile: isNowLive ? 'PROGRAM' : 'PREVIEW',
            resolution: isNowLive ? '1280x720' : '640x360',
            fps: isNowLive ? 30 : 20,
          };
        })
      );

      sendMessageRef.current({
        type: 'DIRECTOR_SWITCH_LIVE',
        payload: { cameraId: targetId },
      });
    },
    []
  );

  // AI Auto-Director based on Motion & Vision Quality Scoring
  useEffect(() => {
    const timer = setInterval(() => {
      const config = autoDirectorConfigRef.current;
      if (!config.enabled) return;

      const now = Date.now();
      const currentShotDuration = (now - lastAutoSwitchTimeRef.current) / 1000;
      if (currentShotDuration < config.minShotDurationSeconds) return;

      const currentLive = liveCameraIdRef.current;
      const currentSlots = slotsRef.current;

      // Filter connected slots with valid streams and vision scores
      const activeCandidates = currentSlots.filter(
        s => s.isConnected && s.id && s.visionScore && s.stream
      );

      if (activeCandidates.length <= 1) return;

      const currentLiveSlot = activeCandidates.find(s => s.id === currentLive);
      const currentLiveScore = currentLiveSlot?.visionScore?.combinedScore || 0;

      // Score candidates according to user priorities
      const candidatesWithCustomScore = activeCandidates
        .filter(s => s.id !== currentLive)
        .map(s => {
          let score = s.visionScore!.combinedScore;
          if (config.prioritizeMotion && !config.prioritizeClarity) {
            score = s.visionScore!.motionScore;
          } else if (config.prioritizeClarity && !config.prioritizeMotion) {
            score = s.visionScore!.clarityScore;
          }
          return { slot: s, score };
        })
        .sort((a, b) => b.score - a.score);

      const best = candidatesWithCustomScore[0];
      if (!best || !best.slot.id || !best.slot.visionScore) return;

      // Dynamic threshold: higher sensitivity means smaller score gap needed to switch
      const threshold = Math.max(8, Math.round((100 - config.sensitivity) * 0.25));

      if (best.score > currentLiveScore + threshold || (currentLiveScore < 15 && best.score > 25)) {
        console.log(
          `[AI Auto-Director] Cutting to ${best.slot.name} (Score: ${best.score}% vs Current: ${currentLiveScore}%)`
        );
        takeLive(best.slot.id);
        lastAutoSwitchTimeRef.current = now;
        setAutoDirectorLog(
          `AI Director: Switched to ${best.slot.name} (Motion ${best.slot.visionScore.motionScore}%, Clarity ${best.slot.visionScore.clarityScore}%)`
        );
        setTimeout(() => setAutoDirectorLog(null), 4000);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [takeLive]);

  const takePreview = useCallback((cameraId: string | null) => {
    const nextPreview = cameraId && previewCameraIdRef.current === cameraId ? null : cameraId;
    setPreviewCameraId(nextPreview);
    previewCameraIdRef.current = nextPreview;
    setSlots(prev =>
      prev.map(slot => ({
        ...slot,
        isPreview: !!nextPreview && slot.id === nextPreview,
      }))
    );
  }, []);

  const executeCut = useCallback(() => {
    const currentLive = liveCameraIdRef.current;
    const currentPvw = previewCameraIdRef.current;

    if (currentPvw) {
      takeLive(currentPvw);
      if (currentLive) {
        setPreviewCameraId(currentLive);
        previewCameraIdRef.current = currentLive;
      }
    } else {
      setSlots(prev => {
        const nextCam = prev.find(s => s.isConnected && s.id && s.id !== currentLive);
        if (nextCam && nextCam.id) {
          takeLive(nextCam.id);
        }
        return prev;
      });
    }
  }, [takeLive]);

  const executeAutoTake = useCallback(
    (durationMs = 500) => {
      if (isTransitioning) return;
      setIsTransitioning(true);
      const start = performance.now();

      const animate = (now: number) => {
        const elapsed = now - start;
        const progress = Math.min(1, elapsed / durationMs);
        setTbarPosition(Math.round(progress * 100));

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          executeCut();
          setTbarPosition(0);
          setIsTransitioning(false);
        }
      };
      requestAnimationFrame(animate);
    },
    [executeCut, isTransitioning]
  );

  const renameCamera = useCallback((cameraId: string, newName: string) => {
    setSlots(prev =>
      prev.map(slot => (slot.id === cameraId ? { ...slot, name: newName } : slot))
    );
    sendMessageRef.current({
      type: 'DIRECTOR_RENAME',
      payload: { cameraId, newName },
    });
  }, []);

  const kickCamera = useCallback((cameraId: string) => {
    // 1. Send kick command to server
    sendMessageRef.current({
      type: 'DIRECTOR_KICK',
      payload: { cameraId },
    });

    // 2. Proactively clean up WebRTC peer connection and streams locally
    const pc = peerConnectionsRef.current.get(cameraId);
    if (pc) {
      pc.close();
      peerConnectionsRef.current.delete(cameraId);
    }
    const meter = audioMetersRef.current.get(cameraId);
    if (meter) {
      meter.destroy();
      audioMetersRef.current.delete(cameraId);
    }
    streamsRef.current.delete(cameraId);
    remoteDescSetRef.current.delete(cameraId);
    pendingCandidatesRef.current.delete(cameraId);
    if (visionAnalyzerRef.current) {
      visionAnalyzerRef.current.unregisterCamera(cameraId);
    }

    // 3. Immediately reset slot and live/preview state
    setLiveCameraId(prev => (prev === cameraId ? null : prev));
    if (liveCameraIdRef.current === cameraId) {
      liveCameraIdRef.current = null;
    }
    if (previewCameraIdRef.current === cameraId) {
      previewCameraIdRef.current = null;
      setPreviewCameraId(null);
    }

    setSlots(prev =>
      prev.map(slot =>
        slot.id === cameraId
          ? {
              slot: slot.slot,
              id: null,
              name: `CAM ${slot.slot}`,
              isLive: false,
              isPreview: false,
              isAudioMuted: true,
              profile: 'PREVIEW',
              isConnected: false,
              stream: null,
              audioLevel: 0,
              resolution: '640x360',
              fps: 20,
            }
          : slot
      )
    );
  }, []);

  const regenerateOtp = useCallback(() => {
    sendMessageRef.current({
      type: 'DIRECTOR_NEW_OTP',
      payload: {},
    });
  }, []);

  // Local sources (simulator test feeds and webcams on this machine) share one slot path.
  const attachLocalSource = useCallback(
    (
      slotNumber: number,
      id: string,
      name: string,
      stream: MediaStream,
      stop: () => void,
      extra: Partial<CameraSlotData>
    ) => {
      const existing = virtualCleanupsRef.current.get(slotNumber);
      if (existing) existing();

      virtualCleanupsRef.current.set(slotNumber, stop);
      streamsRef.current.set(id, stream);
      if (visionAnalyzerRef.current) {
        visionAnalyzerRef.current.registerCamera(id, stream);
      }

      const meter = new AudioMeter(level => {
        setSlots(prev =>
          prev.map(s => (s.slot === slotNumber ? { ...s, audioLevel: level } : s))
        );
      });
      meter.attachStream(stream);
      audioMetersRef.current.set(id, meter);

      setSlots(prev =>
        prev.map(slot =>
          slot.slot === slotNumber
            ? {
                ...slot,
                id,
                name,
                isLive: false,
                isAudioMuted: true,
                profile: 'PREVIEW',
                isConnected: true,
                isVirtual: true,
                stream,
                resolution: '640x360',
                fps: 30,
                ...extra,
              }
            : slot
        )
      );
    },
    []
  );

  const addVirtualCamera = useCallback(
    (slotNumber: number) => {
      const virtualName = `Virtual Cam ${slotNumber}`;
      const { stream, stop } = createVirtualCameraStream(slotNumber, virtualName);
      attachLocalSource(slotNumber, `virtual-${slotNumber}-${Date.now()}`, virtualName, stream, stop, {
        localSource: 'simulator',
      });
    },
    [attachLocalSource]
  );

  const removeVirtualCamera = useCallback((slotNumber: number) => {
    const targetSlot = slotsRef.current.find(s => s.slot === slotNumber);
    if (targetSlot && targetSlot.id && visionAnalyzerRef.current) {
      visionAnalyzerRef.current.unregisterCamera(targetSlot.id);
    }
    if (targetSlot?.id) {
      audioMetersRef.current.get(targetSlot.id)?.stop();
      audioMetersRef.current.delete(targetSlot.id);
      streamsRef.current.delete(targetSlot.id);
    }
    const stop = virtualCleanupsRef.current.get(slotNumber);
    if (stop) {
      stop();
      virtualCleanupsRef.current.delete(slotNumber);
    }
    setSlots(prev =>
      prev.map(slot =>
        slot.slot === slotNumber
          ? {
              slot: slotNumber,
              id: null,
              name: `CAM ${slotNumber}`,
              isLive: false,
              isAudioMuted: true,
              profile: 'PREVIEW',
              isConnected: false,
              isVirtual: false,
              stream: null,
              audioLevel: 0,
              resolution: '640x360',
              fps: 20,
            }
          : slot
      )
    );
  }, []);

  // Attach a local capture stream (webcam or screen share) and free the slot if capture ends.
  const attachCaptureSource = useCallback(
    (
      slotNumber: number,
      id: string,
      name: string,
      stream: MediaStream,
      extra: Partial<CameraSlotData>,
      defaultResolution: string
    ) => {
      const video = stream.getVideoTracks()[0];
      const settings = video?.getSettings();
      const stop = () => stream.getTracks().forEach(t => t.stop());
      attachLocalSource(slotNumber, id, name, stream, stop, {
        resolution: settings?.width ? `${settings.width}x${settings.height}` : defaultResolution,
        fps: Math.round(settings?.frameRate ?? 30),
        ...extra,
      });
      // Browser "Stop sharing" bar or unplugged webcam frees its slot.
      video?.addEventListener('ended', () => removeVirtualCamera(slotNumber));
    },
    [attachLocalSource, removeVirtualCamera]
  );

  // Webcam on this machine → slot. Throws DOMException on permission / busy device (caller shows it).
  const addWebcamCamera = useCallback(
    async (slotNumber: number, device: WebcamDevice) => {
      const stream = await openWebcam(device);
      attachCaptureSource(
        slotNumber,
        `webcam-${slotNumber}-${Date.now()}`,
        device.label || `Webcam ${slotNumber}`,
        stream,
        {
          localSource: 'webcam',
          sourceType: 'camera',
          deviceId: device.deviceId,
        },
        '1280x720'
      );
    },
    [attachCaptureSource]
  );

  // Screen, window, or browser tab on this machine → slot.
  const addScreenShareCamera = useCallback(
    async (slotNumber: number) => {
      const stream = await openScreenShare();
      attachCaptureSource(
        slotNumber,
        `screen-${slotNumber}-${Date.now()}`,
        screenShareLabel(stream, slotNumber),
        stream,
        {
          localSource: 'screen',
          sourceType: 'screen',
        },
        '1920x1080'
      );
    },
    [attachCaptureSource]
  );

  useEffect(() => {
    multiviewCommandHandlerRef.current = (cmd: MultiviewCommandAction) => {
      switch (cmd.action) {
        case 'takeLive':
          takeLive(cmd.cameraId);
          break;
        case 'takePreview':
          takePreview(cmd.cameraId);
          break;
        case 'cut':
          executeCut();
          break;
        case 'autoTake':
          executeAutoTake();
          break;
        case 'rename':
          renameCamera(cmd.cameraId, cmd.newName);
          break;
        case 'kick':
          kickCamera(cmd.cameraId);
          break;
        case 'addVirtual':
          addVirtualCamera(cmd.slot);
          break;
        case 'removeVirtual':
          removeVirtualCamera(cmd.slot);
          break;
      }
    };
  }, [
    takeLive,
    takePreview,
    executeCut,
    executeAutoTake,
    renameCamera,
    kickCamera,
    addVirtualCamera,
    removeVirtualCamera,
  ]);

  // Release webcams / simulator feeds when the studio page unmounts, so camera lights turn off.
  useEffect(() => {
    const cleanups = virtualCleanupsRef.current;
    return () => cleanups.forEach(stop => stop());
  }, []);

  // Program Recording
  const startRecording = useCallback((programStream: MediaStream | null) => {
    if (!programStream || programStream.getTracks().length === 0) return;
    try {
      recordedChunksRef.current = [];
      let options: MediaRecorderOptions = {};
      if (typeof MediaRecorder.isTypeSupported === 'function') {
        if (MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')) {
          options = { mimeType: 'video/webm;codecs=vp8,opus' };
        } else if (MediaRecorder.isTypeSupported('video/webm')) {
          options = { mimeType: 'video/webm' };
        } else if (MediaRecorder.isTypeSupported('video/mp4')) {
          options = { mimeType: 'video/mp4' };
        }
      }
      const recorder = new MediaRecorder(programStream, options);

      recorder.ondataavailable = e => {
        if (e.data && e.data.size > 0) {
          recordedChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = `CamStudio-Record-${new Date().toISOString().replace(/[:.]/g, '-')}.webm`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }, 100);
      };

      recorder.start(1000);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordDuration(0);

      recordTimerRef.current = setInterval(() => {
        setRecordDuration(prev => prev + 1);
      }, 1000);
    } catch (err) {
      console.error('Failed to start recording:', err);
    }
  }, []);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    }
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    setIsRecording(false);
  }, []);

  // Snapshot Capture
  const takeSnapshot = useCallback((videoElement: HTMLVideoElement | null) => {
    if (!videoElement) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = videoElement.videoWidth || 1280;
      canvas.height = videoElement.videoHeight || 720;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoElement, 0, 0, canvas.width, canvas.height);
        const a = document.createElement('a');
        a.download = `CamStudio-Snapshot-${Date.now()}.png`;
        a.href = canvas.toDataURL('image/png');
        a.click();
      }
    } catch (err) {
      console.error('Failed to capture snapshot:', err);
    }
  }, []);

  return {
    slots,
    liveCameraId,
    previewCameraId,
    otp,
    hostIps,
    mainPort,
    auxPort,
    httpsPort,
    isWsConnected,
    masterVolume,
    setMasterVolume,
    isRecording,
    recordDuration,
    uptimeSeconds,
    transitionType,
    setTransitionType,
    tbarPosition,
    setTbarPosition,
    isTransitioning,
    takeLive,
    takePreview,
    executeCut,
    executeAutoTake,
    renameCamera,
    kickCamera,
    regenerateOtp,
    addVirtualCamera,
    removeVirtualCamera,
    addWebcamCamera,
    addScreenShareCamera,
    startRecording,
    stopRecording,
    takeSnapshot,
    multiCamLayout,
    setMultiCamLayout,
    pipPosition,
    setPipPosition,
    videoFx,
    setVideoFx,
    autoDirectorConfig,
    setAutoDirectorConfig,
    autoDirectorLog,
    obsViewers,
    publishObsSubtitles,
  };
}
