import type { ReactNode } from 'react';

interface VisualOptionCardProps {
  selected: boolean;
  title: string;
  description?: string;
  preview: ReactNode;
  onClick: () => void;
}

export function VisualOptionCard({
  selected,
  title,
  description,
  preview,
  onClick,
}: VisualOptionCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`group flex flex-col text-left rounded-xl border p-2 transition-all duration-150 cursor-pointer ${
        selected
          ? 'border-blue-600 bg-blue-50/40 ring-2 ring-blue-600/20 shadow-xs'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
      }`}
    >
      <div className="w-full mb-2 overflow-hidden rounded-lg">{preview}</div>
      <div className="text-[12px] font-semibold text-slate-900 leading-tight">{title}</div>
      {description && (
        <div className="text-[10.5px] text-slate-500 leading-snug mt-0.5 line-clamp-2">
          {description}
        </div>
      )}
    </button>
  );
}
