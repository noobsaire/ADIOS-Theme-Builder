import { useState } from 'react';
import { Check } from 'lucide-react';
import { TEMPLATES, type TemplateCategory } from '../../engine';
import { useThemeStore } from '../../state/themeStore';
import { ModalDialog } from '../ui/ModalDialog';

interface TemplateModalProps {
  open: boolean;
  onClose: () => void;
}

export function TemplateModal({ open, onClose }: TemplateModalProps) {
  const activeTemplateId = useThemeStore((s) => s.config.templateId);
  const applyTemplate = useThemeStore((s) => s.applyTemplate);
  const [filter, setFilter] = useState<'all' | TemplateCategory>('all');

  const filtered =
    filter === 'all' ? TEMPLATES : TEMPLATES.filter((t) => t.category === filter);

  const tabs: { id: 'all' | TemplateCategory; label: string; count: number }[] = [
    { id: 'all', label: 'All Templates', count: TEMPLATES.length },
    { id: 'classic', label: 'Clean Classic', count: TEMPLATES.filter((t) => t.category === 'classic').length },
    { id: 'topbar', label: 'Top-Bar Executive', count: TEMPLATES.filter((t) => t.category === 'topbar').length },
    { id: 'signature', label: 'Signature Gradient & Dark', count: TEMPLATES.filter((t) => t.category === 'signature').length },
  ];

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="AD-IOS Template Gallery"
      subtitle="18 original agency presets — applying a template preserves your Brand Name, Logo, and Location targeting."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-[12px] font-semibold transition-all cursor-pointer ${
                filter === tab.id
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((tpl) => {
            const isSelected = activeTemplateId === tpl.id;
            const { palette, layout } = tpl.patch;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  applyTemplate(tpl.id);
                  onClose();
                }}
                className={`group flex flex-col text-left rounded-2xl border p-3 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50/40 ring-2 ring-blue-600/20'
                    : 'border-slate-200 bg-white hover:border-blue-300 hover:shadow-md'
                }`}
              >
                {/* Mini layout thumbnail */}
                <div
                  className="h-24 w-full rounded-xl border border-slate-200/80 overflow-hidden mb-3 flex relative"
                  style={{ backgroundColor: palette.canvasBg }}
                >
                  {layout.navMode === 'topbar' ? (
                    <div className="w-full h-full flex flex-col">
                      <div
                        className="h-4 w-full flex items-center gap-1 px-2"
                        style={{ backgroundColor: palette.sidebarBg }}
                      >
                        <span className="h-1.5 w-4 rounded-full" style={{ backgroundColor: palette.primary }} />
                        <span className="h-1 w-3 rounded-full bg-slate-400/50" />
                        <span className="h-1 w-3 rounded-full bg-slate-400/50" />
                      </div>
                      <div className="flex-1 p-2 flex flex-col gap-1.5">
                        <div
                          className="h-6 w-full rounded-md"
                          style={{
                            background: `linear-gradient(135deg, ${palette.primary}, ${palette.accent})`,
                          }}
                        />
                        <div className="flex-1 grid grid-cols-3 gap-1">
                          <div className="bg-white rounded border border-slate-200/70" />
                          <div className="bg-white rounded border border-slate-200/70" />
                          <div className="bg-white rounded border border-slate-200/70" />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div
                        className="w-10 h-full p-1.5 flex flex-col gap-1 border-r border-black/5"
                        style={{ backgroundColor: palette.sidebarBg }}
                      >
                        <span className="h-2 w-full rounded-sm" style={{ backgroundColor: palette.primary }} />
                        <span className="h-1.5 w-4/5 rounded-sm bg-slate-400/40" />
                        <span className="h-1.5 w-3/5 rounded-sm bg-slate-400/40" />
                        <span className="h-1.5 w-4/5 rounded-sm bg-slate-400/40" />
                      </div>
                      <div className="flex-1 p-2 flex flex-col gap-1.5">
                        <div
                          className="h-7 w-full rounded-md"
                          style={{
                            background: `linear-gradient(135deg, ${palette.primary}, ${palette.accent})`,
                          }}
                        />
                        <div className="flex-1 grid grid-cols-2 gap-1">
                          <div className="bg-white rounded border border-slate-200/70" />
                          <div className="bg-white rounded border border-slate-200/70" />
                        </div>
                      </div>
                    </>
                  )}
                  {isSelected && (
                    <span className="absolute top-2 right-2 h-5 w-5 rounded-full bg-blue-600 text-white flex items-center justify-center shadow">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-bold text-slate-900">{tpl.name}</span>
                  <span className="flex items-center -space-x-1">
                    <span
                      className="h-3.5 w-3.5 rounded-full ring-2 ring-white"
                      style={{ backgroundColor: palette.primary }}
                    />
                    <span
                      className="h-3.5 w-3.5 rounded-full ring-2 ring-white"
                      style={{ backgroundColor: palette.accent }}
                    />
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{tpl.description}</p>
              </button>
            );
          })}
        </div>
      </div>
    </ModalDialog>
  );
}
