import { VisionScore } from '@/types/cam-studio';

interface CameraTrackers {
  video: HTMLVideoElement;
  prevFrame: Uint8Array | null;
  smoothedMotion: number;
  smoothedClarity: number;
}

export class VisionAnalyzer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private trackers: Map<string, CameraTrackers> = new Map();
  private intervalId: NodeJS.Timeout | null = null;
  private width = 64;
  private height = 36;
  private onScoresUpdated?: (scores: Record<string, VisionScore>) => void;

  constructor(onScoresUpdated?: (scores: Record<string, VisionScore>) => void) {
    this.onScoresUpdated = onScoresUpdated;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
  }

  public registerCamera(id: string, stream: MediaStream) {
    if (this.trackers.has(id)) {
      this.unregisterCamera(id);
    }

    const video = document.createElement('video');
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    video.play().catch(() => {});

    this.trackers.set(id, {
      video,
      prevFrame: null,
      smoothedMotion: 0,
      smoothedClarity: 50,
    });

    if (!this.intervalId) {
      this.start();
    }
  }

  public unregisterCamera(id: string) {
    const tracker = this.trackers.get(id);
    if (tracker) {
      tracker.video.pause();
      tracker.video.srcObject = null;
      this.trackers.delete(id);
    }

    if (this.trackers.size === 0 && this.intervalId) {
      this.stop();
    }
  }

  public start() {
    if (this.intervalId) return;

    // Run vision analysis at 5 FPS (every 200ms) - lightweight and accurate
    this.intervalId = setInterval(() => {
      this.analyzeAll();
    }, 200);
  }

  public stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  public destroy() {
    this.stop();
    for (const [id] of this.trackers) {
      this.unregisterCamera(id);
    }
    this.trackers.clear();
  }

  private analyzeAll() {
    if (!this.ctx || this.trackers.size === 0) return;

    const scores: Record<string, VisionScore> = {};

    for (const [id, tracker] of this.trackers.entries()) {
      const { video } = tracker;
      if (video.readyState < 2 || video.videoWidth === 0) {
        continue;
      }

      try {
        this.ctx.drawImage(video, 0, 0, this.width, this.height);
        const imgData = this.ctx.getImageData(0, 0, this.width, this.height);
        const data = imgData.data;
        const totalPixels = this.width * this.height;

        const currentFrame = new Uint8Array(totalPixels);
        let totalLuma = 0;

        // Convert to grayscale luminance
        for (let i = 0; i < totalPixels; i++) {
          const r = data[i * 4];
          const g = data[i * 4 + 1];
          const b = data[i * 4 + 2];
          const luma = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
          currentFrame[i] = luma;
          totalLuma += luma;
        }

        const avgLuma = totalLuma / totalPixels;

        // 1. Motion Score Calculation (Temporal Delta)
        let rawMotion = 0;
        if (tracker.prevFrame) {
          let sumDiff = 0;
          for (let i = 0; i < totalPixels; i++) {
            const diff = Math.abs(currentFrame[i] - tracker.prevFrame[i]);
            // Discard minor sensor noise
            if (diff > 5) {
              sumDiff += diff;
            }
          }
          const avgDiff = sumDiff / totalPixels;
          // Scale avgDiff to 0 - 100 score (normal speaking motion is 4 - 25 avgDiff)
          rawMotion = Math.min(100, Math.round((avgDiff / 20) * 100));
        }

        // Exponential smoothing (0.7 history + 0.3 new)
        tracker.smoothedMotion = Math.round(tracker.smoothedMotion * 0.7 + rawMotion * 0.3);

        // 2. Vision Quality / Clarity Score (Spatial Gradient Variance & Exposure)
        let edgeGradientSum = 0;
        for (let y = 0; y < this.height - 1; y++) {
          for (let x = 0; x < this.width - 1; x++) {
            const idx = y * this.width + x;
            const diffX = Math.abs(currentFrame[idx] - currentFrame[idx + 1]);
            const diffY = Math.abs(currentFrame[idx] - currentFrame[idx + this.width]);
            edgeGradientSum += diffX + diffY;
          }
        }

        const avgEdge = edgeGradientSum / totalPixels;
        // Sharp focused frames have avgEdge around 10 - 30; blurry/black frames are < 3
        let rawClarity = Math.min(100, Math.round((avgEdge / 18) * 100));

        // Exposure penalties (too dark or blown out wash)
        if (avgLuma < 25) {
          rawClarity = Math.round(rawClarity * 0.25); // Severely dark
        } else if (avgLuma > 235) {
          rawClarity = Math.round(rawClarity * 0.5); // Blown out
        }

        tracker.smoothedClarity = Math.round(tracker.smoothedClarity * 0.7 + rawClarity * 0.3);

        // Save current frame for next iteration
        tracker.prevFrame = currentFrame;

        // Combined score (60% motion + 40% clarity)
        const combined = Math.round(
          tracker.smoothedMotion * 0.6 + tracker.smoothedClarity * 0.4
        );

        scores[id] = {
          motionScore: tracker.smoothedMotion,
          clarityScore: tracker.smoothedClarity,
          combinedScore: combined,
          hasMovement: tracker.smoothedMotion > 15,
        };
      } catch (_) {
        // Continue on frame read errors
      }
    }

    if (this.onScoresUpdated) {
      this.onScoresUpdated(scores);
    }
  }
}
