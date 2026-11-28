'use client';

import React, { useEffect, useRef, useState } from 'react';
import { startStt, useSttSettings } from '@/lib/stt';
import { ObsSubtitleLine, ObsSubtitleState } from '@/types/cam-studio';

const LINGER_MS = 6000;
const RETRY_MS = 5000;

/** Subtitle overlay for the program feed (plays the dub too, if on). Place inside a `relative` container. */
export function LiveSubtitles({
  stream,
  raised,
  onSubtitleSync,
}: {
  stream?: MediaStream | null;
  raised?: boolean;
  onSubtitleSync?: (state: ObsSubtitleState) => void;
}) {
  const settings = useSttSettings();
  const [lines, setLines] = useState<ObsSubtitleLine[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const onSubtitleSyncRef = useRef(onSubtitleSync);

  useEffect(() => {
    onSubtitleSyncRef.current = onSubtitleSync;
  }, [onSubtitleSync]);

  useEffect(() => {
    onSubtitleSyncRef.current?.({
      enabled: settings.enabled,
      lines,
      status,
    });
  }, [settings.enabled, lines, status]);

  useEffect(() => {
    if (!settings.enabled || !stream) return;
    let linger: ReturnType<typeof setTimeout> | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const showFor = () => {
      clearTimeout(linger);
      linger = setTimeout(() => setLines([]), LINGER_MS);
    };
    const stop = startStt(stream, settings, e => {
      if (e.type === 'final') {
        // Two lines of plain subtitles, or one original + translation pair.
        setLines(prev => [...(settings.target ? [] : prev.slice(-1)), { orig: e.text }]);
        showFor();
      } else if (e.type === 'translation') {
        // The sidecar sends each translation right after its original.
        setLines(prev => prev.map((l, i) => (i === prev.length - 1 ? { ...l, tr: e.text } : l)));
        showFor();
      } else if (e.type === 'ready') {
        setStatus(null);
      } else if ('message' in e) {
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
          className="max-w-[90%] text-center leading-snug bg-black/75 px-3 py-1 rounded"
        >
          {line.tr !== undefined && (
            <span className="block text-[11px] md:text-sm text-white/60">{line.orig}</span>
          )}
          <span className="block text-sm md:text-lg font-semibold text-white">{line.tr ?? line.orig}</span>
        </p>
      ))}
    </div>
  );
}
