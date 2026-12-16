import { useRef, useState } from 'react';
import {
  Copy,
  Download,
  FolderOpen,
  Layers,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useThemeStore } from '../../state/themeStore';
import { ModalDialog } from '../ui/ModalDialog';

interface ThemeLibraryModalProps {
  open: boolean;
  onClose: () => void;
  onExportBundle: () => void;
}

export function ThemeLibraryModal({
  open,
  onClose,
  onExportBundle,
}: ThemeLibraryModalProps) {
  const config = useThemeStore((s) => s.config);
  const savedThemes = useThemeStore((s) => s.savedThemes);
  const activeSavedId = useThemeStore((s) => s.activeSavedId);
  const saveThemeAs = useThemeStore((s) => s.saveThemeAs);
  const loadTheme = useThemeStore((s) => s.loadTheme);
  const duplicateTheme = useThemeStore((s) => s.duplicateTheme);
  const deleteTheme = useThemeStore((s) => s.deleteTheme);
  const importThemeJson = useThemeStore((s) => s.importThemeJson);

  const [newName, setNewName] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleSaveAs = () => {
    saveThemeAs(newName.trim() || `${config.name} Copy`);
    setNewName('');
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importThemeJson(String(reader.result ?? ''));
      if (!res.ok) setImportError(res.error ?? 'Failed to import JSON.');
      else {
        setImportError(null);
        onClose();
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Saved Themes Library"
      subtitle="Stored locally in your browser — manage your agency base theme and client Location ID overrides."
      maxWidthClass="w-[min(92vw,760px)]"
      headerRight={
        savedThemes.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              onClose();
              onExportBundle();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-[11.5px] font-semibold text-white cursor-pointer"
          >
            <Layers className="h-3.5 w-3.5" />
            Bundle Export
          </button>
        ) : null
      }
    >
      <div className="space-y-4">
        {/* Save As New + Import */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/75 p-3">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={`Save "${config.name}" as new preset...`}
            className="flex-1 min-w-[200px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12.5px] focus:border-blue-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleSaveAs}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-[12px] font-semibold text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Save New
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-3 py-1.5 text-[12px] font-semibold text-slate-700 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            Import JSON
          </button>
        </div>

        {importError && (
          <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-[12px] text-red-700">
            {importError}
          </div>
        )}

        {/* Saved List */}
        {savedThemes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 py-10 text-center">
            <p className="text-[13px] font-semibold text-slate-700">No saved themes yet</p>
            <p className="text-[11.5px] text-slate-500 mt-1">
              Save your Agency base theme and any client Single-Location themes here to export them together as a GHL bundle.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {savedThemes.map((rec) => {
              const isCurrent = rec.id === activeSavedId;
              return (
                <div
                  key={rec.id}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                    isCurrent
                      ? 'border-blue-500 bg-blue-50/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="h-9 w-9 shrink-0 rounded-lg border border-black/10"
                      style={{
                        background: `linear-gradient(135deg, ${rec.config.palette.primary}, ${rec.config.palette.accent})`,
                      }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-bold text-slate-900 truncate">
                          {rec.config.name}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          {rec.config.targeting.mode === 'single'
                            ? `Location: ${rec.config.targeting.locationId || 'unset'}`
                            : 'All Sub-Accounts'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {rec.config.brand.name} · Updated {new Date(rec.updatedAt).toLocaleDateString()}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        loadTheme(rec.id);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-50 hover:bg-blue-100 px-2.5 py-1.5 text-[11.5px] font-semibold text-blue-700 cursor-pointer"
                    >
                      <FolderOpen className="h-3.5 w-3.5" /> Load
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateTheme(rec.id)}
                      title="Duplicate"
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob([JSON.stringify(rec.config, null, 2)], {
                          type: 'application/json',
                        });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${rec.id}.json`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      title="Export JSON"
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTheme(rec.id)}
                      title="Delete"
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
