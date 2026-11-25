'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface PopoutWindowProps {
  title?: string;
  width?: number;
  height?: number;
  onClose: () => void;
  children: React.ReactNode;
}

export function PopoutWindow({
  title = 'CamStudio — Multiview Source Wall',
  width = 1400,
  height = 850,
  onClose,
  children,
}: PopoutWindowProps) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const externalWindowRef = useRef<Window | null>(null);

  useEffect(() => {
    // Calculate centered position on screen
    const left = window.screenX + Math.max(0, (window.outerWidth - width) / 2);
    const top = window.screenY + Math.max(0, (window.outerHeight - height) / 2);

    const win = window.open(
      '',
      'CamStudio_Multiview_Popout',
      `width=${width},height=${height},left=${Math.round(left)},top=${Math.round(top)},menubar=no,toolbar=no,location=no,status=no,resizable=yes,scrollbars=yes`
    );

    if (!win) {
      alert('Pop-up window was blocked by the browser. Please allow pop-ups for this site to use the separate window feature.');
      onClose();
      return;
    }

    externalWindowRef.current = win;
    win.document.title = title;

    // Clone all stylesheets and style elements to child window
    document.querySelectorAll('link[rel="stylesheet"], style').forEach(node => {
      try {
        win.document.head.appendChild(node.cloneNode(true));
      } catch (_) {}
    });

    // Dark broadcast aesthetic styling
    win.document.body.className =
      'bg-[#0b0d13] text-[#e2e4ea] font-sans antialiased m-0 p-3 select-none overflow-x-hidden min-h-screen';

    // Mount container
    const div = win.document.createElement('div');
    div.id = 'multiview-popout-root';
    div.className = 'w-full min-h-full flex flex-col';
    win.document.body.appendChild(div);
    setContainer(div);

    const handleBeforeUnload = () => {
      onClose();
    };

    win.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      win.removeEventListener('beforeunload', handleBeforeUnload);
      if (!win.closed) {
        win.close();
      }
    };
  }, [title, width, height, onClose]);

  if (!container) return null;

  return createPortal(children, container);
}
