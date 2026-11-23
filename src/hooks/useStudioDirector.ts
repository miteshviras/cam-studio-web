'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { CameraSlotData, SignalMessage, CameraPeerSummary } from '@/types/cam-studio';
import { AudioMeter } from '@/lib/audio-meter';
import { createVirtualCameraStream } from '@/lib/virtual-camera';

const TOTAL_SLOTS = 8;

export function useStudioDirector() {
  const [slots, setSlots] = useState<CameraSlotData[]>(() =>
    Array.from({ length: TOTAL_SLOTS }, (_, i) => ({
      slot: i + 1,
      id: null,
      name: `CAM ${i + 1}`,
      isLive: false,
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
  const [otp, setOtp] = useState<string>('------');
  const [hostIps, setHostIps] = useState<string[]>([]);
  const [mainPort, setMainPort] = useState<number>(3000);
  const [auxPort, setAuxPort] = useState<number | null>(null);
  const [isWsConnected, setIsWsConnected] = useState<boolean>(false);
  const [masterVolume, setMasterVolume] = useState<number>(80);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordDuration, setRecordDuration] = useState<number>(0);

  const wsRef = useRef<WebSocket | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const audioMetersRef = useRef<Map<string, AudioMeter>>(new Map());
  const streamsRef = useRef<Map<string, MediaStream>>(new Map());
  const virtualCleanupsRef = useRef<Map<number, () => void>>(new Map());

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Send message to server
  const sendMessage = useCallback((msg: SignalMessage) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  // Set audio routing based on live camera
  const updateAudioRouting = useCallback((activeLiveId: string | null) => {
    streamsRef.current.forEach((stream, camId) => {
      const isLive = activeLiveId === camId;
      stream.getAudioTracks().forEach(track => {
        track.enabled = isLive;
      });
    });
  }, []);

  // Setup Peer Connection for a camera
  const handleRemoteOffer = useCallback(
    async (fromId: string, sdp: string, sdpType: string) => {
      try {
        let pc = peerConnectionsRef.current.get(fromId);
        if (pc) {
          pc.close();
        }

        pc = new RTCPeerConnection({
          iceServers: [],
        });
        peerConnectionsRef.current.set(fromId, pc);

        pc.onicecandidate = event => {
          if (event.candidate) {
            sendMessage({
              type: 'ICE_CANDIDATE',
              payload: {
                fromId: 'host',
                targetCameraId: fromId,
                candidate: event.candidate.candidate,
                sdpMid: event.candidate.sdpMid,
                sdpMLineIndex: event.candidate.sdpMLineIndex,
              },
            });
          }
        };

        pc.ontrack = event => {
          if (event.streams && event.streams[0]) {
            const stream = event.streams[0];
            streamsRef.current.set(fromId, stream);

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
            updateAudioRouting(liveCameraId);

            // Update slot stream
            setSlots(prev =>
              prev.map(slot => (slot.id === fromId ? { ...slot, stream } : slot))
            );
          }
        };

        await pc.setRemoteDescription(
          new RTCSessionDescription({
            type: sdpType as RTCSdpType,
            sdp,
          })
        );

        const answer = await pc.createAnswer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true,
        });

        await pc.setLocalDescription(answer);

        sendMessage({
          type: 'WEBRTC_ANSWER',
          payload: {
            fromId: 'host',
            targetCameraId: fromId,
            sdp: answer.sdp,
            sdpType: answer.type,
          },
        });
      } catch (err) {
        console.error('Error handling WebRTC offer for', fromId, err);
      }
    },
    [sendMessage, liveCameraId, updateAudioRouting]
  );

  // Handle incoming remote ICE Candidate
  const handleRemoteCandidate = useCallback(
    async (fromId: string, candidate: string, sdpMid?: string, sdpMLineIndex?: number) => {
      const pc = peerConnectionsRef.current.get(fromId);
      if (pc) {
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
      }
    },
    []
  );

  // Sync Camera List from Server
  const applyCameraList = useCallback((cameras: CameraPeerSummary[]) => {
    setSlots(prev => {
      return prev.map(slot => {
        // If this slot is running a virtual camera, keep it
        if (slot.isVirtual) return slot;

        const peer = cameras.find(c => c.slot === slot.slot);
        if (peer) {
          const stream = streamsRef.current.get(peer.id) || null;
          return {
            ...slot,
            id: peer.id,
            name: peer.name,
            isLive: peer.isLive,
            isAudioMuted: peer.isAudioMuted,
            profile: peer.profile,
            isConnected: true,
            stream,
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

  // Connect WebSocket to Server
  useEffect(() => {
    let active = true;
    let ws: WebSocket;

    const connectWs = () => {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}?role=director`;

      ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!active) return;
        setIsWsConnected(true);
      };

      ws.onmessage = event => {
        if (!active) return;
        try {
          const msg: SignalMessage = JSON.parse(event.data);
          switch (msg.type) {
            case 'DIRECTOR_SYNC': {
              const { otp, liveCameraId, cameras, hostIps, mainPort, auxPort } = msg.payload;
              setOtp(otp || '------');
              setLiveCameraId(liveCameraId);
              setHostIps(hostIps || []);
              if (mainPort) setMainPort(mainPort);
              if (auxPort) setAuxPort(auxPort);
              applyCameraList(cameras || []);
              break;
            }

            case 'CAMERA_LIST_UPDATE': {
              const { cameras } = msg.payload;
              applyCameraList(cameras || []);
              break;
            }

            case 'TALLY_STATE': {
              const { liveCameraId: newLiveId } = msg.payload;
              setLiveCameraId(newLiveId);
              updateAudioRouting(newLiveId);
              setSlots(prev =>
                prev.map(slot => ({
                  ...slot,
                  isLive: slot.id === newLiveId,
                  isAudioMuted: slot.id !== newLiveId,
                  profile: slot.id === newLiveId ? 'PROGRAM' : 'PREVIEW',
                  resolution: slot.id === newLiveId ? '1280x720' : '640x360',
                  fps: slot.id === newLiveId ? 30 : 20,
                }))
              );
              break;
            }

            case 'WEBRTC_OFFER': {
              const { fromId, sdp, sdpType } = msg.payload;
              handleRemoteOffer(fromId, sdp, sdpType);
              break;
            }

            case 'ICE_CANDIDATE': {
              const { fromId, candidate, sdpMid, sdpMLineIndex } = msg.payload;
              handleRemoteCandidate(fromId, candidate, sdpMid, sdpMLineIndex);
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
        if (!active) return;
        setIsWsConnected(false);
        // Retry connection after 2 seconds
        setTimeout(connectWs, 2000);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connectWs();

    return () => {
      active = false;
      if (wsRef.current) {
        wsRef.current.close();
      }
      peerConnectionsRef.current.forEach(pc => pc.close());
      peerConnectionsRef.current.clear();
      audioMetersRef.current.forEach(m => m.destroy());
      audioMetersRef.current.clear();
      virtualCleanupsRef.current.forEach(stop => stop());
      virtualCleanupsRef.current.clear();
    };
  }, [applyCameraList, handleRemoteOffer, handleRemoteCandidate, updateAudioRouting]);

  // Actions
  const takeLive = useCallback(
    (cameraId: string | null) => {
      // If toggling same camera, switch to standby (null)
      const targetId = liveCameraId === cameraId ? null : cameraId;
      setLiveCameraId(targetId);
      updateAudioRouting(targetId);

      // Update local slots state immediately for zero-latency UI
      setSlots(prev =>
        prev.map(slot => {
          const isNowLive = slot.id === targetId;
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

      sendMessage({
        type: 'DIRECTOR_SWITCH_LIVE',
        payload: { cameraId: targetId },
      });
    },
    [liveCameraId, sendMessage, updateAudioRouting]
  );

  const renameCamera = useCallback(
    (cameraId: string, newName: string) => {
      setSlots(prev =>
        prev.map(slot => (slot.id === cameraId ? { ...slot, name: newName } : slot))
      );
      sendMessage({
        type: 'DIRECTOR_RENAME',
        payload: { cameraId, newName },
      });
    },
    [sendMessage]
  );

  const kickCamera = useCallback(
    (cameraId: string) => {
      sendMessage({
        type: 'DIRECTOR_KICK',
        payload: { cameraId },
      });
    },
    [sendMessage]
  );

  const regenerateOtp = useCallback(() => {
    sendMessage({
      type: 'DIRECTOR_NEW_OTP',
      payload: {},
    });
  }, [sendMessage]);

  // Virtual Camera management
  const addVirtualCamera = useCallback(
    (slotNumber: number) => {
      const existing = virtualCleanupsRef.current.get(slotNumber);
      if (existing) existing();

      const virtualId = `virtual-${slotNumber}-${Date.now()}`;
      const virtualName = `Virtual Cam ${slotNumber}`;
      const { stream, stop } = createVirtualCameraStream(slotNumber, virtualName);

      virtualCleanupsRef.current.set(slotNumber, stop);
      streamsRef.current.set(virtualId, stream);

      // Attach audio meter
      const meter = new AudioMeter(level => {
        setSlots(prev =>
          prev.map(s => (s.slot === slotNumber ? { ...s, audioLevel: level } : s))
        );
      });
      meter.attachStream(stream);
      audioMetersRef.current.set(virtualId, meter);

      setSlots(prev =>
        prev.map(slot =>
          slot.slot === slotNumber
            ? {
                ...slot,
                id: virtualId,
                name: virtualName,
                isLive: false,
                isAudioMuted: true,
                profile: 'PREVIEW',
                isConnected: true,
                isVirtual: true,
                stream,
                resolution: '640x360',
                fps: 30,
              }
            : slot
        )
      );
    },
    []
  );

  const removeVirtualCamera = useCallback((slotNumber: number) => {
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

  // Program Recording
  const startRecording = useCallback((programStream: MediaStream | null) => {
    if (!programStream) return;
    try {
      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(programStream, {
        mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
          ? 'video/webm;codecs=vp9,opus'
          : 'video/webm',
      });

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
    otp,
    hostIps,
    mainPort,
    auxPort,
    isWsConnected,
    masterVolume,
    setMasterVolume,
    isRecording,
    recordDuration,
    takeLive,
    renameCamera,
    kickCamera,
    regenerateOtp,
    addVirtualCamera,
    removeVirtualCamera,
    startRecording,
    stopRecording,
    takeSnapshot,
  };
}
