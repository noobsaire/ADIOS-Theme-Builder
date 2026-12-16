import { LayoutGrid } from 'lucide-react';
import { getTemplateById, TEMPLATES } from '../../engine';
import { useThemeStore } from '../../state/themeStore';

interface TemplateSectionProps {
  onOpenTemplates: () => void;
}

export function TemplateSection({ onOpenTemplates }: TemplateSectionProps) {
  const templateId = useThemeStore((s) => s.config.templateId);
  const current = getTemplateById(templateId) ?? TEMPLATES[0];

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
        <div
          className="h-11 w-16 shrink-0 rounded-lg border border-slate-200/80 overflow-hidden flex"
          style={{ backgroundColor: current.patch.palette.canvasBg }}
        >
          {current.patch.layout.navMode === 'topbar' ? (
            <div className="w-full h-full flex flex-col">
              <div className="h-2.5 w-full" style={{ backgroundColor: current.patch.palette.sidebarBg }} />
              <div className="flex-1 p-1">
                <div
                  className="h-full w-full rounded-sm"
                  style={{
                    background: `linear-gradient(135deg, ${current.patch.palette.primary}, ${current.patch.palette.accent})`,
                  }}
                />
              </div>
            </div>
          ) : (
            <>
              <div className="w-4 h-full" style={{ backgroundColor: current.patch.palette.sidebarBg }} />
              <div className="flex-1 p-1 flex flex-col gap-1">
                <div
                  className="h-3.5 w-full rounded-sm"
                  style={{
                    background: `linear-gradient(135deg, ${current.patch.palette.primary}, ${current.patch.palette.accent})`,
                  }}
                />
                <div className="flex-1 grid grid-cols-2 gap-0.5">
                  <div className="bg-white rounded-[2px] border border-slate-200/70" />
                  <div className="bg-white rounded-[2px] border border-slate-200/70" />
                </div>
              </div>
            </>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[12.5px] font-semibold text-slate-900 truncate">{current.name}</span>
            <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700">
              {current.category}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{current.description}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenTemplates}
        className="w-full flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100/80 text-blue-700 font-semibold text-[12.5px] py-2.5 transition-colors cursor-pointer"
      >
        <LayoutGrid className="h-4 w-4" />
        Browse {TEMPLATES.length} AD-IOS Templates
      </button>
      <p className="text-[11px] text-slate-500 leading-snug">
        Switching templates updates colors, gradients, and layout while keeping your Brand Name, Logo, and Location targeting intact.
      </p>
    </div>
  );
}
