import { ArrowDown, ArrowUp, Eye, EyeOff, RotateCcw } from 'lucide-react';
import { cloneMenuItems } from '../../engine';
import { useThemeStore } from '../../state/themeStore';

export function MenuEditorSection() {
  const menuItems = useThemeStore((s) => s.config.menuItems);
  const updateConfig = useThemeStore((s) => s.updateConfig);

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= menuItems.length) return;
    updateConfig((prev) => {
      const next = [...prev.menuItems];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...prev, menuItems: next };
    });
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-slate-500">
          Rename, reorder, hide, or badge GHL nav items.
        </span>
        <button
          type="button"
          onClick={() => updateConfig((prev) => ({ ...prev, menuItems: cloneMenuItems() }))}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200 cursor-pointer"
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </button>
      </div>

      <div className="space-y-1.5 max-h-[300px] overflow-y-auto adios-scroll pr-1">
        {menuItems.map((item, idx) => (
          <div
            key={item.id}
            className={`flex items-center gap-1.5 rounded-xl border px-2 py-1.5 transition-colors ${
              item.visible
                ? 'border-slate-200 bg-white'
                : 'border-slate-200/70 bg-slate-50 opacity-65'
            }`}
          >
            <button
              type="button"
              onClick={() =>
                updateConfig((prev) => ({
                  ...prev,
                  menuItems: prev.menuItems.map((m) =>
                    m.id === item.id ? { ...m, visible: !m.visible } : m
                  ),
                }))
              }
              title={item.visible ? 'Hide item' : 'Show item'}
              aria-label={`${item.visible ? 'Hide' : 'Show'} ${item.label}`}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              {item.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            </button>

            <input
              type="text"
              value={item.label}
              aria-label={`Label for ${item.defaultLabel}`}
              onChange={(e) =>
                updateConfig((prev) => ({
                  ...prev,
                  menuItems: prev.menuItems.map((m) =>
                    m.id === item.id ? { ...m, label: e.target.value } : m
                  ),
                }))
              }
              className="min-w-0 flex-1 bg-transparent text-[12px] font-medium text-slate-800 focus:outline-none focus:bg-slate-50 rounded px-1"
            />

            <input
              type="text"
              value={item.badge}
              maxLength={8}
              placeholder="Badge"
              aria-label={`Badge for ${item.defaultLabel}`}
              onChange={(e) =>
                updateConfig((prev) => ({
                  ...prev,
                  menuItems: prev.menuItems.map((m) =>
                    m.id === item.id ? { ...m, badge: e.target.value } : m
                  ),
                }))
              }
              className="w-12 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-center text-slate-700 focus:border-blue-500 focus:bg-white focus:outline-none"
            />

            <div className="flex items-center">
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => moveItem(idx, -1)}
                aria-label={`Move ${item.label} up`}
                className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={idx === menuItems.length - 1}
                onClick={() => moveItem(idx, 1)}
                aria-label={`Move ${item.label} down`}
                className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
