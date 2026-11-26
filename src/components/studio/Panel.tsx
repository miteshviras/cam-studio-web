import React from 'react';
import { ChevronDown } from 'lucide-react';

interface PanelProps {
  title: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
  children: React.ReactNode;
}

// ponytail: open/closed resets on reload; persist in localStorage if that gets annoying.
export function Panel({ title, icon, badge, defaultOpen = true, className = '', children }: PanelProps) {
  return (
    <details open={defaultOpen} className={`group bg-[#13161f] border border-[#1d212d] rounded-xl shadow-xl ${className}`}>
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
