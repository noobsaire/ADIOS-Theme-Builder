import { useEffect, useState } from 'react';
import { AgencyStudioRail } from './components/AgencyStudioRail';
import { HeaderBar } from './components/HeaderBar';
import { SettingsRail } from './components/SettingsRail';
import { PreviewWorkspace } from './components/preview/PreviewWorkspace';
import { TemplateModal } from './components/modals/TemplateModal';
import { DeployModal } from './components/modals/DeployModal';
import { ExportModal } from './components/modals/ExportModal';
import { ThemeLibraryModal } from './components/modals/ThemeLibraryModal';
import { TourOverlay } from './components/modals/TourOverlay';
import { useThemeStore } from './state/themeStore';

export default function App() {
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [deployOpen, setDeployOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);

  const workspaceMode = useThemeStore((s) => s.workspaceMode);
  const hydrateFromServer = useThemeStore((s) => s.hydrateFromServer);
  const toastMessage = useThemeStore((s) => s.toastMessage);
  const showToast = useThemeStore((s) => s.showToast);

  useEffect(() => {
    void hydrateFromServer();
  }, [hydrateFromServer]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => showToast(null), 2600);
    return () => clearTimeout(t);
  }, [toastMessage, showToast]);

  return (
    <div className="min-h-screen lg:h-dvh lg:overflow-hidden flex flex-col bg-[#F3F6FA] text-slate-900 overflow-x-hidden">
      <HeaderBar
        onOpenLibrary={() => setLibraryOpen(true)}
        onOpenDeploy={() => setDeployOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        onOpenTour={() => setTourOpen(true)}
      />

      {/* Responsive Split Workspace: Preview top on mobile/tablet, Left Rail + Right Preview on Desktop */}
      <div className="flex-1 flex flex-col-reverse lg:flex-row min-h-0 lg:overflow-hidden">
        {workspaceMode === 'agency' ? (
          <AgencyStudioRail />
        ) : (
          <SettingsRail onOpenTemplates={() => setTemplatesOpen(true)} />
        )}
        <PreviewWorkspace />
      </div>

      {/* Native <dialog> Modals */}
      <TemplateModal open={templatesOpen} onClose={() => setTemplatesOpen(false)} />
      <DeployModal open={deployOpen} onClose={() => setDeployOpen(false)} />
      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        onOpenDeploy={() => {
          setExportOpen(false);
          setDeployOpen(true);
        }}
      />
      <ThemeLibraryModal
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        onOpenDeploy={() => {
          setLibraryOpen(false);
          setDeployOpen(true);
        }}
      />
      <TourOverlay open={tourOpen} onClose={() => setTourOpen(false)} />

      {/* Subtle Floating Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-[12.5px] font-medium shadow-xl border border-slate-700/80"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
