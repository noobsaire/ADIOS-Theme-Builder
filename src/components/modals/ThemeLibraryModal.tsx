import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Copy,
  Database,
  Download,
  FolderOpen,
  Loader2,
  Plus,
  Rocket,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { AGENCY_BRAND } from '../../config/agencyBrand';
import {
  selectThemeHasUnpublishedEdits,
  useThemeStore,
} from '../../state/themeStore';
import { ModalDialog } from '../ui/ModalDialog';

interface ThemeLibraryModalProps {
  open: boolean;
  onClose: () => void;
  onOpenDeploy?: () => void;
}

export function ThemeLibraryModal({
  open,
  onClose,
  onOpenDeploy,
}: ThemeLibraryModalProps) {
  const config = useThemeStore((s) => s.config);
  const isDirty = useThemeStore((s) => s.isDirty);
  const isPersistedOnServer = useThemeStore((s) => s.isPersistedOnServer);
  const savedThemes = useThemeStore((s) => s.savedThemes);
  const activeSavedId = useThemeStore((s) => s.activeSavedId);
  const agency = useThemeStore((s) => s.agency);
  const storageMode = useThemeStore((s) => s.storageMode);
  const apiOnline = useThemeStore((s) => s.apiOnline);
  const legacyLocalThemes = useThemeStore((s) => s.legacyLocalThemes);

  const saveThemeToServer = useThemeStore((s) => s.saveThemeToServer);
  const saveThemeAsToServer = useThemeStore((s) => s.saveThemeAsToServer);
  const loadTheme = useThemeStore((s) => s.loadTheme);
  const duplicateThemeOnServer = useThemeStore((s) => s.duplicateThemeOnServer);
  const deleteThemeOnServer = useThemeStore((s) => s.deleteThemeOnServer);
  const importLegacyLocalThemes = useThemeStore((s) => s.importLegacyLocalThemes);
  const importThemeJson = useThemeStore((s) => s.importThemeJson);

  const [newName, setNewName] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [savingCurrent, setSavingCurrent] = useState(false);
  const [savingNew, setSavingNew] = useState(false);
  const [importingLegacy, setImportingLegacy] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setActionError(null);
      setPendingDeleteId(null);
    }
  }, [open]);

  const agencySlug = agency?.slug || AGENCY_BRAND.defaultAgencySlug;
  const lastDeployedAt = agency?.lastDeployedAt ?? null;
  const storageBadgeLabel =
    storageMode === 'postgres'
      ? 'PostgreSQL'
      : storageMode === 'memory'
        ? 'Memory'
        : 'Local fallback';

  const handleSaveCurrent = async () => {
    if (savingCurrent) return;
    setSavingCurrent(true);
    setActionError(null);
    try {
      const res = await saveThemeToServer();
      if (!res.ok) {
        setActionError(res.error);
      }
    } finally {
      setSavingCurrent(false);
    }
  };

  const handleSaveAs = async () => {
    if (savingNew) return;
    setSavingNew(true);
    setActionError(null);
    try {
      const targetName = newName.trim() || `${config.name} Copy`;
      const res = await saveThemeAsToServer(targetName);
      if (!res.ok) {
        setActionError(res.error);
        return;
      }
      setNewName('');
    } finally {
      setSavingNew(false);
    }
  };

  const handleDuplicate = async (id: string) => {
    if (duplicatingId) return;
    setDuplicatingId(id);
    setActionError(null);
    try {
      const res = await duplicateThemeOnServer(id);
      if (!res.ok) {
        setActionError(res.error);
      }
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (deletingId) return;
    setDeletingId(id);
    setActionError(null);
    try {
      const res = await deleteThemeOnServer(id);
      if (!res.ok) {
        setActionError(res.error);
        return;
      }
      if (pendingDeleteId === id) {
        setPendingDeleteId(null);
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleImportLegacy = async () => {
    if (importingLegacy) return;
    setImportingLegacy(true);
    setActionError(null);
    try {
      const res = await importLegacyLocalThemes();
      if (!res.ok) {
        setActionError(res.error);
      }
    } finally {
      setImportingLegacy(false);
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importThemeJson(String(reader.result ?? ''));
      if (!res.ok) setActionError(res.error ?? 'Failed to import JSON.');
      else {
        setActionError(null);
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
      subtitle="Manage reusable sub-account themes stored on the server and inspect live deployment status."
      maxWidthClass="w-[min(92vw,780px)]"
      headerRight={
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border ${
              storageMode === 'postgres'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : storageMode === 'memory'
                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            <Database className="h-3 w-3" />
            {storageBadgeLabel}
          </span>
          {onOpenDeploy && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDeploy();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-[11.5px] font-semibold text-white cursor-pointer"
            >
              <Rocket className="h-3.5 w-3.5" />
              Generate JS
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {/* Legacy localStorage Import Banner */}
        {apiOnline && legacyLocalThemes.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/90 p-3.5">
            <div className="min-w-0 space-y-0.5">
              <div className="text-[12.5px] font-bold text-amber-950">
                Import {legacyLocalThemes.length} local browser theme
                {legacyLocalThemes.length === 1 ? '' : 's'} to Postgres
              </div>
              <p className="text-[11.5px] text-amber-900/85">
                Found themes saved in this browser&apos;s local storage from before server sync. Import them once to back them up in Postgres.
              </p>
            </div>
            <button
              type="button"
              disabled={importingLegacy}
              onClick={() => void handleImportLegacy()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 px-3 py-1.5 text-[12px] font-semibold text-white shrink-0 cursor-pointer"
            >
              {importingLegacy ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Importing...
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" />
                  Import to Postgres
                </>
              )}
            </button>
          </div>
        )}

        {/* Save Current + Save As New + Import JSON */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/75 p-3">
          <button
            type="button"
            disabled={savingCurrent}
            onClick={() => void handleSaveCurrent()}
            title={`Save active theme "${config.name}"`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 disabled:opacity-60 px-3 py-1.5 text-[12px] font-semibold text-blue-800 cursor-pointer"
          >
            {savingCurrent ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            {isPersistedOnServer && !isDirty ? 'Saved' : 'Save Current'}
          </button>

          <input
            type="text"
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              setActionError(null);
            }}
            placeholder={`Save "${config.name}" as new theme...`}
            aria-label="New theme name"
            className="flex-1 min-w-[180px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12.5px] focus:border-blue-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={savingNew}
            onClick={() => void handleSaveAs()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 px-3 py-1.5 text-[12px] font-semibold text-white cursor-pointer"
          >
            {savingNew ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Save As New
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

        {actionError && (
          <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-[12px] text-red-700">
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Saved List */}
        {savedThemes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 py-10 text-center px-4">
            <p className="text-[13px] font-semibold text-slate-700">No saved themes yet</p>
            <p className="text-[11.5px] text-slate-500 mt-1">
              Save your sub-account themes here, then use <strong>Generate JS</strong> to assign them to GoHighLevel sub-accounts.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {savedThemes.map((rec) => {
              const isCurrent =
                rec.id === activeSavedId || (isPersistedOnServer && rec.id === config.id);
              const hasUnpublished = selectThemeHasUnpublishedEdits(rec, lastDeployedAt);
              const isConfirmingDelete = pendingDeleteId === rec.id;

              return (
                <div
                  key={rec.id}
                  className={`rounded-xl border p-3 transition-colors space-y-2.5 ${
                    isCurrent
                      ? 'border-blue-500 bg-blue-50/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="h-9 w-9 shrink-0 rounded-lg border border-black/10"
                        style={{
                          background: `linear-gradient(135deg, ${rec.config.palette.primary}, ${rec.config.palette.accent})`,
                        }}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[13px] font-bold text-slate-900 truncate">
                            {rec.name || rec.config.name}
                          </span>
                          <code className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-mono font-semibold text-slate-600">
                            {rec.id}
                          </code>
                          {rec.assignedLocationCount > 0 ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              Deployed to {rec.assignedLocationCount} location
                              {rec.assignedLocationCount === 1 ? '' : 's'}
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                              Not deployed
                            </span>
                          )}
                          {hasUnpublished && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              Unpublished edits
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {rec.config.brand.name} · Updated{' '}
                          {new Date(rec.updatedAt).toLocaleDateString()}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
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
                        disabled={duplicatingId === rec.id}
                        onClick={() => void handleDuplicate(rec.id)}
                        title="Duplicate"
                        aria-label={`Duplicate ${rec.name || rec.config.name}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
                      >
                        {duplicatingId === rec.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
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
                        aria-label={`Export ${rec.name || rec.config.name} JSON`}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === rec.id}
                        onClick={() => {
                          if (rec.assignedLocationCount > 0) {
                            setPendingDeleteId(isConfirmingDelete ? null : rec.id);
                          } else {
                            void handleDelete(rec.id);
                          }
                        }}
                        title="Delete"
                        aria-label={`Delete ${rec.name || rec.config.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 cursor-pointer"
                      >
                        {deletingId === rec.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isConfirmingDelete && rec.assignedLocationCount > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] text-red-900">
                      <div className="flex items-start gap-2 min-w-0">
                        <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                        <span>
                          Live on {rec.assignedLocationCount} location
                          {rec.assignedLocationCount === 1 ? '' : 's'} — deleting will reset them to Default GHL and recompile{' '}
                          <code className="font-mono">/scripts/{agencySlug}.js</code>.
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(null)}
                          className="rounded-md border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === rec.id}
                          onClick={() => void handleDelete(rec.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-red-600 hover:bg-red-700 disabled:opacity-60 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          {deletingId === rec.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : null}
                          Delete &amp; Recompile
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
