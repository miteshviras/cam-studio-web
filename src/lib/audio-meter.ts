// Real-time Audio Level Analyser for Camera VU Meters
export class AudioMeter {
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private dataArray: Uint8Array | null = null;
  private animationFrameId: number | null = null;
  private onLevelUpdate: (level: number) => void;
  private isDestroyed = false;

  constructor(onLevel: (level: number) => void) {
    this.onLevelUpdate = onLevel;
  }

  public attachStream(stream: MediaStream) {
    this.stop();
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
      this.onLevelUpdate(0);
      return;
    }

    try {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtxClass) return;

      this.audioContext = new AudioCtxClass();
      if (this.audioContext.state === 'suspended') {
        this.audioContext.resume().catch(() => {});
      }

      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.5;

      this.source = this.audioContext.createMediaStreamSource(stream);
      this.source.connect(this.analyser);

      const bufferLength = this.analyser.frequencyBinCount;
      this.dataArray = new Uint8Array(bufferLength);

      this.loop();
    } catch (e) {
      console.warn('Failed to attach audio meter:', e);
    }
  }

  private loop = () => {
    if (this.isDestroyed || !this.analyser || !this.dataArray) return;

    this.analyser.getByteFrequencyData(this.dataArray as any);

    let sum = 0;
    for (let i = 0; i < this.dataArray.length; i++) {
      sum += this.dataArray[i];
    }
    const avg = sum / this.dataArray.length;
    // Map 0-255 to 0-100%
    const level = Math.min(100, Math.round((avg / 128) * 100));

    this.onLevelUpdate(level);
    this.animationFrameId = requestAnimationFrame(this.loop);
  };

  public stop() {
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = null;
    }
    if (this.audioContext && this.audioContext.state !== 'closed') {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
    this.onLevelUpdate(0);
  }

  public destroy() {
    this.isDestroyed = true;
    this.stop();
  }
}
