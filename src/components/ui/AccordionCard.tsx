import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

interface AccordionCardProps {
  id: string;
  title: string;
  subtitle: string;
  icon: ReactNode;
  open: boolean;
  onToggle: () => void;
  headerAction?: ReactNode;
  children: ReactNode;
}

export function AccordionCard({
  id,
  title,
  subtitle,
  icon,
  open,
  onToggle,
  headerAction,
  children,
}: AccordionCardProps) {
  return (
    <section
      data-tour-section={id}
      className={`rounded-2xl bg-white border transition-colors duration-150 ${
        open
          ? 'border-blue-200/90 shadow-[0_6px_20px_-10px_rgba(37,99,235,0.22)]'
          : 'border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300'
      }`}
    >
      <div className="flex items-center gap-2.5 px-3.5 py-3">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          className="flex flex-1 min-w-0 items-center gap-3 text-left cursor-pointer group focus:outline-none"
        >
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors duration-150 ${
              open
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-blue-50 text-blue-600 group-hover:bg-blue-100'
            }`}
          >
            {icon}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13.5px] font-semibold text-slate-900 leading-tight truncate">
              {title}
            </span>
            <span className="block text-[11.5px] text-slate-500 truncate mt-0.5">{subtitle}</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
              open ? 'rotate-180 text-blue-600' : ''
            }`}
          />
        </button>
        {headerAction && <div className="shrink-0 pl-1">{headerAction}</div>}
      </div>

      <div id={`${id}-panel`} className="accordion-body" data-open={open ? 'true' : 'false'}>
        <div className="accordion-inner">
          <div className="px-3.5 pb-4 pt-1 border-t border-slate-100 space-y-4">{children}</div>
        </div>
      </div>
    </section>
  );
}
