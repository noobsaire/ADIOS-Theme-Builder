import { useEffect, useState } from 'react';
import { normalizeHex } from '../../engine';

interface ColorFieldProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

export function ColorField({ label, value, onChange }: ColorFieldProps) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const safeColor = normalizeHex(value, '#4F46E5');

  return (
    <label className="block">
      <span className="block text-[11px] font-medium text-slate-600 mb-1">{label}</span>
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-2 py-1.5 focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/15 transition-all">
        <span className="relative h-8 w-8 shrink-0 rounded-lg border border-slate-300/80 overflow-hidden shadow-2xs transition duration-150 hover:scale-105 hover:border-slate-500 focus-within:ring-2 focus-within:ring-blue-500/40 focus-within:ring-offset-1 active:scale-95">
          <input
            type="color"
            value={safeColor}
            onChange={(e) => {
              const next = e.target.value.toUpperCase();
              setDraft(next);
              onChange(next);
            }}
            aria-label={`${label} color picker`}
            title={`Choose ${label.toLowerCase()} color`}
            className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
          />
          <span
            className="block h-full w-full"
            style={{ backgroundColor: safeColor }}
          />
        </span>
        <input
          type="text"
          value={draft}
          spellCheck={false}
          onChange={(e) => {
            const raw = e.target.value;
            setDraft(raw);
            const cleaned = raw.trim().replace(/^#/, '');
            if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
              onChange(`#${cleaned.toUpperCase()}`);
            }
          }}
          onBlur={() => {
            const norm = normalizeHex(draft, safeColor);
            setDraft(norm);
            onChange(norm);
          }}
          className="w-full min-w-0 bg-transparent text-[12px] font-mono text-slate-800 focus:outline-none uppercase"
        />
      </div>
    </label>
  );
}
