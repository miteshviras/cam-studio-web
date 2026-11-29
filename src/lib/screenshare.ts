// Local screen, window, or browser tab capture for feeding any slot (1-8) on the director machine.

export function isScreenShareSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function'
  );
}

export async function openScreenShare(): Promise<MediaStream> {
  const md = navigator.mediaDevices;
  if (!md?.getDisplayMedia) {
    throw new Error('Screen sharing needs a secure page. Open the studio on localhost or HTTPS.');
  }

  return md.getDisplayMedia({
    video: {
      width: { ideal: 1920 },
      height: { ideal: 1080 },
      frameRate: { ideal: 30 },
    },
    audio: true,
  });
}

export function screenShareLabel(stream: MediaStream, slotNumber: number): string {
  const track = stream.getVideoTracks()[0];
  const rawLabel = track?.label?.trim() ?? '';
  const settings = track?.getSettings() as MediaTrackSettings & { displaySurface?: string };
  const surface = settings?.displaySurface;

  // Browsers like Chromium emit raw internal IDs ("screen:0:0", "window:1234:0"); map those to clean names.
  const isRawId =
    !rawLabel ||
    /^screen:\d+/i.test(rawLabel) ||
    /^window:\d+/i.test(rawLabel) ||
    rawLabel === 'Primary Monitor';

  if (!isRawId) {
    return rawLabel.length > 28 ? `${rawLabel.slice(0, 27)}…` : rawLabel;
  }

  if (surface === 'window') return `Window ${slotNumber}`;
  if (surface === 'browser') return `Browser Tab ${slotNumber}`;
  return `Screen ${slotNumber}`;
}

export function screenShareErrorMessage(err: unknown): string {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError') {
    return 'Screen share was cancelled or blocked. Select a screen, window, or tab to share.';
  }
  if (name === 'NotFoundError') {
    return 'No screen or window source is available to share.';
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'Could not capture the selected screen or window.';
  }
  return err instanceof Error ? err.message : 'Could not start screen sharing.';
}
