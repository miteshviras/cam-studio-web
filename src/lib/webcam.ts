// Webcams plugged into the director machine (built-in or USB), used as local camera sources.
export type WebcamDevice = Pick<MediaDeviceInfo, 'deviceId' | 'groupId' | 'label'>;

export async function listWebcams(): Promise<WebcamDevice[]> {
  const md = navigator.mediaDevices;
  if (!md?.enumerateDevices) {
    throw new Error('Webcams need a secure page. Open the studio on localhost or HTTPS.');
  }
  let devices = await md.enumerateDevices();
  // Browsers hide device names until camera permission is granted once.
  if (devices.some(d => d.kind === 'videoinput' && !d.label)) {
    const probe = await md.getUserMedia({ video: true });
    probe.getTracks().forEach(t => t.stop());
    devices = await md.enumerateDevices();
  }
  return devices.filter(d => d.kind === 'videoinput');
}

export async function openWebcam(device: WebcamDevice): Promise<MediaStream> {
  const md = navigator.mediaDevices;
  // A webcam with a built-in mic reports the same groupId for both; use that mic when there is one.
  const mic = (await md.enumerateDevices()).find(
    d => d.kind === 'audioinput' && d.groupId && d.groupId === device.groupId && d.deviceId !== 'default'
  );
  return md.getUserMedia({
    video: {
      deviceId: { exact: device.deviceId },
      width: { ideal: 1280 },
      height: { ideal: 720 },
      frameRate: { ideal: 30 },
    },
    audio: mic ? { deviceId: { exact: mic.deviceId } } : false,
  });
}

export function webcamErrorMessage(err: unknown): string {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError') return 'Camera access is blocked. Allow it from the browser address bar, then try again.';
  if (name === 'NotReadableError') return 'This webcam is in use by another app. Close that app, then try again.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'That webcam is no longer connected.';
  return err instanceof Error ? err.message : 'Could not open the webcam.';
}
