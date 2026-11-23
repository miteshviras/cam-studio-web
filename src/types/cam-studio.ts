export type StreamProfile = 'PREVIEW' | 'PROGRAM';

export interface CameraPeerSummary {
  id: string;
  slot: number;
  name: string;
  isLive: boolean;
  isAudioMuted: boolean;
  profile: StreamProfile;
}

export type SignalType =
  | 'JOIN_REQUEST'
  | 'JOIN_RESPONSE'
  | 'RENAME_DEVICE'
  | 'WEBRTC_OFFER'
  | 'WEBRTC_ANSWER'
  | 'ICE_CANDIDATE'
  | 'SET_STREAM_PROFILE'
  | 'TALLY_STATE'
  | 'CAMERA_LIST_UPDATE'
  | 'DISCONNECT'
  | 'DIRECTOR_SYNC'
  | 'DIRECTOR_SWITCH_LIVE'
  | 'DIRECTOR_RENAME'
  | 'DIRECTOR_KICK'
  | 'DIRECTOR_NEW_OTP'
  | 'UNKNOWN';

export interface SignalMessage {
  type: string;
  payload: Record<string, any>;
}

export interface CameraSlotData {
  slot: number;
  id: string | null;
  name: string;
  isLive: boolean;
  isAudioMuted: boolean;
  profile: StreamProfile;
  isConnected: boolean;
  isVirtual?: boolean;
  stream?: MediaStream | null;
  audioLevel?: number; // 0 to 100
  resolution?: string;
  fps?: number;
}

export interface StudioInfo {
  otp: string;
  hostIps: string[];
  httpPort: number;
  auxPort: number | null;
  connectedCount: number;
  maxSlots: number;
  liveCameraId: string | null;
  cameras: CameraPeerSummary[];
}
