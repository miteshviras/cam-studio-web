'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MultiviewCommandAction,
  MultiviewSlotTelemetry,
  MultiviewStudioMeta,
  ObsProgramState,
  ObsSubtitleState,
} from '@/types/cam-studio';

export interface UseStudioRelayViewerOptions {
  source: string;
  videoTrackCount: number;
}

export function useStudioRelayViewer({
  source,
  videoTrackCount,
}: UseStudioRelayViewerOptions) {
  const [directorOnline, setDirectorOnline] = useState(false);
  const [isWsConnected, setIsWsConnected] = useState(false);
  const [programState, setProgramState] = useState<ObsProgramState | null>(null);
  const [subtitles, setSubtitles] = useState<ObsSubtitleState | null>(null);
  const [studioMeta, setStudioMeta] = useState<MultiviewStudioMeta | null>(null);
  const [videoStreams, setVideoStreams] = useState<(MediaStream | null)[]>(() =>
    new Array<MediaStream | null>(videoTrackCount).fill(null)
  );
  const [audioStream, setAudioStream] = useState<MediaStream | null>(null);
  const [telemetryBySlot, setTelemetryBySlot] = useState<Record<number, MultiviewSlotTelemetry>>({});

  const hostIpsRef = useRef<string[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

  const sendMultiviewCommand = useCallback((command: MultiviewCommandAction) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'MULTIVIEW_COMMAND', payload: command }));
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    let ws: WebSocket | null = null;
    let pc: RTCPeerConnection | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let streamRetryTimer: ReturnType<typeof setTimeout> | null = null;
    let remoteDescSet = false;
    let pendingCandidates: RTCIceCandidateInit[] = [];

    const emptyVideos = () => new Array<MediaStream | null>(videoTrackCount).fill(null);

    const resetPeer = () => {
      if (streamRetryTimer) {
        clearTimeout(streamRetryTimer);
        streamRetryTimer = null;
      }
      if (pc) {
        try {
          pc.close();
        } catch {}
        pc = null;
      }
      remoteDescSet = false;
      pendingCandidates = [];
      setVideoStreams(emptyVideos());
      setAudioStream(null);
      setTelemetryBySlot({});
    };

    const getPrimaryIp = () => {
      const host =
        window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1'
          ? window.location.hostname
          : '';
      return host || hostIpsRef.current[0] || '';
    };

    const handleOffer = async (sdp: string, sdpType: RTCSdpType) => {
      resetPeer();

      const nextPc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
        bundlePolicy: 'max-bundle',
      });
      pc = nextPc;

      const receivedVideos = emptyVideos();

      nextPc.ondatachannel = event => {
        if (event.channel.label !== 'multiview-telemetry') return;
        event.channel.onmessage = msgEvent => {
          if (!isMounted || pc !== nextPc) return;
          try {
            const parsed = JSON.parse(msgEvent.data);
            if (Array.isArray(parsed?.slots)) {
              const next: Record<number, MultiviewSlotTelemetry> = {};
              for (const item of parsed.slots) {
                if (typeof item?.slot === 'number') {
                  next[item.slot] = item;
                }
              }
              setTelemetryBySlot(next);
            }
          } catch {}
        };
      };

      nextPc.ontrack = event => {
        if (!isMounted || pc !== nextPc) return;
        const stream = new MediaStream([event.track]);

        if (event.track.kind === 'video') {
          const videoTransceivers = nextPc
            .getTransceivers()
            .filter(t => t.receiver.track?.kind === 'video');
          const idx = videoTransceivers.indexOf(event.transceiver);
          if (idx >= 0 && idx < videoTrackCount) {
            receivedVideos[idx] = stream;
            setVideoStreams([...receivedVideos]);
          }
        } else if (event.track.kind === 'audio') {
          setAudioStream(stream);
        }
      };

      nextPc.onicecandidate = event => {
        if (!event.candidate || !ws || ws.readyState !== WebSocket.OPEN) return;
        const candStr = event.candidate.candidate;
        const emit = (candidate: string) => {
          ws?.send(
            JSON.stringify({
              type: 'OBS_ICE_CANDIDATE',
              payload: {
                candidate,
                sdpMid: event.candidate?.sdpMid,
                sdpMLineIndex: event.candidate?.sdpMLineIndex,
              },
            })
          );
        };
        emit(candStr);
        const primaryIp = getPrimaryIp();
        if (primaryIp && candStr.includes('.local')) {
          emit(candStr.replace(/[\w-]+\.local/g, primaryIp));
        }
      };

      nextPc.onconnectionstatechange = () => {
        if (!isMounted || pc !== nextPc) return;
        if (nextPc.connectionState === 'failed' || nextPc.connectionState === 'disconnected') {
          if (!streamRetryTimer) {
            streamRetryTimer = setTimeout(() => {
              streamRetryTimer = null;
              if (ws && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'OBS_REQUEST_STREAM', payload: {} }));
              }
            }, 2000);
          }
        }
      };

      try {
        await nextPc.setRemoteDescription(new RTCSessionDescription({ type: sdpType, sdp }));
        remoteDescSet = true;
        for (const cand of pendingCandidates) {
          try {
            await nextPc.addIceCandidate(new RTCIceCandidate(cand));
          } catch {}
        }
        pendingCandidates = [];

        const answer = await nextPc.createAnswer();
        await nextPc.setLocalDescription(answer);
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: 'OBS_WEBRTC_ANSWER',
              payload: {
                sdp: answer.sdp,
                sdpType: answer.type,
              },
            })
          );
        }
      } catch (err) {
        console.error('[Relay Viewer] WebRTC handshake error:', err);
      }
    };

    const connect = () => {
      if (!isMounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws?role=obs&source=${encodeURIComponent(source)}`;
      ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!isMounted) return;
        setIsWsConnected(true);
      };

      ws.onmessage = event => {
        if (!isMounted) return;
        try {
          const msg = JSON.parse(event.data);
          switch (msg.type) {
            case 'OBS_INIT': {
              const {
                hostIps,
                directorOnline: dirOnline,
                programState: initState,
                subtitles: initSubs,
                otp,
                liveCameraId,
                cameras,
                mainPort,
                auxPort,
                httpsPort,
              } = msg.payload || {};
              if (Array.isArray(hostIps)) hostIpsRef.current = hostIps;
              setDirectorOnline(!!dirOnline);
              if (initState) setProgramState(initState);
              if (initSubs) setSubtitles(initSubs);
              if (otp) {
                setStudioMeta({
                  otp,
                  liveCameraId: liveCameraId ?? null,
                  cameras: Array.isArray(cameras) ? cameras : [],
                  hostIps: Array.isArray(hostIps) ? hostIps : [],
                  mainPort: mainPort || 3000,
                  auxPort: auxPort ?? null,
                  httpsPort: httpsPort ?? null,
                });
              }
              break;
            }

            case 'OBS_STUDIO_META': {
              const meta = msg.payload;
              if (meta) {
                if (Array.isArray(meta.hostIps)) hostIpsRef.current = meta.hostIps;
                setStudioMeta({
                  otp: meta.otp || '------',
                  liveCameraId: meta.liveCameraId ?? null,
                  cameras: Array.isArray(meta.cameras) ? meta.cameras : [],
                  hostIps: Array.isArray(meta.hostIps) ? meta.hostIps : [],
                  mainPort: meta.mainPort || 3000,
                  auxPort: meta.auxPort ?? null,
                  httpsPort: meta.httpsPort ?? null,
                });
              }
              break;
            }

            case 'OBS_DIRECTOR_STATUS': {
              const online = !!msg.payload?.directorOnline;
              setDirectorOnline(online);
              if (!online) resetPeer();
              break;
            }

            case 'OBS_PROGRAM_STATE': {
              setProgramState(msg.payload?.state || null);
              break;
            }

            case 'OBS_SUBTITLE_STATE': {
              setSubtitles(msg.payload || null);
              break;
            }

            case 'OBS_WEBRTC_OFFER': {
              const { sdp, sdpType } = msg.payload || {};
              if (sdp && sdpType) {
                setDirectorOnline(true);
                void handleOffer(sdp, sdpType);
              }
              break;
            }

            case 'OBS_ICE_CANDIDATE': {
              const { candidate, sdpMid, sdpMLineIndex } = msg.payload || {};
              if (!candidate) break;
              const init: RTCIceCandidateInit = { candidate, sdpMid, sdpMLineIndex };
              if (pc && remoteDescSet) {
                pc.addIceCandidate(new RTCIceCandidate(init)).catch(() => {});
              } else {
                pendingCandidates.push(init);
              }
              break;
            }

            default:
              break;
          }
        } catch (err) {
          console.error('[Relay Viewer] Error handling WS message:', err);
        }
      };

      ws.onclose = () => {
        if (!isMounted) return;
        setIsWsConnected(false);
        setDirectorOnline(false);
        resetPeer();
        if (!retryTimer) {
          retryTimer = setTimeout(() => {
            retryTimer = null;
            connect();
          }, 2000);
        }
      };

      ws.onerror = () => {
        if (ws?.readyState === WebSocket.OPEN) ws.close();
      };
    };

    connect();

    return () => {
      isMounted = false;
      if (retryTimer) clearTimeout(retryTimer);
      resetPeer();
      if (wsRef.current === ws) wsRef.current = null;
      if (ws) {
        if (ws.readyState === WebSocket.OPEN) ws.close();
        else if (ws.readyState === WebSocket.CONNECTING) ws.onopen = () => ws?.close();
      }
    };
  }, [source, videoTrackCount]);

  return {
    directorOnline,
    isWsConnected,
    programState,
    subtitles,
    studioMeta,
    videoStreams,
    audioStream,
    telemetryBySlot,
    sendMultiviewCommand,
  };
}
