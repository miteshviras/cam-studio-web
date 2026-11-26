'use client';

import React, { useEffect, useState } from 'react';
import { startStt, useSttSettings } from '@/lib/stt';

const LINGER_MS = 6000;
const RETRY_MS = 5000;

/** Subtitle overlay for the program feed. Place inside a `relative` container. */
export function LiveSubtitles({ stream, raised }: { stream?: MediaStream | null; raised?: boolean }) {
  const settings = useSttSettings();
  const [lines, setLines] = useState<string[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!settings.enabled || !stream) return;
    let linger: ReturnType<typeof setTimeout> | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const stop = startStt(stream, settings, e => {
      if (e.type === 'final') {
        setLines(prev => [...prev.slice(-1), e.text]);
        clearTimeout(linger);
        linger = setTimeout(() => setLines([]), LINGER_MS);
      } else if (e.type === 'ready') {
        setStatus(null);
      } else {
        setStatus(e.message);
        if (e.type === 'error') retry = setTimeout(() => setAttempt(a => a + 1), RETRY_MS);
      }
    });
    return () => {
      stop();
      clearTimeout(linger);
      clearTimeout(retry);
      setLines([]);
      setStatus(null);
    };
  }, [stream, settings, attempt]);

  if (!settings.enabled || !stream) return null;
  return (
    <div
      aria-live="polite"
      className={`absolute inset-x-0 ${raised ? 'bottom-28' : 'bottom-12'} z-30 flex flex-col items-center gap-1 px-6 pointer-events-none`}
    >
      {status && (
        <span className="font-mono text-[10px] text-amber-300 bg-black/70 border border-amber-500/30 px-2 py-0.5 rounded">
          CC · {status}
        </span>
      )}
      {lines.map((line, i) => (
        <p
          key={i}
          className="max-w-[90%] text-center text-sm md:text-lg font-semibold leading-snug text-white bg-black/75 px-3 py-1 rounded"
        >
          {line}
        </p>
      ))}
    </div>
  );
}
