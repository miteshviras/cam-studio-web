/**
 * Safe clipboard copy utility that works in both secure contexts (https / localhost),
 * insecure LAN HTTP contexts (e.g., http://192.168.x.x:3000), and inside top-layer
 * modal <dialog> or fullscreen containers where document.body is inert.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  // 1. Try modern navigator.clipboard if available (secure context: https or localhost)
  if (navigator?.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back to execCommand when clipboard permission/context blocks writeText
    }
  }

  // 2. Fallback for insecure HTTP LAN contexts (e.g. http://192.168.29.8:3000)
  // Append inside an open top-layer <dialog> (or fullscreen element) because document.body
  // is inert while showModal() is active.
  const activeEl = document.activeElement as HTMLElement | null;
  const mountTarget =
    (activeEl?.closest('dialog[open]') as HTMLElement | null) ||
    (document.querySelector('dialog[open]') as HTMLElement | null) ||
    (document.fullscreenElement as HTMLElement | null) ||
    document.body;

  if (!mountTarget) return false;

  const textArea = document.createElement('textarea');
  textArea.value = text;
  textArea.setAttribute('readonly', '');
  textArea.style.cssText =
    'position:fixed;inset-block-start:0;inset-inline-start:0;width:1px;height:1px;opacity:0;pointer-events:none;';

  mountTarget.appendChild(textArea);
  try {
    textArea.focus({ preventScroll: true });
    textArea.select();
    textArea.setSelectionRange(0, text.length);
    return document.execCommand('copy');
  } catch (err) {
    console.warn('Failed to copy to clipboard:', err);
    return false;
  } finally {
    textArea.remove();
    activeEl?.focus({ preventScroll: true });
  }
}
