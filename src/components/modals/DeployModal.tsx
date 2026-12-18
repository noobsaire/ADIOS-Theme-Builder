import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Server,
  Undo2,
} from 'lucide-react';
import {
  AGENCY_BRAND,
  buildLoaderSnippet,
  extractLocationId,
} from '../../engine';
import {
  selectThemeHasUnpublishedEdits,
  useThemeStore,
} from '../../state/themeStore';
import { ModalDialog } from '../ui/ModalDialog';
import { SegmentedControl } from '../ui/SegmentedControl';
import {
  computeDeployReadiness,
  computeLocationDeployDiff,
  type DeploySelectionMode,
  type LocationAssignmentSummary,
} from './deployDiff';

export {
  computeDeployReadiness,
  computeLocationDeployDiff,
  type DeployReadiness,
  type DeployReadinessParams,
  type DeploySelectionMode,
  type LocationAssignmentSummary,
  type LocationDeployDiff,
  type LocationOverrideEntry,
} from './deployDiff';

interface DeployModalProps {
  open: boolean;
  onClose: () => void;
}

type SnippetTab = 'ghl-js' | 'split' | 'html-tag' | 'assets';

interface MergedLocationRow extends LocationAssignmentSummary {
  email: string;
  source: 'ghl' | 'manual';
  isActive: boolean;
  syncedAt: string | null;
  isOrphanedAssignment?: boolean;
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  return new Date(ms).toLocaleString();
}

function parseLocationInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const extracted = extractLocationId(trimmed);
  if (extracted) return extracted;
  if (/^https?:\/\//i.test(trimmed) || trimmed.includes('://')) {
    return '';
  }
  return trimmed;
}

export function DeployModal({ open, onClose }: DeployModalProps) {
  const config = useThemeStore((s) => s.config);
  const isDirty = useThemeStore((s) => s.isDirty);
  const isPersistedOnServer = useThemeStore((s) => s.isPersistedOnServer);
  const savedThemes = useThemeStore((s) => s.savedThemes);
  const agency = useThemeStore((s) => s.agency);
  const agencyDirty = useThemeStore((s) => s.agencyDirty);
  const agencyUnpublished = useThemeStore((s) => s.agencyUnpublished);
  const locations = useThemeStore((s) => s.locations);
  const assignments = useThemeStore((s) => s.assignments);
  const deployment = useThemeStore((s) => s.deployment);
  const ghlConfigured = useThemeStore((s) => s.ghlConfigured);
  const storageMode = useThemeStore((s) => s.storageMode);
  const publicBaseUrl = useThemeStore((s) => s.publicBaseUrl);
  const apiOnline = useThemeStore((s) => s.apiOnline);

  const saveThemeToServer = useThemeStore((s) => s.saveThemeToServer);
  const syncGhlLocations = useThemeStore((s) => s.syncGhlLocations);
  const addManualLocation = useThemeStore((s) => s.addManualLocation);
  const deployThemeToLocations = useThemeStore((s) => s.deployThemeToLocations);
  const setWorkspaceMode = useThemeStore((s) => s.setWorkspaceMode);
  const showToast = useThemeStore((s) => s.showToast);

  const [mode, setMode] = useState<DeploySelectionMode>('single');
  const [singleTargetLocationId, setSingleTargetLocationId] = useState<string | null>(null);
  const [checkedLocationIds, setCheckedLocationIds] = useState<Set<string>>(() => new Set());
  const [explicitResetLocationIds, setExplicitResetLocationIds] = useState<Set<string>>(
    () => new Set()
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [compact, setCompact] = useState(true);
  const [snippetsExpanded, setSnippetsExpanded] = useState(false);
  const [snippetTab, setSnippetTab] = useState<SnippetTab>('ghl-js');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<{ message: string; isAuthOrConfig: boolean } | null>(
    null
  );

  const [showAddLocation, setShowAddLocation] = useState(false);
  const [manualLocInput, setManualLocInput] = useState('');
  const [manualLocLabel, setManualLocLabel] = useState('');
  const [addingManual, setAddingManual] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  const [deploying, setDeploying] = useState(false);
  const [saveError, setSaveError] = useState<{ message: string; isDuplicateName: boolean } | null>(
    null
  );
  const [inlineThemeName, setInlineThemeName] = useState(config.name);
  const [deployError, setDeployError] = useState<string | null>(null);
  const [deploySuccess, setDeploySuccess] = useState<{
    runtimeHash: string | null;
    targetSummary: string;
    deployedAt: string | null;
    scriptUrl: string;
  } | null>(null);

  const mergedLocations: MergedLocationRow[] = useMemo(() => {
    const assignmentByLoc = new Map(assignments.map((a) => [a.locationId, a]));
    const rows: MergedLocationRow[] = [];
    const seen = new Set<string>();

    for (const loc of locations) {
      seen.add(loc.locationId);
      const asgn = assignmentByLoc.get(loc.locationId);
      rows.push({
        locationId: loc.locationId,
        name: loc.name || loc.locationId,
        email: loc.email || '',
        source: loc.source,
        isActive: loc.isActive,
        syncedAt: loc.syncedAt,
        assignedThemeId: asgn ? asgn.themeId : loc.assignedThemeId,
        assignedThemeName: asgn ? asgn.themeName : loc.assignedThemeName,
      });
    }

    const orphaned: MergedLocationRow[] = [];
    for (const asgn of assignments) {
      if (seen.has(asgn.locationId)) continue;
      seen.add(asgn.locationId);
      orphaned.push({
        locationId: asgn.locationId,
        name: asgn.locationId,
        email: '',
        source: 'manual',
        isActive: true,
        syncedAt: null,
        assignedThemeId: asgn.themeId,
        assignedThemeName: asgn.themeName,
        isOrphanedAssignment: true,
      });
    }

    orphaned.sort((a, b) => a.locationId.localeCompare(b.locationId));
    return [...rows, ...orphaned];
  }, [locations, assignments]);

  const activeAssignedIds = useMemo(
    () =>
      mergedLocations
        .filter((l) => l.assignedThemeId === config.id)
        .map((l) => l.locationId),
    [mergedLocations, config.id]
  );

  // Initialize selection state once when modal opens (never reset mid-deploy when a draft gets a server ID)
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      wasOpenRef.current = true;
      setMode(activeAssignedIds.length >= 1 ? 'multiple' : 'single');
      setSingleTargetLocationId(null);
      setCheckedLocationIds(new Set(activeAssignedIds));
      setExplicitResetLocationIds(new Set());
      setSearchQuery('');
      setSyncError(null);
      setManualError(null);
      setSaveError(null);
      setDeployError(null);
      setDeploySuccess(null);
      setInlineThemeName(config.name);
      setShowAddLocation(false);
      setManualLocInput('');
      setManualLocLabel('');
    } else if (!open && wasOpenRef.current) {
      wasOpenRef.current = false;
    }
  }, [open, activeAssignedIds, config.name]);

  const agencySlug = agency?.slug || deployment?.slug || AGENCY_BRAND.defaultAgencySlug;
  const cleanOrigin = (publicBaseUrl || AGENCY_BRAND.hostedBaseUrl).replace(/\/+$/, '');
  const scriptUrl = deployment?.scriptUrl || `${cleanOrigin}/scripts/${agencySlug}.js`;

  const ghlJsSnippet = useMemo(
    () =>
      deployment?.loaders?.ghlJs ||
      buildLoaderSnippet({
        origin: cleanOrigin,
        slug: agencySlug,
        targetSummary: deployment?.targetSummary,
        style: 'ghl-js',
      }),
    [deployment, cleanOrigin, agencySlug]
  );

  const cssImportSnippet = useMemo(
    () =>
      buildLoaderSnippet({
        origin: cleanOrigin,
        slug: agencySlug,
        style: 'css-import',
      }),
    [cleanOrigin, agencySlug]
  );

  const splitJsSnippet = useMemo(
    () =>
      buildLoaderSnippet({
        origin: cleanOrigin,
        slug: agencySlug,
        targetSummary: deployment?.targetSummary,
        style: 'split-js',
      }),
    [cleanOrigin, agencySlug, deployment?.targetSummary]
  );

  const htmlTagSnippet = useMemo(
    () =>
      deployment?.loaders?.scriptTag ||
      buildLoaderSnippet({
        origin: cleanOrigin,
        slug: agencySlug,
        style: 'html-tag',
      }),
    [deployment?.loaders?.scriptTag, cleanOrigin, agencySlug]
  );

  const diff = useMemo(
    () =>
      computeLocationDeployDiff({
        mode,
        activeThemeId: config.id,
        locations: mergedLocations,
        singleTargetLocationId,
        checkedLocationIds,
        explicitResetLocationIds,
      }),
    [
      mode,
      config.id,
      mergedLocations,
      singleTargetLocationId,
      checkedLocationIds,
      explicitResetLocationIds,
    ]
  );

  const overrideMap = useMemo(
    () => new Map(diff.overrides.map((o) => [o.locationId, o])),
    [diff.overrides]
  );
  const newAssignSet = useMemo(() => new Set(diff.newAssignments), [diff.newAssignments]);
  const unassignSet = useMemo(
    () => new Set(diff.unassignLocationIds),
    [diff.unassignLocationIds]
  );

  const lastDeployedAt = agency?.lastDeployedAt ?? deployment?.deployedAt ?? null;
  const activeSavedEntry = useMemo(
    () => savedThemes.find((t) => t.id === config.id) ?? null,
    [savedThemes, config.id]
  );
  const activeHasLiveLocations = activeAssignedIds.length > 0;
  const hasSavedThemeUnpublishedEdits =
    (activeSavedEntry
      ? selectThemeHasUnpublishedEdits(activeSavedEntry, lastDeployedAt)
      : false) || savedThemes.some((t) => selectThemeHasUnpublishedEdits(t, lastDeployedAt));
  const { hasUnpublishedThemeEdits, canDeploy, showUnsavedAgencyWarning } =
    computeDeployReadiness({
      apiOnline,
      deploying,
      hasAssignmentChanges: diff.hasAssignmentChanges,
      isDirty,
      activeHasLiveLocations,
      hasSavedThemeUnpublishedEdits,
      agencyDirty,
      agencyUnpublished,
      hasInitialDeployment: Boolean(deployment?.deployedAt),
    });

  const lastSyncedAt = useMemo(() => {
    let latestMs = 0;
    let latestIso: string | null = null;
    for (const loc of locations) {
      if (loc.source === 'ghl' && loc.syncedAt) {
        const ms = Date.parse(loc.syncedAt);
        if (!Number.isNaN(ms) && ms > latestMs) {
          latestMs = ms;
          latestIso = loc.syncedAt;
        }
      }
    }
    return latestIso;
  }, [locations]);

  const filteredLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return mergedLocations;
    return mergedLocations.filter(
      (loc) =>
        loc.name.toLowerCase().includes(q) ||
        loc.locationId.toLowerCase().includes(q) ||
        (loc.assignedThemeName ?? '').toLowerCase().includes(q)
    );
  }, [mergedLocations, searchQuery]);

  const activeThemeLabel =
    (saveError?.isDuplicateName ? inlineThemeName.trim() : config.name.trim()) ||
    config.name ||
    'Theme';

  const footerSummary = useMemo(() => {
    const parts: string[] = [];
    if (diff.assignLocationIds.length > 0) {
      const n = diff.assignLocationIds.length;
      const ovCount = diff.overrides.length;
      const ovPart =
        ovCount > 0 ? ` (${ovCount} override${ovCount === 1 ? '' : 's'})` : '';
      parts.push(
        `Assign ${activeThemeLabel} to ${n} location${n === 1 ? '' : 's'}${ovPart}`
      );
    }
    if (diff.unassignLocationIds.length > 0) {
      const n = diff.unassignLocationIds.length;
      parts.push(`Reset ${n} location${n === 1 ? '' : 's'} to Default GHL`);
    }
    if (parts.length > 0) {
      return parts.join(' · ');
    }
    if (hasUnpublishedThemeEdits) {
      if (activeHasLiveLocations) {
        const n = activeAssignedIds.length;
        return `Republish updated styles for ${activeThemeLabel} (${n} location${n === 1 ? '' : 's'})`;
      }
      return `Republish pending changes to /scripts/${agencySlug}.js`;
    }
    if (!deployment?.deployedAt) {
      return `Publish initial agency script (/scripts/${agencySlug}.js)`;
    }
    return 'No pending changes';
  }, [
    diff,
    activeThemeLabel,
    hasUnpublishedThemeEdits,
    activeHasLiveLocations,
    activeAssignedIds.length,
    agencySlug,
    deployment?.deployedAt,
  ]);

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast(`Copied ${label} to clipboard`);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      showToast('Clipboard blocked — copy text manually');
    }
  };

  const handleSyncLocations = async () => {
    if (syncing || !apiOnline) return;
    setSyncing(true);
    setSyncError(null);
    try {
      const res = await syncGhlLocations();
      if (!res.ok) {
        const isAuthOrConfig =
          res.code === 'GHL_NOT_CONFIGURED' ||
          res.code === 'GHL_AUTH_ERROR' ||
          res.status === 401 ||
          res.status === 403 ||
          res.status === 400;
        setSyncError({ message: res.error, isAuthOrConfig });
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleAddManualLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingManual || !apiOnline) return;
    const parsedId = parseLocationInput(manualLocInput);
    if (!parsedId) {
      setManualError('Enter a valid Location ID or GHL /v2/location/... URL.');
      return;
    }

    setAddingManual(true);
    setManualError(null);
    try {
      const res = await addManualLocation(parsedId, manualLocLabel.trim() || undefined);
      if (!res.ok) {
        setManualError(res.error);
        return;
      }
      setManualLocInput('');
      setManualLocLabel('');
      setShowAddLocation(false);
    } finally {
      setAddingManual(false);
    }
  };

  const handleSelectSingle = (locationId: string) => {
    setSingleTargetLocationId(locationId);
    setExplicitResetLocationIds((prev) => {
      if (!prev.has(locationId)) return prev;
      const next = new Set(prev);
      next.delete(locationId);
      return next;
    });
  };

  const handleToggleMultiple = (locationId: string) => {
    const currentlyChecked = checkedLocationIds.has(locationId);
    setCheckedLocationIds((prev) => {
      const next = new Set(prev);
      if (currentlyChecked) next.delete(locationId);
      else next.add(locationId);
      return next;
    });
    if (!currentlyChecked) {
      setExplicitResetLocationIds((prev) => {
        if (!prev.has(locationId)) return prev;
        const next = new Set(prev);
        next.delete(locationId);
        return next;
      });
    }
  };

  const handleToggleExplicitReset = (loc: MergedLocationRow) => {
    const isQueued = explicitResetLocationIds.has(loc.locationId);
    if (isQueued) {
      setExplicitResetLocationIds((prev) => {
        const next = new Set(prev);
        next.delete(loc.locationId);
        return next;
      });
      if (mode === 'multiple' && loc.assignedThemeId === config.id) {
        setCheckedLocationIds((prev) => {
          const next = new Set(prev);
          next.add(loc.locationId);
          return next;
        });
      }
    } else {
      setExplicitResetLocationIds((prev) => {
        const next = new Set(prev);
        next.add(loc.locationId);
        return next;
      });
      if (mode === 'multiple') {
        setCheckedLocationIds((prev) => {
          if (!prev.has(loc.locationId)) return prev;
          const next = new Set(prev);
          next.delete(loc.locationId);
          return next;
        });
      } else if (singleTargetLocationId === loc.locationId) {
        setSingleTargetLocationId(null);
      }
    }
  };

  const handleDeploy = async () => {
    if (!canDeploy) return;
    const hadDuplicateNameError = Boolean(saveError?.isDuplicateName);
    setDeploying(true);
    setSaveError(null);
    setDeployError(null);
    setDeploySuccess(null);

    try {
      let targetThemeId = config.id;
      const needsSave =
        !isPersistedOnServer || isDirty || hadDuplicateNameError;

      if (needsSave) {
        const overrideName = hadDuplicateNameError
          ? inlineThemeName.trim()
          : undefined;
        if (hadDuplicateNameError && !overrideName) {
          setSaveError({
            message: 'Enter a unique theme name before deploying.',
            isDuplicateName: true,
          });
          return;
        }
        const saveRes = await saveThemeToServer(overrideName);
        if (!saveRes.ok) {
          const isDup = saveRes.code === 'DUPLICATE_NAME' || saveRes.status === 409;
          if (isDup && !hadDuplicateNameError) {
            setInlineThemeName(config.name);
          }
          setSaveError({ message: saveRes.error, isDuplicateName: isDup });
          return;
        }
        targetThemeId = saveRes.theme.id;
        setInlineThemeName(saveRes.theme.name);
      }

      const deployRes = await deployThemeToLocations({
        themeId: targetThemeId,
        assignLocationIds: diff.assignLocationIds,
        unassignLocationIds: diff.unassignLocationIds,
        compact,
      });

      if (!deployRes.ok) {
        setDeployError(deployRes.error);
        return;
      }

      const updatedAssigned = deployRes.assignments
        .filter((a) => a.themeId === targetThemeId)
        .map((a) => a.locationId);
      setExplicitResetLocationIds(new Set());
      setCheckedLocationIds(new Set(updatedAssigned));
      if (mode === 'single' && singleTargetLocationId && unassignSet.has(singleTargetLocationId)) {
        setSingleTargetLocationId(null);
      }

      setDeploySuccess({
        runtimeHash: deployRes.deployment.runtimeHash,
        targetSummary: deployRes.deployment.targetSummary,
        deployedAt: deployRes.deployment.deployedAt,
        scriptUrl: deployRes.deployment.scriptUrl,
      });
    } finally {
      setDeploying(false);
    }
  };

  const storageLabel =
    storageMode === 'postgres'
      ? 'PostgreSQL'
      : storageMode === 'memory'
        ? 'Memory'
        : 'Local fallback';

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Generate JS — Deploy to Sub-Accounts"
      subtitle="One permanent agency script compiled from PostgreSQL. Assign themes per sub-account or reset back to Default GHL."
      maxWidthClass="w-[min(94vw,960px)]"
      headerRight={
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
            storageMode === 'postgres'
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : storageMode === 'memory'
                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                : 'bg-slate-100 text-slate-600 border border-slate-200'
          }`}
        >
          <Server className="h-3 w-3" />
          {storageLabel}
        </span>
      }
    >
      <div className="space-y-4">
        {/* 1. Permanent Agency Script Header Card */}
        <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/70 via-white to-slate-50/80 p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                  1 Permanent Agency Script
                </span>
                {deployment?.runtimeHash ? (
                  <span className="rounded-full bg-white border border-emerald-200 px-2 py-0.5 text-[10.5px] font-mono font-semibold text-emerald-800">
                    #{deployment.runtimeHash}
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800">
                    Not deployed yet
                  </span>
                )}
                {deployment?.deployedAt && (
                  <span className="text-[11px] text-slate-500">
                    Updated {formatTimestamp(deployment.deployedAt)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 min-w-0">
                <code className="text-[12.5px] font-mono font-semibold text-slate-900 truncate">
                  {scriptUrl}
                </code>
                <a
                  href={scriptUrl}
                  target="_blank"
                  rel="noreferrer"
                  title="Open live agency script"
                  className="text-slate-400 hover:text-emerald-700 shrink-0"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div className="text-[11.5px] text-slate-600">
                Live target:{' '}
                <strong className="font-semibold text-slate-800">
                  {deployment?.targetSummary || 'Not deployed yet'}
                </strong>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => copyText('header-ghl-js', ghlJsSnippet, '1-Time GHL Loader')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-[12px] font-semibold text-white shadow-sm shadow-emerald-600/20 cursor-pointer"
              >
                {copiedKey === 'header-ghl-js' ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Copied Loader!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copy 1-Time GHL Loader
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setSnippetsExpanded((v) => !v)}
                aria-expanded={snippetsExpanded}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-[11.5px] font-semibold text-slate-700 cursor-pointer"
              >
                <span>Installation Snippets &amp; Assets</span>
                {snippetsExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {snippetsExpanded && (
            <div className="pt-3 border-t border-emerald-200/70 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SegmentedControl<SnippetTab>
                  ariaLabel="Installation snippets and assets"
                  size="sm"
                  fullWidth={false}
                  value={snippetTab}
                  onChange={setSnippetTab}
                  options={[
                    { value: 'ghl-js', label: '1-Paste Custom JS' },
                    { value: 'split', label: '2-Line Split' },
                    { value: 'html-tag', label: '<script> Tag' },
                    {
                      value: 'assets',
                      label: `Inspect Assets (${deployment?.themeAssets.length ?? 0})`,
                    },
                  ]}
                />

                {snippetTab !== 'split' && snippetTab !== 'assets' && (
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        `snippet-${snippetTab}`,
                        snippetTab === 'html-tag' ? htmlTagSnippet : ghlJsSnippet,
                        snippetTab === 'html-tag' ? '<script> tag' : '1-Paste Custom JS'
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-[11.5px] font-semibold text-white cursor-pointer"
                  >
                    {copiedKey === `snippet-${snippetTab}` ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        {snippetTab === 'html-tag' ? 'Copy <script> Tag' : 'Copy GHL Loader JS'}
                      </>
                    )}
                  </button>
                )}
              </div>

              {snippetTab === 'split' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-700">
                        Step 1 — Custom CSS (@import)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          copyText('split-css', cssImportSnippet, 'CSS @import snippet')
                        }
                        className="inline-flex items-center gap-1 rounded-md bg-slate-900 hover:bg-slate-800 px-2 py-1 text-[10.5px] font-semibold text-white cursor-pointer"
                      >
                        {copiedKey === 'split-css' ? (
                          <>
                            <Check className="h-3 w-3" /> Copied!
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> Copy CSS
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="rounded-xl bg-slate-950 text-slate-100 p-2.5 text-[10.5px] font-mono overflow-auto max-h-32 adios-scroll border border-slate-800 whitespace-pre-wrap break-all">
                      {cssImportSnippet}
                    </pre>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-700">
                        Step 2 — Custom JS (external CSS mode)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          copyText('split-js', splitJsSnippet, 'External-CSS JS Loader')
                        }
                        className="inline-flex items-center gap-1 rounded-md bg-slate-900 hover:bg-slate-800 px-2 py-1 text-[10.5px] font-semibold text-white cursor-pointer"
                      >
                        {copiedKey === 'split-js' ? (
                          <>
                            <Check className="h-3 w-3" /> Copied!
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> Copy JS
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="rounded-xl bg-slate-950 text-slate-100 p-2.5 text-[10.5px] font-mono overflow-auto max-h-32 adios-scroll border border-slate-800 whitespace-pre-wrap break-all">
                      {splitJsSnippet}
                    </pre>
                  </div>
                </div>
              ) : snippetTab === 'assets' ? (
                <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5 text-[11px]">
                  {deployment?.runtimeFilename ? (
                    <>
                      <div className="font-mono text-slate-700">
                        • Runtime: <strong>{deployment.runtimeFilename}</strong> (#
                        {deployment.runtimeHash})
                      </div>
                      {deployment.themeAssets.length === 0 ? (
                        <div className="text-slate-500">
                          0 active theme CSS assets (0-theme reset active).
                        </div>
                      ) : (
                        deployment.themeAssets.map((asset) => (
                          <div
                            key={`${asset.themeKey}-${asset.cssHash}`}
                            className="flex items-center justify-between gap-2 font-mono text-slate-600"
                          >
                            <span className="truncate">
                              • {asset.filename} ({asset.themeKey})
                            </span>
                            <span className="shrink-0 text-slate-500">
                              #{asset.cssHash} · {formatKb(asset.bytes)}
                            </span>
                          </div>
                        ))
                      )}
                    </>
                  ) : (
                    <div className="text-slate-500">
                      Not deployed yet — click <strong>Deploy to Live</strong> to compile the runtime and per-theme CSS sidecars.
                    </div>
                  )}
                </div>
              ) : (
                <pre className="rounded-xl bg-slate-950 text-slate-100 p-3 text-[11px] font-mono overflow-auto max-h-40 adios-scroll border border-slate-800 whitespace-pre-wrap break-all">
                  {snippetTab === 'html-tag' ? htmlTagSnippet : ghlJsSnippet}
                </pre>
              )}
            </div>
          )}
        </div>

        {/* 2. Current Theme Status Banner */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="h-8 w-8 shrink-0 rounded-lg border border-black/10"
                style={{
                  background: `linear-gradient(135deg, ${config.palette.primary}, ${config.palette.accent})`,
                }}
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13px] font-bold text-slate-900 truncate">
                    {config.name || 'Untitled Theme'}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-mono font-semibold ${
                      isPersistedOnServer
                        ? 'bg-slate-200/80 text-slate-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {isPersistedOnServer ? config.id : 'Unsaved draft'}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                      activeAssignedIds.length > 0
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {activeAssignedIds.length > 0
                      ? `Live on ${activeAssignedIds.length} location${
                          activeAssignedIds.length === 1 ? '' : 's'
                        }`
                      : 'Not assigned yet'}
                  </span>
                </div>
                {apiOnline && (!isPersistedOnServer || isDirty) && !saveError?.isDuplicateName && (
                  <p className="text-[11px] text-amber-700 mt-0.5">
                    Unsaved edits will be saved to Postgres before deploying.
                  </p>
                )}
              </div>
            </div>
          </div>

          {saveError && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 space-y-2 text-[12px] text-red-800">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                <span>{saveError.message}</span>
              </div>
              {saveError.isDuplicateName && (
                <div className="flex flex-wrap items-center gap-2 pl-6">
                  <label htmlFor="deploy-inline-theme-name" className="text-[11px] font-semibold text-red-900">
                    New Theme Name:
                  </label>
                  <input
                    id="deploy-inline-theme-name"
                    type="text"
                    value={inlineThemeName}
                    onChange={(e) => setInlineThemeName(e.target.value)}
                    placeholder="Enter unique theme name..."
                    className="flex-1 min-w-[200px] rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[12px] text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {!apiOnline && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[12px] text-amber-900">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Backend API is offline (local preview mode). Start the server or open your deployed VPS URL to sync GHL locations, persist themes to Postgres, and deploy{' '}
              <code className="font-mono">/scripts/{agencySlug}.js</code>.
            </span>
          </div>
        )}

        {apiOnline && showUnsavedAgencyWarning && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2.5 text-[12px] text-amber-950">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                You have unsaved edits in your <strong>Agency &amp; Login</strong> draft. Save your Agency &amp; Login draft first to include those changes in the deployed agency script.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setWorkspaceMode('agency');
                onClose();
              }}
              className="rounded-lg border border-amber-300 bg-white hover:bg-amber-100/70 px-2.5 py-1 text-[11px] font-semibold text-amber-900 shrink-0 cursor-pointer"
            >
              Open Agency &amp; Login
            </button>
          </div>
        )}

        {/* 3. Target Selection Controls */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="w-full sm:w-72">
              <SegmentedControl<DeploySelectionMode>
                ariaLabel="Deploy selection mode"
                size="sm"
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'single', label: 'Single Location' },
                  { value: 'multiple', label: 'Multiple Locations' },
                ]}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!apiOnline || syncing}
                onClick={() => void handleSyncLocations()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing...' : 'Sync from GHL'}
              </button>

              <button
                type="button"
                disabled={!apiOnline}
                onClick={() => {
                  setShowAddLocation((v) => !v);
                  setManualError(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-700 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Location ID
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              {mode === 'single'
                ? 'Strictly additive: assigns the selected location without unassigning other locations already using this theme.'
                : 'Check locations to assign this theme. Unchecking an assigned location queues a clean reset to Default GHL.'}
            </span>
            {lastSyncedAt && (
              <span className="shrink-0">Last synced {formatTimestamp(lastSyncedAt)}</span>
            )}
          </div>

          {syncError && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11.5px] text-amber-900">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold">{syncError.message}</div>
                {syncError.isAuthOrConfig && (
                  <div className="text-amber-800">
                    Verify <code className="font-mono">GHL_PRIVATE_TOKEN</code>,{' '}
                    <code className="font-mono">GHL_COMPANY_ID</code>, and the{' '}
                    <code className="font-mono">locations.readonly</code> scope on the server, or use{' '}
                    <strong>+ Add Location ID</strong> below.
                  </div>
                )}
              </div>
            </div>
          )}

          {!syncError && apiOnline && !ghlConfigured && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11.5px] text-slate-600">
              <span>
                GHL Private Integration Token is not configured on the server. Add sub-accounts manually via{' '}
                <strong>+ Add Location ID</strong> or configure <code className="font-mono">GHL_PRIVATE_TOKEN</code>.
              </span>
            </div>
          )}

          {showAddLocation && (
            <form
              onSubmit={(e) => void handleAddManualLocation(e)}
              className="rounded-xl border border-blue-200 bg-blue-50/40 p-3 space-y-2"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={manualLocInput}
                  onChange={(e) => {
                    setManualLocInput(e.target.value);
                    setManualError(null);
                  }}
                  placeholder="Location ID or /v2/location/... URL"
                  aria-label="Manual Location ID"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-mono text-slate-900 focus:border-blue-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={manualLocLabel}
                  onChange={(e) => setManualLocLabel(e.target.value)}
                  placeholder="Sub-account label (optional)"
                  aria-label="Manual Location Label"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
              {manualError && (
                <div className="text-[11.5px] text-red-700">{manualError}</div>
              )}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddLocation(false);
                    setManualError(null);
                  }}
                  className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1 text-[11.5px] font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingManual}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 px-3 py-1 text-[11.5px] font-semibold text-white cursor-pointer"
                >
                  {addingManual ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Plus className="h-3 w-3" />
                  )}
                  Save Location
                </button>
              </div>
            </form>
          )}

          {/* Search & Batch Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search sub-account name, Location ID, or assigned theme..."
                aria-label="Search locations"
                className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-[12px] text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>

            {mode === 'multiple' && mergedLocations.length > 0 && (
              <div className="flex items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setCheckedLocationIds((prev) => {
                      const next = new Set(prev);
                      for (const loc of filteredLocations) {
                        next.add(loc.locationId);
                      }
                      return next;
                    });
                    setExplicitResetLocationIds((prev) => {
                      const next = new Set(prev);
                      for (const loc of filteredLocations) {
                        next.delete(loc.locationId);
                      }
                      return next;
                    });
                  }}
                  className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2 py-1 font-semibold text-slate-700 cursor-pointer"
                >
                  Check visible
                </button>
                <button
                  type="button"
                  onClick={() => setCheckedLocationIds(new Set())}
                  className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-2 py-1 font-semibold text-slate-600 cursor-pointer"
                >
                  Uncheck all
                </button>
              </div>
            )}
          </div>

          {/* 4. Location List */}
          {mergedLocations.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 py-8 px-4 text-center">
              <p className="text-[13px] font-semibold text-slate-700">
                No sub-accounts loaded yet
              </p>
              <p className="text-[11.5px] text-slate-500 mt-1">
                Click <strong>Sync from GHL</strong> to pull your agency sub-accounts or use{' '}
                <strong>+ Add Location ID</strong> to add one manually.
              </p>
            </div>
          ) : filteredLocations.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 py-6 px-4 text-center text-[12px] text-slate-600">
              No locations match &ldquo;{searchQuery}&rdquo;.{' '}
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 max-h-64 overflow-y-auto adios-scroll">
              {filteredLocations.map((loc) => {
                const isExplicitReset = explicitResetLocationIds.has(loc.locationId);
                const isSelected =
                  mode === 'single'
                    ? singleTargetLocationId === loc.locationId && !isExplicitReset
                    : checkedLocationIds.has(loc.locationId) && !isExplicitReset;

                const isCurrentTheme = loc.assignedThemeId === config.id;
                const pendingReset = unassignSet.has(loc.locationId);
                const pendingOverride = overrideMap.get(loc.locationId);
                const pendingNewAssign = newAssignSet.has(loc.locationId);

                return (
                  <div
                    key={loc.locationId}
                    className={`flex flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 transition-colors ${
                      pendingReset
                        ? 'bg-rose-50/50'
                        : pendingOverride
                          ? 'bg-amber-50/40'
                          : pendingNewAssign
                            ? 'bg-blue-50/40'
                            : isSelected
                              ? 'bg-emerald-50/30'
                              : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                      {mode === 'single' ? (
                        <input
                          type="radio"
                          name="deploy-single-location"
                          checked={isSelected}
                          onChange={() => handleSelectSingle(loc.locationId)}
                          className="h-4 w-4 accent-emerald-600 shrink-0 cursor-pointer"
                        />
                      ) : (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleMultiple(loc.locationId)}
                          className="h-4 w-4 rounded accent-emerald-600 shrink-0 cursor-pointer"
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[12.5px] font-semibold text-slate-900 truncate">
                            {loc.name}
                          </span>
                          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-mono text-slate-600">
                            {loc.locationId}
                          </code>
                          {!loc.isActive && (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                              Inactive
                            </span>
                          )}
                          {loc.isOrphanedAssignment && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              Assigned ID
                            </span>
                          )}
                        </div>
                      </div>
                    </label>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {/* Current assignment badge */}
                      {isCurrentTheme ? (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-800">
                          Current
                        </span>
                      ) : loc.assignedThemeId ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-700">
                          Using: {loc.assignedThemeName || loc.assignedThemeId}
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100/80 px-2 py-0.5 text-[10.5px] font-medium text-slate-500">
                          Default GHL
                        </span>
                      )}

                      {/* Pending delta pill */}
                      {pendingReset ? (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10.5px] font-semibold text-rose-800">
                          Will reset to Default GHL
                        </span>
                      ) : pendingOverride ? (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800">
                          Overrides {pendingOverride.previousThemeName} → {activeThemeLabel}
                        </span>
                      ) : pendingNewAssign ? (
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10.5px] font-semibold text-blue-800">
                          Will assign {activeThemeLabel}
                        </span>
                      ) : null}

                      {/* Per-row Reset toggle */}
                      {loc.assignedThemeId !== null && (
                        <button
                          type="button"
                          onClick={() => handleToggleExplicitReset(loc)}
                          title={
                            isExplicitReset
                              ? 'Cancel reset to Default GHL'
                              : 'Queue reset to Default GHL'
                          }
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition-colors cursor-pointer ${
                            isExplicitReset
                              ? 'border-rose-300 bg-rose-100 text-rose-800 hover:bg-rose-200/70'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700'
                          }`}
                        >
                          {isExplicitReset ? (
                            <>
                              <Undo2 className="h-3 w-3" /> Undo Reset
                            </>
                          ) : (
                            <>
                              <RotateCcw className="h-3 w-3" /> Reset
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Deploy Error / Success Feedback */}
        {deployError && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[12px] text-red-800">
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            <span>{deployError}</span>
          </div>
        )}

        {deploySuccess && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[12px] text-emerald-950">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span className="truncate">
                Deployed live to <code className="font-mono">{deploySuccess.scriptUrl}</code>
                {deploySuccess.runtimeHash && (
                  <>
                    {' '}
                    · <code className="font-mono">#{deploySuccess.runtimeHash}</code>
                  </>
                )}{' '}
                · <strong>{deploySuccess.targetSummary}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => copyText('success-ghl-js', ghlJsSnippet, '1-Time GHL Loader')}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-white shrink-0 cursor-pointer"
            >
              {copiedKey === 'success-ghl-js' ? (
                <>
                  <Check className="h-3 w-3" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" /> Copy Loader
                </>
              )}
            </button>
          </div>
        )}

        {/* 5. Deploy Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
          <div className="text-[12px] font-medium text-slate-700 min-w-0">{footerSummary}</div>

          <div className="flex items-center gap-2.5 shrink-0">
            <SegmentedControl<'compact' | 'formatted'>
              ariaLabel="Compiled output format"
              size="sm"
              fullWidth={false}
              value={compact ? 'compact' : 'formatted'}
              onChange={(v) => setCompact(v === 'compact')}
              options={[
                { value: 'compact', label: 'Compact' },
                { value: 'formatted', label: 'Formatted' },
              ]}
            />

            <button
              type="button"
              disabled={!canDeploy}
              onClick={() => void handleDeploy()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 text-[12.5px] font-semibold text-white shadow-sm shadow-emerald-600/20 cursor-pointer"
            >
              {deploying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Deploying...
                </>
              ) : (
                <>
                  <Rocket className="h-4 w-4" />
                  Deploy to Live
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
