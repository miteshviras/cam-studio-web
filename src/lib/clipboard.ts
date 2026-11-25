/**
 * Safe clipboard copy utility that works in both secure contexts (https / localhost)
 * and insecure LAN HTTP contexts (e.g., http://192.168.x.x:3000) where navigator.clipboard
 * is undefined.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  // 1. Try modern navigator.clipboard if available (secure context: https or localhost)
  if (navigator?.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      // Fallback to legacy execCommand if writeText fails
    }
  }

  // 2. Fallback for insecure HTTP LAN contexts (e.g. http://192.168.29.8:3000)
  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-999999px';
    textArea.style.top = '-999999px';
    textArea.setAttribute('readonly', '');
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const successful = document.execCommand('copy');
    document.body.removeChild(textArea);
    return successful;
  } catch (err) {
    console.warn('Failed to copy to clipboard:', err);
    return false;
  }
}
