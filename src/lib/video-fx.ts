import { VideoFxSettings } from '@/types/cam-studio';

/** Builds the CSS filter string for a VideoFxSettings configuration. */
export function computeVideoFilterCss(videoFx?: VideoFxSettings): string {
  if (!videoFx) return 'none';
  let base = '';
  switch (videoFx.preset) {
    case 'cinematic':
      base = 'contrast(1.15) saturate(1.25) brightness(0.96)';
      break;
    case 'teal-orange':
      base = 'contrast(1.22) saturate(1.3) hue-rotate(-12deg)';
      break;
    case 'noir':
      base = 'grayscale(1) contrast(1.4) brightness(0.92)';
      break;
    case 'vivid':
      base = 'saturate(1.5) contrast(1.1)';
      break;
    case 'warm':
      base = 'sepia(0.25) saturate(1.2) brightness(1.02)';
      break;
    case 'vintage':
      base = 'sepia(0.4) contrast(1.15) brightness(0.92) hue-rotate(-10deg)';
      break;
    case 'cyber':
      base = 'contrast(1.3) saturate(1.55) hue-rotate(40deg)';
      break;
    default:
      base = 'none';
      break;
  }

  const customParts: string[] = [];
  if (videoFx.brightness !== 100) customParts.push(`brightness(${videoFx.brightness / 100})`);
  if (videoFx.contrast !== 100) customParts.push(`contrast(${videoFx.contrast / 100})`);
  if (videoFx.saturate !== 100) customParts.push(`saturate(${videoFx.saturate / 100})`);
  if (videoFx.blur > 0) customParts.push(`blur(${videoFx.blur}px)`);

  if (customParts.length > 0) {
    return (base !== 'none' ? base + ' ' : '') + customParts.join(' ');
  }
  return base;
}
