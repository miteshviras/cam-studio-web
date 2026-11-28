'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  ObsProgramState,
  ObsSlotMeta,
  ObsStandbyMode,
  ObsSubtitleState,
} from '@/types/cam-studio';
import { computeVideoFilterCss } from '@/lib/video-fx';
import { Tv, VolumeX } from 'lucide-react';

function normalizeSourceParam(rawSlot: string | null, rawSource: string | null): string {
  if (rawSlot) {
    const n = parseInt(rawSlot, 10);
    if (n >= 1 && n <= 8) return `slot-${n}`;
  }
  const value = (rawSource || 'program').trim().toLowerCase();
  if (value === 'program' || value === 'pgm') return 'program';
  const match = value.match(/^(?:slot[-_]?|cam[-_]?)?([1-8])$/);
  if (match) return `slot-${match[1]}`;
  return 'program';
}

function StreamVideo({
  stream,
  filterCss,
  fit,
  className = '',
}: {
  stream: MediaStream | null;
  filterCss: string;
  fit: 'contain' | 'cover';
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (stream) {
      if (video.srcObject !== stream) {
        video.srcObject = stream;
      }
      video.muted = true;
      video.playsInline = true;
      video.play().catch(() => {});
    } else {
      video.srcObject = null;
    }
  }, [stream]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      style={{ filter: filterCss }}
      className={`w-full h-full ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${className}`}
    />
  );
}

export function ObsOutputView() {
  const searchParams = useSearchParams();

  const source = useMemo(
    () => normalizeSourceParam(searchParams.get('slot'), searchParams.get('source')),
    [searchParams]
  );
  const audioEnabled = searchParams.get('audio') !== '0';
  const fxEnabled = searchParams.get('fx') !== '0';
  const ccEnabled = searchParams.get('cc') !== '0';
  const showLabels = searchParams.get('labels') === '1';
  const fit: 'contain' | 'cover' = searchParams.get('fit') === 'cover' ? 'cover' : 'contain';
  const standbyParam = searchParams.get('standby');
  const standby: ObsStandbyMode =
    standbyParam === 'transparent' || standbyParam === 'slate' ? standbyParam : 'black';

  const [directorOnline, setDirectorOnline] = useState(false);
  const [programState, setProgramState] = useState<ObsProgramState | null>(null);
  const [subtitles, setSubtitles] = useState<ObsSubtitleState | null>(null);
  const [videoStreams, setVideoStreams] = useState<(MediaStream | null)[]>([
    null,
    null,
    null,
    null,
  ]);
  const [audioStream, setAudioStream] = useState<MediaStream | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const audioRef = useRef<HTMLAudioElement>(null);
  const hostIpsRef = useRef<string[]>([]);

  // Apply genuine page transparency for OBS Browser Source when standby=transparent
  useEffect(() => {
    const root = document.documentElement;
    if (standby === 'transparent') {
      root.classList.add('obs-transparent');
    } else {
      root.classList.remove('obs-transparent');
    }
    return () => {
      root.classList.remove('obs-transparent');
    };
  }, [standby]);

  // Connect to signaling WebSocket and establish WebRTC receive connection from Director
  useEffect(() => {
    let isMounted = true;
    let ws: WebSocket | null = null;
    let pc: RTCPeerConnection | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let streamRetryTimer: ReturnType<typeof setTimeout> | null = null;
    let remoteDescSet = false;
    let pendingCandidates: RTCIceCandidateInit[] = [];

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
      setVideoStreams([null, null, null, null]);
      setAudioStream(null);
    };

    const getPrimaryIp = () =>
      hostIpsRef.current[0] ||
      (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1'
        ? window.location.hostname
        : '');

    const handleOffer = async (sdp: string, sdpType: RTCSdpType) => {
      resetPeer();

      const nextPc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
        bundlePolicy: 'max-bundle',
      });
      pc = nextPc;

      const receivedVideos: (MediaStream | null)[] = [null, null, null, null];

      nextPc.ontrack = event => {
        if (!isMounted || pc !== nextPc) return;
        const stream = new MediaStream([event.track]);

        if (event.track.kind === 'video') {
          const videoTransceivers = nextPc
            .getTransceivers()
            .filter(t => t.receiver.track?.kind === 'video');
          const idx = videoTransceivers.indexOf(event.transceiver);
          if (idx >= 0 && idx < 4) {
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
        console.error('[OBS Viewer] WebRTC handshake error:', err);
      }
    };

    const connect = () => {
      if (!isMounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws?role=obs&source=${encodeURIComponent(source)}`;
      ws = new WebSocket(wsUrl);

      ws.onmessage = event => {
        if (!isMounted) return;
        try {
          const msg = JSON.parse(event.data);
          switch (msg.type) {
            case 'OBS_INIT': {
              const { hostIps, directorOnline: dirOnline, programState: initState, subtitles: initSubs } =
                msg.payload || {};
              if (Array.isArray(hostIps)) hostIpsRef.current = hostIps;
              setDirectorOnline(!!dirOnline);
              if (initState) setProgramState(initState);
              if (initSubs) setSubtitles(initSubs);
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
          console.error('[OBS Viewer] Error handling WS message:', err);
        }
      };

      ws.onclose = () => {
        if (!isMounted) return;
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
      if (ws) {
        if (ws.readyState === WebSocket.OPEN) ws.close();
        else if (ws.readyState === WebSocket.CONNECTING) ws.onopen = () => ws?.close();
      }
    };
  }, [source]);

  // Derived active state
  const isProgramMode = source === 'program';
  const slotNum = isProgramMode ? null : parseInt(source.replace('slot-', ''), 10);

  const slots = useMemo(() => programState?.slots ?? [], [programState?.slots]);
  const liveSlot: ObsSlotMeta | null =
    slots.find(s => s.id && s.id === programState?.liveCameraId) || null;
  const previewSlot: ObsSlotMeta | null =
    slots.find(s => s.id && s.id === programState?.previewCameraId) || null;
  const secondarySlot: ObsSlotMeta | null =
    previewSlot ||
    slots.find(s => s.isConnected && s.id !== liveSlot?.id) ||
    slots[1] ||
    null;

  const quadSlots = useMemo(() => {
    const first = liveSlot || slots[0] || null;
    const second = secondarySlot;
    const remaining = slots.filter(s => s.id !== first?.id && s.id !== second?.id);
    return [first, second, remaining[0] || slots[2] || null, remaining[1] || slots[3] || null];
  }, [liveSlot, secondarySlot, slots]);

  const targetSlot: ObsSlotMeta | null = slotNum
    ? slots.find(s => s.slot === slotNum) || null
    : null;

  const isFeedActive = isProgramMode
    ? !!(directorOnline && liveSlot?.hasStream && videoStreams[0])
    : !!(directorOnline && targetSlot?.isConnected && targetSlot?.hasStream && videoStreams[0]);

  const effectiveLayout =
    !isProgramMode
      ? 'SOLO'
      : programState?.uiMode === 'easy'
      ? 'SOLO'
      : programState?.multiCamLayout ?? 'SOLO';

  const filterCss = useMemo(
    () => (fxEnabled ? computeVideoFilterCss(programState?.videoFx) : 'none'),
    [fxEnabled, programState?.videoFx]
  );

  // Audio playback element (kept mounted separately from layout video nodes)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const shouldPlayAudio = audioEnabled && isFeedActive && !!audioStream;
    if (!shouldPlayAudio) {
      audio.muted = true;
      if (!audioStream) audio.srcObject = null;
      return;
    }

    if (audio.srcObject !== audioStream) {
      audio.srcObject = audioStream;
    }
    audio.muted = false;
    audio.volume = 1;
    audio
      .play()
      .then(() => setAutoplayBlocked(false))
      .catch(err => {
        if (err?.name === 'NotAllowedError') {
          setAutoplayBlocked(true);
        }
      });
  }, [audioEnabled, isFeedActive, audioStream]);

  const unlockAudio = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = false;
    audio
      .play()
      .then(() => setAutoplayBlocked(false))
      .catch(() => {});
  };

  const containerBgClass =
    standby === 'transparent' && (!isFeedActive || (effectiveLayout === 'SOLO' && fit === 'contain'))
      ? 'bg-transparent'
      : 'bg-black';

  return (
    <div className={`relative w-screen h-screen overflow-hidden select-none ${containerBgClass}`}>
      {/* Hidden continuous audio element for OBS Browser Source audio mixer */}
      <audio ref={audioRef} autoPlay playsInline className="hidden" />

      {isFeedActive ? (
        <>
          {/* 1. SOLO (or Single Slot feed) */}
          {effectiveLayout === 'SOLO' && (
            <StreamVideo
              stream={videoStreams[0]}
              filterCss={filterCss}
              fit={fit}
              className="absolute inset-0"
            />
          )}

          {/* 2. PIP (Picture-in-Picture) */}
          {effectiveLayout === 'PIP' && (
            <div className="absolute inset-0 w-full h-full bg-black">
              <StreamVideo stream={videoStreams[0]} filterCss={filterCss} fit={fit} />
              {secondarySlot && secondarySlot.hasStream && videoStreams[1] && (
                <div
                  className={`absolute z-20 w-[28%] aspect-video rounded-xl overflow-hidden border-2 border-white/25 shadow-2xl ${
                    programState?.pipPosition === 'top-left'
                      ? 'top-6 left-6'
                      : programState?.pipPosition === 'top-right'
                      ? 'top-6 right-6'
                      : programState?.pipPosition === 'bottom-left'
                      ? 'bottom-6 left-6'
                      : 'bottom-6 right-6'
                  }`}
                >
                  <StreamVideo stream={videoStreams[1]} filterCss={filterCss} fit="cover" />
                  {showLabels && (
                    <div className="absolute top-2 left-2 bg-black/75 text-white font-mono text-xs px-2 py-0.5 rounded">
                      {secondarySlot.name}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 3. SPLIT (Side-by-Side 2-Up) */}
          {effectiveLayout === 'SPLIT' && (
            <div className="absolute inset-0 grid grid-cols-2 gap-2 p-2 bg-black">
              <div className="relative h-full w-full rounded-lg overflow-hidden bg-[#0b0d13]">
                <StreamVideo stream={videoStreams[0]} filterCss={filterCss} fit="cover" />
                {showLabels && liveSlot && (
                  <div className="absolute top-3 left-3 bg-red-600 text-white font-mono text-xs font-bold px-2.5 py-0.5 rounded">
                    ● {liveSlot.name}
                  </div>
                )}
              </div>
              <div className="relative h-full w-full rounded-lg overflow-hidden bg-[#0b0d13]">
                {secondarySlot && secondarySlot.hasStream && videoStreams[1] ? (
                  <>
                    <StreamVideo stream={videoStreams[1]} filterCss={filterCss} fit="cover" />
                    {showLabels && (
                      <div className="absolute top-3 left-3 bg-black/75 text-white font-mono text-xs font-bold px-2.5 py-0.5 rounded">
                        {secondarySlot.name}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="w-full h-full bg-black" />
                )}
              </div>
            </div>
          )}

          {/* 4. QUAD (4-Up Grid) */}
          {effectiveLayout === 'QUAD' && (
            <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-2 p-2 bg-black">
              {quadSlots.map((qSlot, idx) => (
                <div
                  key={idx}
                  className="relative h-full w-full rounded-lg overflow-hidden bg-[#0b0d13]"
                >
                  {qSlot && qSlot.hasStream && videoStreams[idx] ? (
                    <>
                      <StreamVideo
                        stream={videoStreams[idx]}
                        filterCss={filterCss}
                        fit="cover"
                      />
                      {showLabels && (
                        <div
                          className={`absolute top-2.5 left-2.5 font-mono text-xs font-bold px-2 py-0.5 rounded ${
                            qSlot.id === liveSlot?.id
                              ? 'bg-red-600 text-white'
                              : 'bg-black/75 text-white'
                          }`}
                        >
                          {qSlot.name}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="w-full h-full bg-black" />
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Optional Corner Label for single-camera / SOLO mode */}
          {showLabels && effectiveLayout === 'SOLO' && (isProgramMode ? liveSlot : targetSlot) && (
            <div className="absolute top-5 left-5 z-30 flex items-center gap-2 bg-black/70 backdrop-blur-sm border border-white/15 px-3 py-1 rounded-md font-mono text-xs font-bold text-white">
              {(isProgramMode ? liveSlot?.isLive : targetSlot?.isLive) && (
                <span className="w-2 h-2 rounded-full bg-red-500" />
              )}
              <span>
                CAM {(isProgramMode ? liveSlot : targetSlot)?.slot} •{' '}
                {(isProgramMode ? liveSlot : targetSlot)?.name}
              </span>
            </div>
          )}

          {/* Lower-Third Broadcast Banner (Program mode with fx=1) */}
          {isProgramMode && fxEnabled && programState?.videoFx?.showLowerThird && (
            <div className="absolute bottom-10 left-8 z-30 max-w-[75%] flex flex-col pointer-events-none">
              <div className="flex items-center gap-2 bg-gradient-to-r from-red-600 to-red-800 text-white font-mono font-bold text-sm px-4 py-1.5 rounded-t-md uppercase tracking-wider w-fit shadow-md">
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                <span>{programState.videoFx.lowerThirdTitle || 'LIVE BROADCAST'}</span>
              </div>
              <div className="bg-black/90 backdrop-blur-md border-l-4 border-red-500 text-zinc-100 font-sans text-base font-medium px-4 py-2 rounded-b-md shadow-2xl">
                {programState.videoFx.lowerThirdSubtitle || 'Cam Studio Multi-Camera Production'}
              </div>
            </div>
          )}

          {/* Synced Live Subtitles */}
          {isProgramMode && ccEnabled && subtitles?.enabled && subtitles.lines.length > 0 && (
            <div
              aria-live="polite"
              className={`absolute inset-x-0 ${
                fxEnabled && programState?.videoFx?.showLowerThird ? 'bottom-32' : 'bottom-10'
              } z-30 flex flex-col items-center gap-1.5 px-10 pointer-events-none`}
            >
              {subtitles.lines.map((line, i) => (
                <p
                  key={i}
                  className="max-w-[85%] text-center leading-snug bg-black/80 px-4 py-1.5 rounded-md shadow-lg"
                >
                  {line.tr !== undefined && (
                    <span className="block text-sm md:text-base text-white/70">{line.orig}</span>
                  )}
                  <span className="block text-lg md:text-2xl font-semibold text-white">
                    {line.tr ?? line.orig}
                  </span>
                </p>
              ))}
            </div>
          )}

          {/* Watermark Bug */}
          {isProgramMode && fxEnabled && programState?.videoFx?.showWatermark && (
            <div className="absolute top-6 right-6 z-30 flex items-center gap-2 bg-black/60 backdrop-blur-sm border border-white/10 px-3 py-1 rounded-md pointer-events-none">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span className="font-mono text-xs font-bold text-white tracking-widest">
                LIVE • CAMSTUDIO
              </span>
            </div>
          )}
        </>
      ) : standby === 'slate' ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-[#0b0d13] via-[#0f1117] to-[#0b0d13] text-center p-8">
          <div className="w-16 h-16 rounded-2xl bg-[#161922] border border-[#262b3a] flex items-center justify-center mb-4 shadow-xl">
            <Tv className="w-8 h-8 text-red-500" />
          </div>
          <p className="text-lg font-mono font-bold text-white uppercase tracking-widest">
            {!directorOnline
              ? 'CAMSTUDIO • WAITING FOR DIRECTOR'
              : isProgramMode
              ? 'CAMSTUDIO • PROGRAM STANDBY'
              : `CAM ${slotNum} • OFFLINE`}
          </p>
          <p className="text-xs font-mono text-[#8a90a2] mt-2">
            {!directorOnline
              ? 'Keep the CamStudio Director tab open in your browser.'
              : isProgramMode
              ? 'Take a camera LIVE in CamStudio to begin output.'
              : `Connect a camera to slot ${slotNum} in CamStudio.`}
          </p>
        </div>
      ) : null}

      {/* Shown only in normal desktop browsers if autoplay with sound was blocked (never in OBS CEF) */}
      {autoplayBlocked && audioEnabled && isFeedActive && (
        <button
          type="button"
          onClick={unlockAudio}
          className="absolute bottom-4 right-4 z-50 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/85 hover:bg-black text-white border border-white/20 text-xs font-mono shadow-xl"
        >
          <VolumeX className="w-3.5 h-3.5 text-amber-400" />
          <span>Click to unmute browser preview</span>
        </button>
      )}
    </div>
  );
}
