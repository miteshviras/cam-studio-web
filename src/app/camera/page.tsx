'use client';

import React, { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { listWebcams, webcamErrorMessage, WebcamDevice } from '@/lib/webcam';
import {
  isScreenShareSupported,
  openScreenShare,
  screenShareErrorMessage,
} from '@/lib/screenshare';
import {
  Camera,
  MonitorUp,
  Radio,
  RefreshCw,
} from 'lucide-react';

const noopSubscribe = () => () => {};

export default function CameraUnitPage() {
  const [otp, setOtp] = useState('');
  const [deviceName, setDeviceName] = useState('Web Camera');
  const [deviceId, setDeviceId] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [isLive, setIsLive] = useState(false);
  const [slot, setSlot] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cameras, setCameras] = useState<WebcamDevice[]>([]);
  const [cameraId, setCameraId] = useState('');
  const [sourceMode, setSourceMode] = useState<'camera' | 'screen'>('camera');
  const [hasScreenStream, setHasScreenStream] = useState(false);

  const canScreenShare = useSyncExternalStore(
    noopSubscribe,
    isScreenShareSupported,
    () => false
  );

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const deviceNameTouchedRef = useRef(false);

  // Initialize device id and name on client mount
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setDeviceId('cam-' + Math.random().toString(36).substring(2, 10));
      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
      setDeviceName(isMobile ? 'Mobile Phone' : 'Web Cam');
      const params = new URLSearchParams(window.location.search);
      const urlOtp = params.get('otp');
      if (urlOtp && urlOtp.length === 6) {
        setOtp(urlOtp);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (wsRef.current) wsRef.current.close();
      if (pcRef.current) pcRef.current.close();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }
    };
  }, []);

  const syncSenderTracks = async (nextStream: MediaStream) => {
    const pc = pcRef.current;
    if (!pc) return;
    for (const track of nextStream.getTracks()) {
      const sender = pc.getSenders().find(s => s.track?.kind === track.kind);
      if (sender) {
        await sender.replaceTrack(track);
      }
    }
  };

  const notifySourceType = (nextMode: 'camera' | 'screen') => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && isConnected) {
      ws.send(
        JSON.stringify({
          type: 'SOURCE_TYPE_UPDATE',
          payload: { cameraId: deviceId, sourceType: nextMode },
        })
      );
    }
  };

  // Opens a camera (default: back camera on phones, first webcam on laptops). While streaming,
  // the new tracks are swapped into the live WebRTC connection without reconnecting.
  const startCamera = async (camId?: string) => {
    try {
      // Stop first: many phones can't open a second camera while one is running.
      streamRef.current?.getTracks().forEach(t => t.stop());

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          ...(camId ? { deviceId: { exact: camId } } : { facingMode: 'environment' }),
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: true,
      });
      streamRef.current = stream;
      setSourceMode('camera');
      setHasScreenStream(false);
      if (!deviceNameTouchedRef.current && !isConnected) {
        const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
        setDeviceName(isMobile ? 'Mobile Phone' : 'Web Cam');
      }

      await syncSenderTracks(stream);
      notifySourceType('camera');

      setErrorMsg(null);
      setCameraId(stream.getVideoTracks()[0]?.getSettings().deviceId ?? camId ?? '');
      setCameras(await listWebcams()); // names are readable once permission is granted
      return stream;
    } catch (err) {
      setErrorMsg(webcamErrorMessage(err));
      return null;
    }
  };

  const startScreenShare = async () => {
    try {
      const stream = await openScreenShare();
      // Preserve prior tracks until picker confirms so cancelling leaves the current feed untouched.
      const prevStream = streamRef.current;
      const keepAudioTrack =
        stream.getAudioTracks().length === 0 ? prevStream?.getAudioTracks()[0] ?? null : null;

      prevStream?.getTracks().forEach(t => {
        if (t !== keepAudioTrack) t.stop();
      });
      if (keepAudioTrack && keepAudioTrack.readyState === 'live') {
        stream.addTrack(keepAudioTrack);
      }

      streamRef.current = stream;
      setSourceMode('screen');
      setHasScreenStream(true);
      if (!deviceNameTouchedRef.current && !isConnected) {
        setDeviceName('Screen Share');
      }

      const videoTrack = stream.getVideoTracks()[0];
      videoTrack?.addEventListener('ended', () => {
        if (streamRef.current === stream) {
          setHasScreenStream(false);
          setErrorMsg('Screen sharing stopped. Pick another screen or switch to Camera.');
        }
      });

      await syncSenderTracks(stream);
      notifySourceType('screen');
      setErrorMsg(null);
      return stream;
    } catch (err) {
      const isCancel = err instanceof DOMException && err.name === 'NotAllowedError';
      if (!isCancel) {
        setErrorMsg(screenShareErrorMessage(err));
      }
      return null;
    }
  };

  const switchCamera = () => {
    if (cameras.length < 2) return;
    const i = cameras.findIndex(c => c.deviceId === cameraId);
    startCamera(cameras[(i + 1) % cameras.length].deviceId);
  };

  // Camera access needs HTTPS on any address other than localhost: hop to the studio's HTTPS port,
  // otherwise open the camera preview straight away.
  useEffect(() => {
    if (!window.isSecureContext) {
      fetch('/api/studio-info')
        .then(r => r.json())
        .then(info => {
          if (info.httpsPort) {
            const { hostname, pathname, search } = window.location;
            window.location.replace(`https://${hostname}:${info.httpsPort}${pathname}${search}`);
          } else {
            setErrorMsg('This browser only allows the camera on a secure (https://) link. Ask the director for the Web Camera Link.');
          }
        })
        .catch(() => setErrorMsg('Could not reach the studio. Check that this device is on the same Wi-Fi.'));
      return;
    }
    // State updates inside startCamera all happen after `await getUserMedia`, not synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
    startCamera();
  }, []);

  // Show the current stream in whichever <video> is on screen (setup preview or viewfinder).
  useEffect(() => {
    const video = videoRef.current;
    if (video && streamRef.current && video.srcObject !== streamRef.current) {
      video.srcObject = streamRef.current;
      video.play().catch(() => {});
    }
  });

  const handleJoin = async () => {
    if (otp.length < 6) {
      setErrorMsg('Please enter the 6-digit OTP from the Host');
      return;
    }

    setErrorMsg(null);
    const stream =
      streamRef.current ??
      (sourceMode === 'screen'
        ? await startScreenShare()
        : await startCamera(cameraId || undefined));
    if (!stream) return;

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        // Send JOIN_REQUEST
        ws.send(
          JSON.stringify({
            type: 'JOIN_REQUEST',
            payload: {
              otp,
              deviceId,
              deviceName: deviceName.trim() || 'Camera Unit',
              sourceType: sourceMode,
            },
          })
        );
      };

      ws.onmessage = async event => {
        try {
          const msg = JSON.parse(event.data);
          switch (msg.type) {
            case 'JOIN_RESPONSE': {
              if (msg.payload.success) {
                setSlot(msg.payload.slot);
                setIsConnected(true);
                // Start WebRTC streaming
                initWebRTC(ws, stream);
              } else {
                setErrorMsg(`Join failed: ${msg.payload.error || 'Check OTP'}`);
                ws.close();
              }
              break;
            }

            case 'TALLY_STATE': {
              const liveId = msg.payload.liveCameraId;
              setIsLive(liveId === deviceId);
              break;
            }

            case 'RENAME_DEVICE': {
              if (msg.payload.cameraId === deviceId) {
                setDeviceName(msg.payload.newName);
              }
              break;
            }

            case 'SET_STREAM_PROFILE': {
              // Adjust profile if needed
              break;
            }

            case 'WEBRTC_ANSWER': {
              if (pcRef.current) {
                await pcRef.current.setRemoteDescription(
                  new RTCSessionDescription({
                    type: msg.payload.sdpType,
                    sdp: msg.payload.sdp,
                  })
                );
              }
              break;
            }

            case 'ICE_CANDIDATE': {
              if (pcRef.current && msg.payload.candidate) {
                await pcRef.current.addIceCandidate(
                  new RTCIceCandidate({
                    candidate: msg.payload.candidate,
                    sdpMid: msg.payload.sdpMid,
                    sdpMLineIndex: msg.payload.sdpMLineIndex,
                  })
                );
              }
              break;
            }

            case 'DISCONNECT': {
              handleDisconnect();
              break;
            }

            default:
              break;
          }
        } catch (e) {
          console.error('Error handling message:', e);
        }
      };

      ws.onclose = () => {
        handleDisconnect();
      };
    } catch (err: unknown) {
      setErrorMsg('Failed to connect: ' + (err instanceof Error ? err.message : String(err)));
    }
  };

  const initWebRTC = async (ws: WebSocket, stream: MediaStream) => {
    try {
      const pc = new RTCPeerConnection({ iceServers: [] });
      pcRef.current = pc;

      stream.getTracks().forEach(track => {
        pc.addTrack(track, stream);
      });

      pc.onicecandidate = event => {
        if (event.candidate) {
          ws.send(
            JSON.stringify({
              type: 'ICE_CANDIDATE',
              payload: {
                fromId: deviceId,
                candidate: event.candidate.candidate,
                sdpMid: event.candidate.sdpMid,
                sdpMLineIndex: event.candidate.sdpMLineIndex,
              },
            })
          );
        }
      };

      const offer = await pc.createOffer({
        offerToReceiveAudio: false,
        offerToReceiveVideo: false,
      });

      await pc.setLocalDescription(offer);

      ws.send(
        JSON.stringify({
          type: 'WEBRTC_OFFER',
          payload: {
            fromId: deviceId,
            sdp: offer.sdp,
            sdpType: offer.type,
          },
        })
      );
    } catch (err) {
      console.error('Error creating WebRTC offer:', err);
    }
  };

  const handleDisconnect = () => {
    setIsConnected(false);
    setIsLive(false);
    setSlot(null);
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
  };

  // Viewfinder Screen when Connected
  if (isConnected) {
    return (
      <div
        className={`fixed inset-0 bg-black flex flex-col justify-between select-none transition-all duration-300 ${
          isLive
            ? 'border-[8px] border-red-600 ring-8 ring-red-600/30'
            : 'border-[4px] border-emerald-500'
        }`}
      >
        {/* Fullscreen Video Viewfinder */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full ${
            sourceMode === 'screen' ? 'object-contain' : 'object-cover'
          }`}
        />

        {/* Top Tally Banner */}
        <div className="relative z-10 p-4 bg-gradient-to-b from-black/80 via-black/40 to-transparent flex items-center justify-between text-white">
          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-md text-xs font-bold font-mono tracking-wider ${
                isLive ? 'bg-red-600 animate-pulse' : 'bg-emerald-600'
              }`}
            >
              CAM {slot}
            </span>
            <span className="text-sm font-semibold drop-shadow">{deviceName}</span>
          </div>

          <div
            className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold tracking-wider ${
              isLive
                ? 'bg-red-600 text-white shadow-lg shadow-red-600/40 animate-pulse'
                : 'bg-emerald-950/80 text-emerald-400 border border-emerald-500/50'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            {isLive ? 'LIVE • ON AIR' : 'STANDBY'}
          </div>
        </div>

        {/* Bottom Camera Controls */}
        <div className="relative z-10 p-4 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-2">
            {sourceMode === 'camera' && cameras.length > 1 && (
              <button
                onClick={switchCamera}
                className="p-2.5 rounded-full bg-zinc-900/80 border border-zinc-700/80 hover:bg-zinc-800 text-white shadow-lg"
                title="Switch to next camera"
                aria-label="Switch to next camera"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}
            {canScreenShare && (
              <button
                onClick={() =>
                  sourceMode === 'screen' ? startCamera(cameraId || undefined) : startScreenShare()
                }
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold shadow-lg transition-all ${
                  sourceMode === 'screen'
                    ? 'bg-violet-600/80 hover:bg-violet-600 border-violet-400 text-white'
                    : 'bg-zinc-900/80 hover:bg-zinc-800 border-zinc-700/80 text-zinc-200'
                }`}
                title={sourceMode === 'screen' ? 'Switch back to Camera' : 'Share Screen / Window'}
              >
                {sourceMode === 'screen' ? (
                  <>
                    <Camera className="w-4 h-4" />
                    <span>Camera</span>
                  </>
                ) : (
                  <>
                    <MonitorUp className="w-4 h-4" />
                    <span>Screen</span>
                  </>
                )}
              </button>
            )}
            {sourceMode === 'screen' && canScreenShare && (
              <button
                onClick={startScreenShare}
                className="px-3 py-2 rounded-xl bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-700/80 text-xs font-semibold text-zinc-200 shadow-lg"
              >
                Change Screen
              </button>
            )}
          </div>

          <div className="hidden sm:block text-xs font-mono bg-black/60 px-3 py-1.5 rounded-full border border-zinc-800 text-zinc-300">
            {isLive ? 'TRANSMITTING HD PROGRAM' : 'STANDBY PREVIEW (600kbps)'}
          </div>

          <button
            onClick={() => {
              if (wsRef.current) wsRef.current.close();
            }}
            className="px-4 py-2 rounded-xl bg-red-900/80 hover:bg-red-800 border border-red-700 text-xs font-bold text-white shadow-lg"
          >
            Disconnect
          </button>
        </div>
      </div>
    );
  }

  // Setup / Connect Screen
  return (
    <div className="min-h-screen bg-zinc-950 text-white flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl bg-zinc-900 border border-zinc-800 p-6 shadow-2xl">
        <div className="flex items-center gap-3 mb-5">
          <Image src="/logo.svg" alt="CamStudio" width={40} height={40} unoptimized className="rounded-xl ring-1 ring-zinc-800" />
          <div>
            <h1 className="text-base font-bold text-zinc-100">CamStudio Sender Unit</h1>
            <p className="text-xs text-zinc-400">Stream camera or screen to Director Host</p>
          </div>
        </div>

        {canScreenShare && (
          <div className="grid grid-cols-2 gap-1.5 p-1 mb-4 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-semibold">
            <button
              type="button"
              onClick={() => startCamera(cameraId || undefined)}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg transition-all ${
                sourceMode === 'camera'
                  ? 'bg-zinc-800 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Camera</span>
            </button>
            <button
              type="button"
              onClick={startScreenShare}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-lg transition-all ${
                sourceMode === 'screen'
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <MonitorUp className="w-3.5 h-3.5" />
              <span>Screen Share</span>
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 p-3 rounded-lg bg-red-950/80 border border-red-800 text-red-200 text-xs">
            {errorMsg}
          </div>
        )}

        <div className="space-y-4">
          {/* Live preview of the chosen camera or screen */}
          <div className="relative aspect-video rounded-xl overflow-hidden bg-black border border-zinc-800">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full ${sourceMode === 'screen' ? 'object-contain' : 'object-cover'}`}
            />
            {((sourceMode === 'camera' && !cameraId) || (sourceMode === 'screen' && !hasScreenStream)) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-zinc-500">
                <span>{sourceMode === 'screen' ? 'No screen selected yet' : 'Camera preview appears here'}</span>
                {(errorMsg || sourceMode === 'screen') && (
                  <button
                    onClick={() => (sourceMode === 'screen' ? startScreenShare() : startCamera())}
                    className="px-3 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium"
                  >
                    {sourceMode === 'screen' ? 'Pick Screen' : 'Try again'}
                  </button>
                )}
              </div>
            )}
          </div>

          {sourceMode === 'camera' && cameras.length > 1 && (
            <div>
              <label htmlFor="camera-select" className="text-xs font-semibold text-zinc-300 block mb-1.5">
                Camera ({cameras.length} found)
              </label>
              <select
                id="camera-select"
                value={cameraId}
                onChange={e => startCamera(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-white text-sm focus:outline-none focus:border-red-500"
              >
                {cameras.map((cam, i) => (
                  <option key={cam.deviceId || i} value={cam.deviceId}>
                    {cam.label || `Camera ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-zinc-300 block mb-1.5">
              Source Name
            </label>
            <input
              type="text"
              value={deviceName}
              onChange={e => {
                deviceNameTouchedRef.current = true;
                setDeviceName(e.target.value);
              }}
              placeholder={sourceMode === 'screen' ? 'e.g. Slides, Browser' : 'e.g. Phone 1, Stage Left'}
              className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-white text-sm focus:outline-none focus:border-red-500"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-zinc-300 block mb-1.5">
              6-Digit Pairing OTP (From Host)
            </label>
            <input
              type="text"
              maxLength={6}
              value={otp}
              onChange={e => setOtp(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
              className="w-full px-3 py-2 text-center text-2xl font-mono tracking-widest font-bold rounded-lg bg-zinc-950 border border-zinc-800 text-emerald-400 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <button
            onClick={handleJoin}
            disabled={otp.length < 6}
            className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 disabled:pointer-events-none font-bold text-sm text-white shadow-lg shadow-red-600/30 transition-all mt-2"
          >
            {sourceMode === 'screen' ? 'Connect Screen Share' : 'Connect as Camera Unit'}
          </button>
        </div>

        <div className="mt-6 pt-4 border-t border-zinc-800 text-center">
          <Link
            href="/"
            className="text-xs text-zinc-400 hover:text-white transition-colors"
          >
            ← Switch to Director Switcher Host
          </Link>
        </div>
      </div>
    </div>
  );
}
