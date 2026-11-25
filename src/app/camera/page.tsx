'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Video,
  Radio,
  Camera,
  RefreshCw,
  Wifi,
  Pencil,
  Volume2,
  Check,
  Smartphone,
} from 'lucide-react';

export default function CameraUnitPage() {
  const [otp, setOtp] = useState('');
  const [deviceName, setDeviceName] = useState('Web Camera');
  const [deviceId, setDeviceId] = useState('');
  const [isConnected, setIsConnected] = useState(false);
  const [isLive, setIsLive] = useState(false);
  const [slot, setSlot] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);

  // Initialize device id and name on client mount
  useEffect(() => {
    setDeviceId('cam-' + Math.random().toString(36).substring(2, 10));
    if (typeof window !== 'undefined') {
      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
      setDeviceName(isMobile ? 'Mobile Phone' : 'Web Cam');
      const params = new URLSearchParams(window.location.search);
      const urlOtp = params.get('otp');
      if (urlOtp && urlOtp.length === 6) {
        setOtp(urlOtp);
      }
    }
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

  const startCamera = async (mode: 'user' | 'environment') => {
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: mode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: true,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
      return stream;
    } catch (err: any) {
      setErrorMsg('Camera & microphone permissions required: ' + err.message);
      return null;
    }
  };

  const handleJoin = async () => {
    if (otp.length < 6) {
      setErrorMsg('Please enter the 6-digit OTP from the Host');
      return;
    }

    setErrorMsg(null);
    const stream = await startCamera(facingMode);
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
    } catch (err: any) {
      setErrorMsg('Failed to connect: ' + err.message);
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

  const toggleCameraFacing = async () => {
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);
    const newStream = await startCamera(nextMode);
    if (newStream && pcRef.current) {
      const videoTrack = newStream.getVideoTracks()[0];
      const sender = pcRef.current.getSenders().find(s => s.track?.kind === 'video');
      if (sender && videoTrack) {
        sender.replaceTrack(videoTrack);
      }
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
          className="absolute inset-0 w-full h-full object-cover"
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
        <div className="relative z-10 p-4 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex items-center justify-between text-white">
          <button
            onClick={toggleCameraFacing}
            className="p-3 rounded-full bg-zinc-900/80 border border-zinc-700/80 hover:bg-zinc-800 text-white shadow-lg"
            title="Switch Front/Back Camera"
          >
            <RefreshCw className="w-5 h-5" />
          </button>

          <div className="text-xs font-mono bg-black/60 px-3 py-1.5 rounded-full border border-zinc-800 text-zinc-300">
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
          <div className="w-10 h-10 rounded-xl bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-500">
            <Camera className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-zinc-100">CamStudio Camera Unit</h1>
            <p className="text-xs text-zinc-400">Stream camera feed to Director Host</p>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-lg bg-red-950/80 border border-red-800 text-red-200 text-xs">
            {errorMsg}
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-zinc-300 block mb-1.5">
              Device Name
            </label>
            <input
              type="text"
              value={deviceName}
              onChange={e => setDeviceName(e.target.value)}
              placeholder="e.g. Phone 1, Stage Left"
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
            Connect as Camera Unit
          </button>
        </div>

        <div className="mt-6 pt-4 border-t border-zinc-800 text-center">
          <a
            href="/"
            className="text-xs text-zinc-400 hover:text-white transition-colors"
          >
            ← Switch to Director Switcher Host
          </a>
        </div>
      </div>
    </div>
  );
}
