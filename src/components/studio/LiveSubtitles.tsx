'use client';

import React, { useEffect, useRef, useState } from 'react';
import { startStt, SttEvent, useSttSettings } from '@/lib/stt';
import { ObsSubtitleLine, ObsSubtitleState } from '@/types/cam-studio';

const LINGER_MS = 6000;
const RETRY_MS = 5000;
const MAX_LINES = 2; // caption window: previous line + the line being spoken

/**
 * Caption state, driven only by the generic caption protocol (see SttEvent), never by the engine.
 *   partial(id, rev)  -> live = text            (newer revision of the same id replaces it; stale ones ignored)
 *   final(id, text)   -> committed += text, live cleared   (text '' only clears live)
 *   translation(id)   -> patch tr onto that committed line (last line if the sidecar sent no id)
 *   no caption for LINGER_MS -> everything cleared
 */
export interface SubtitleState {
  committed: ObsSubtitleLine[];
  live?: { id: string; revision: number; text: string };
}

const EMPTY: SubtitleState = { committed: [] };

export function applyCaption(s: SubtitleState, e: SttEvent): SubtitleState {
  if (e.type === 'partial') {
    if (s.live?.id === e.id && e.revision <= s.live.revision) return s; // out of order
    if (s.committed.some(l => l.id === e.id)) return s; // already final
    return { ...s, live: { id: e.id, revision: e.revision, text: e.text } };
  }
  if (e.type === 'final') {
    const live = s.live && e.id !== undefined && s.live.id !== e.id ? s.live : undefined;
    const committed = e.text ? [...s.committed, { orig: e.text, id: e.id }].slice(-MAX_LINES) : s.committed;
    return { committed, live };
  }
  if (e.type === 'translation') {
    const at = e.id === undefined ? s.committed.length - 1 : s.committed.findIndex(l => l.id === e.id);
    if (at < 0) return s; // its line already scrolled away
    return { ...s, committed: s.committed.map((l, i) => (i === at ? { ...l, tr: e.text } : l)) };
  }
  return s;
}

/** The two visible lines: newest committed line(s), then the live line. */
export function visibleLines(s: SubtitleState): ObsSubtitleLine[] {
  const live = s.live ? [{ orig: s.live.text, id: s.live.id, live: true }] : [];
  return [...s.committed.slice(live.length - MAX_LINES), ...live].slice(-MAX_LINES);
}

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
  const [captions, setCaptions] = useState<SubtitleState>(EMPTY);
  const [status, setStatus] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const onSubtitleSyncRef = useRef(onSubtitleSync);
  const lines = visibleLines(captions);

  useEffect(() => {
    onSubtitleSyncRef.current = onSubtitleSync;
  }, [onSubtitleSync]);

  useEffect(() => {
    // OBS gets the same two visible lines, so the Browser Source needs no protocol changes.
    onSubtitleSyncRef.current?.({ enabled: settings.enabled, lines: visibleLines(captions), status });
  }, [settings.enabled, captions, status]);

  useEffect(() => {
    if (!settings.enabled || !stream) return;
    let linger: ReturnType<typeof setTimeout> | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const stop = startStt(stream, settings, e => {
      if (e.type === 'partial' || e.type === 'final' || e.type === 'translation') {
        setCaptions(prev => applyCaption(prev, e));
        clearTimeout(linger);
        linger = setTimeout(() => setCaptions(EMPTY), LINGER_MS);
      } else if (e.type === 'ready') {
        setStatus(null);
      } else if ('message' in e) {
        setStatus(e.message);
        // Not "has no audio": WebRTC adds the audio track to the same stream after the video track.
        const permanent = e.message.includes('localhost or HTTPS');
        if (e.type === 'error' && !permanent) retry = setTimeout(() => setAttempt(a => a + 1), RETRY_MS);
      }
    });
    return () => {
      stop();
      clearTimeout(linger);
      clearTimeout(retry);
      setCaptions(EMPTY);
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
        // Keyed by utterance id, so a live line turning final updates in place instead of remounting.
        <p key={line.id ?? i} className="max-w-[90%] text-center leading-snug bg-black/75 px-3 py-1 rounded">
          {line.tr !== undefined && (
            <span className="block text-[11px] md:text-sm text-white/60">{line.orig}</span>
          )}
          <span className="block text-sm md:text-lg font-semibold text-white">{line.tr ?? line.orig}</span>
        </p>
      ))}
    </div>
  );
}
