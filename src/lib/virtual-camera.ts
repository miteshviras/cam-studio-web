// Virtual Camera Stream Generator for testing up to 8 slots without physical phones
export function createVirtualCameraStream(slot: number, name: string): { stream: MediaStream; stop: () => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d')!;

  let animationId = 0;
  let bgWorker: Worker | null = null;
  let bgWorkerUrl: string | null = null;
  let bgInterval: ReturnType<typeof setInterval> | null = null;
  let isStopped = false;
  let ballX = 50;
  let ballSpeed = 3;

  // SMPTE-like test colors
  const colors = ['#E5E5E5', '#D8D800', '#00D8D8', '#00D800', '#D800D8', '#D80000', '#0000D8', '#111111'];

  const drawFrame = () => {
    // Draw background color bars
    const barWidth = canvas.width / colors.length;
    for (let i = 0; i < colors.length; i++) {
      ctx.fillStyle = colors[i];
      ctx.fillRect(i * barWidth, 0, barWidth, canvas.height);
    }

    // Lower half dark panel
    ctx.fillStyle = 'rgba(15, 15, 20, 0.85)';
    ctx.fillRect(0, canvas.height * 0.55, canvas.width, canvas.height * 0.45);

    // Bouncing indicator
    ballX += ballSpeed;
    if (ballX > canvas.width - 30 || ballX < 30) {
      ballSpeed = -ballSpeed;
    }
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(ballX, canvas.height * 0.45, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Text: Slot & Name
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(`CAM ${slot}: ${name}`, 24, canvas.height * 0.72);

    // Text: Timecode / FPS
    ctx.font = '18px monospace';
    ctx.fillStyle = '#A1A1AA';
    const now = new Date();
    const timecode = `${now.toTimeString().split(' ')[0]}.${Math.floor(now.getMilliseconds() / 100)}`;
    ctx.fillText(`TIMECODE: ${timecode}  •  VIRTUAL TEST FEED`, 24, canvas.height * 0.86);
  };

  const stopBackgroundTicker = () => {
    if (bgWorker) {
      bgWorker.terminate();
      bgWorker = null;
    }
    if (bgWorkerUrl) {
      URL.revokeObjectURL(bgWorkerUrl);
      bgWorkerUrl = null;
    }
    if (bgInterval !== null) {
      clearInterval(bgInterval);
      bgInterval = null;
    }
  };

  const startBackgroundTicker = () => {
    if (isStopped || bgWorker || bgInterval !== null) return;
    // Web Workers stay unthrottled when the studio tab is in the background (e.g. viewing /multiview or OBS).
    try {
      const blob = new Blob(['setInterval(() => postMessage(0), 33);'], { type: 'application/javascript' });
      bgWorkerUrl = URL.createObjectURL(blob);
      bgWorker = new Worker(bgWorkerUrl);
      bgWorker.onmessage = () => {
        if (!isStopped) drawFrame();
      };
    } catch {
      bgInterval = setInterval(() => {
        if (!isStopped) drawFrame();
      }, 33);
    }
  };

  const renderRaf = () => {
    if (isStopped || document.hidden) return;
    drawFrame();
    animationId = requestAnimationFrame(renderRaf);
  };

  const handleVisibilityChange = () => {
    if (isStopped) return;
    if (document.hidden) {
      cancelAnimationFrame(animationId);
      startBackgroundTicker();
    } else {
      stopBackgroundTicker();
      animationId = requestAnimationFrame(renderRaf);
    }
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);
  drawFrame();
  if (document.hidden) {
    startBackgroundTicker();
  } else {
    animationId = requestAnimationFrame(renderRaf);
  }

  const videoStream = canvas.captureStream(30);

  // Audio track generator (subtle audio beep or ambient tone)
  let audioCtx: AudioContext | null = null;
  let osc: OscillatorNode | null = null;
  let gain: GainNode | null = null;
  let dest: MediaStreamAudioDestinationNode | null = null;

  try {
    const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtxClass) {
      audioCtx = new AudioCtxClass();
      osc = audioCtx.createOscillator();
      gain = audioCtx.createGain();
      dest = audioCtx.createMediaStreamDestination();

      // Different frequency for different slots (220Hz, 330Hz, 440Hz, etc.)
      osc.frequency.value = 220 + slot * 40;
      gain.gain.value = 0.05; // very quiet

      osc.connect(gain);
      gain.connect(dest);
      osc.start();

      dest.stream.getAudioTracks().forEach(track => {
        videoStream.addTrack(track);
      });
    }
  } catch (_) {}

  const stop = () => {
    isStopped = true;
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    cancelAnimationFrame(animationId);
    stopBackgroundTicker();
    if (osc) {
      try {
        osc.stop();
        osc.disconnect();
      } catch (_) {}
    }
    if (audioCtx && audioCtx.state !== 'closed') {
      audioCtx.close().catch(() => {});
    }
    videoStream.getTracks().forEach(track => track.stop());
  };

  return { stream: videoStream, stop };
}
