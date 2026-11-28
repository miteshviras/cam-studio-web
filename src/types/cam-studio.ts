export type StreamProfile = 'PREVIEW' | 'PROGRAM';
export type TransitionType = 'MIX' | 'DIP' | 'WIPE' | 'STINGER';

export type MultiCamLayout = 'SOLO' | 'PIP' | 'SPLIT' | 'QUAD';
export type PipPosition = 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';

export type VideoFilterPreset =
  | 'none'
  | 'cinematic'
  | 'teal-orange'
  | 'noir'
  | 'vivid'
  | 'warm'
  | 'vintage'
  | 'cyber';

export interface VideoFxSettings {
  preset: VideoFilterPreset;
  brightness: number; // 50 to 150 (default 100)
  contrast: number; // 50 to 150 (default 100)
  saturate: number; // 0 to 200 (default 100)
  blur: number; // 0 to 8 (default 0)
  showLowerThird: boolean;
  lowerThirdTitle: string;
  lowerThirdSubtitle: string;
  showWatermark: boolean;
}

export interface VisionScore {
  motionScore: number; // 0 to 100
  clarityScore: number; // 0 to 100 (focus/contrast)
  combinedScore: number; // 0 to 100
  hasMovement: boolean;
}

export interface AutoDirectorConfig {
  enabled: boolean;
  sensitivity: number; // 10 to 90 (threshold required to switch)
  minShotDurationSeconds: number; // 3 to 15 seconds
  prioritizeMotion: boolean;
  prioritizeClarity: boolean;
}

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
  | 'OBS_INIT'
  | 'OBS_VIEWER_JOINED'
  | 'OBS_VIEWER_LEFT'
  | 'OBS_VIEWERS_UPDATE'
  | 'OBS_WEBRTC_OFFER'
  | 'OBS_WEBRTC_ANSWER'
  | 'OBS_ICE_CANDIDATE'
  | 'OBS_PROGRAM_STATE'
  | 'OBS_SUBTITLE_STATE'
  | 'OBS_DIRECTOR_STATUS'
  | 'OBS_REQUEST_STREAM'
  | 'UNKNOWN';

export type ObsStandbyMode = 'black' | 'transparent' | 'slate';

export interface ObsViewerSummary {
  id: string;
  source: string;
  connectedAt: number;
}

export interface ObsSubtitleLine {
  orig: string;
  tr?: string;
}

export interface ObsSubtitleState {
  enabled: boolean;
  lines: ObsSubtitleLine[];
  status: string | null;
}

export interface ObsSlotMeta {
  slot: number;
  id: string | null;
  name: string;
  isConnected: boolean;
  isLive: boolean;
  isPreview?: boolean;
  localSource?: 'simulator' | 'webcam';
  hasStream: boolean;
}

export interface ObsProgramState {
  uiMode: 'easy' | 'pro';
  liveCameraId: string | null;
  previewCameraId: string | null;
  multiCamLayout: MultiCamLayout;
  pipPosition: PipPosition;
  videoFx: VideoFxSettings;
  transitionType: TransitionType;
  slots: ObsSlotMeta[];
}

export interface SignalMessage {
  type: string;
  payload: Record<string, any>;
}

export interface CameraSlotData {
  slot: number;
  id: string | null;
  name: string;
  isLive: boolean;
  isPreview?: boolean;
  isAudioMuted: boolean;
  profile: StreamProfile;
  isConnected: boolean;
  isVirtual?: boolean; // local source on this machine (not a networked camera unit)
  localSource?: 'simulator' | 'webcam';
  deviceId?: string; // webcam device id when localSource === 'webcam'
  stream?: MediaStream | null;
  audioLevel?: number; // 0 to 100
  resolution?: string;
  fps?: number;
  batteryLevel?: number;
  bitrate?: string;
  visionScore?: VisionScore;
}

export interface StudioInfo {
  otp: string;
  hostIps: string[];
  httpPort: number;
  auxPort: number | null;
  httpsPort?: number | null;
  connectedCount: number;
  maxSlots: number;
  liveCameraId: string | null;
  cameras: CameraPeerSummary[];
}
