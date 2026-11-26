'use client';

import React, { useEffect, useRef } from 'react';
import { ChevronDown } from 'lucide-react';

interface PanelProps {
  title: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function Panel({ title, icon, badge, defaultOpen = true, className = '', children }: PanelProps) {
  const ref = useRef<HTMLDetailsElement>(null);
  const key = `panel:${title}`;

  // Restore after mount so the server HTML (defaultOpen) matches the first client render.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved && ref.current) ref.current.open = saved === '1';
    } catch {}
  }, [key]);

  const remember = (e: React.SyntheticEvent<HTMLDetailsElement>) => {
    try {
      localStorage.setItem(key, e.currentTarget.open ? '1' : '0');
    } catch {}
  };

  return (
    <details
      ref={ref}
      open={defaultOpen}
      onToggle={remember}
      className={`group bg-[#13161f] border border-[#1d212d] rounded-xl shadow-xl ${className}`}
    >
      <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer select-none flex items-center justify-between gap-2 px-4 py-3">
        <span className="flex items-center gap-2 min-w-0">
          {icon}
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-white truncate">{title}</span>
        </span>
        <span className="flex items-center gap-2 shrink-0">
          {badge}
          <ChevronDown className="w-3.5 h-3.5 text-[#8a90a2] transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}
