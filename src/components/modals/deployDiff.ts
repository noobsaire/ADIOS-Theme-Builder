export type DeploySelectionMode = 'single' | 'multiple';

export interface LocationAssignmentSummary {
  locationId: string;
  name: string;
  assignedThemeId: string | null;
  assignedThemeName: string | null;
}

export interface LocationOverrideEntry {
  locationId: string;
  locationName: string;
  previousThemeId: string;
  previousThemeName: string;
}

export interface LocationDeployDiff {
  assignLocationIds: string[];
  unassignLocationIds: string[];
  overrides: LocationOverrideEntry[];
  newAssignments: string[];
  resets: string[];
  hasAssignmentChanges: boolean;
}

export function computeLocationDeployDiff(params: {
  mode: DeploySelectionMode;
  activeThemeId: string;
  locations: LocationAssignmentSummary[];
  /** In 'single' mode: the single selected locationId (or null). */
  singleTargetLocationId: string | null;
  /** In 'multiple' mode: the full set of checked locationIds. */
  checkedLocationIds: Iterable<string>;
  /** Optional explicit per-row Reset toggles (works in both modes). */
  explicitResetLocationIds?: Iterable<string>;
}): LocationDeployDiff {
  const {
    mode,
    activeThemeId,
    locations,
    singleTargetLocationId,
    checkedLocationIds,
    explicitResetLocationIds,
  } = params;

  const byId = new Map<string, LocationAssignmentSummary>();
  const currentlyOnActive = new Set<string>();
  for (const loc of locations) {
    byId.set(loc.locationId, loc);
    if (loc.assignedThemeId === activeThemeId) {
      currentlyOnActive.add(loc.locationId);
    }
  }

  const explicitResets = new Set<string>();
  if (explicitResetLocationIds) {
    for (const rawId of explicitResetLocationIds) {
      if (rawId) explicitResets.add(rawId);
    }
  }

  const assignLocationIds: string[] = [];
  const assignSet = new Set<string>();
  const unassignLocationIds: string[] = [];
  const unassignSet = new Set<string>();
  const overrides: LocationOverrideEntry[] = [];
  const newAssignments: string[] = [];

  const queueAssign = (locationId: string) => {
    if (!locationId || assignSet.has(locationId)) return;
    assignSet.add(locationId);
    assignLocationIds.push(locationId);

    const loc = byId.get(locationId);
    const prevId = loc?.assignedThemeId ?? null;
    if (prevId !== null && prevId !== activeThemeId) {
      overrides.push({
        locationId,
        locationName: loc?.name ?? locationId,
        previousThemeId: prevId,
        previousThemeName: loc?.assignedThemeName ?? prevId,
      });
    } else {
      newAssignments.push(locationId);
    }
  };

  const queueUnassign = (locationId: string) => {
    if (!locationId || unassignSet.has(locationId)) return;
    unassignSet.add(locationId);
    unassignLocationIds.push(locationId);
  };

  if (mode === 'single') {
    if (singleTargetLocationId && !explicitResets.has(singleTargetLocationId)) {
      const currentAssigned = byId.get(singleTargetLocationId)?.assignedThemeId ?? null;
      if (currentAssigned !== activeThemeId) {
        queueAssign(singleTargetLocationId);
      }
    }

    for (const id of explicitResets) {
      const loc = byId.get(id);
      if (loc && loc.assignedThemeId !== null) {
        queueUnassign(id);
      }
    }
  } else {
    const checked = new Set<string>();
    for (const id of checkedLocationIds) {
      if (id && !explicitResets.has(id)) {
        checked.add(id);
      }
    }

    for (const id of checked) {
      if (!currentlyOnActive.has(id)) {
        queueAssign(id);
      }
    }

    for (const id of currentlyOnActive) {
      if (!checked.has(id)) {
        queueUnassign(id);
      }
    }

    for (const id of explicitResets) {
      const loc = byId.get(id);
      if (loc && loc.assignedThemeId !== null) {
        queueUnassign(id);
      }
    }
  }

  const resets = [...unassignLocationIds];
  return {
    assignLocationIds,
    unassignLocationIds,
    overrides,
    newAssignments,
    resets,
    hasAssignmentChanges: assignLocationIds.length > 0 || unassignLocationIds.length > 0,
  };
}

export interface DeployReadinessParams {
  apiOnline: boolean;
  deploying: boolean;
  hasAssignmentChanges: boolean;
  isDirty: boolean;
  activeHasLiveLocations: boolean;
  hasSavedThemeUnpublishedEdits: boolean;
  agencyDirty: boolean;
  agencyUnpublished: boolean;
  hasInitialDeployment: boolean;
}

export interface DeployReadiness {
  hasUnpublishedThemeEdits: boolean;
  canDeploy: boolean;
  showUnsavedAgencyWarning: boolean;
}

export function computeDeployReadiness(params: DeployReadinessParams): DeployReadiness {
  // Unsaved local Agency & Login edits (`agencyDirty`) are never saved by Sub-Account deploy,
  // so only persisted server-side edits (`agencyUnpublished` / saved theme edits) enable deploy.
  const hasUnpublishedThemeEdits =
    (params.isDirty && params.activeHasLiveLocations) ||
    params.hasSavedThemeUnpublishedEdits ||
    params.agencyUnpublished;
  const canDeploy =
    params.apiOnline &&
    !params.deploying &&
    (params.hasAssignmentChanges || hasUnpublishedThemeEdits || !params.hasInitialDeployment);

  return {
    hasUnpublishedThemeEdits,
    canDeploy,
    showUnsavedAgencyWarning: params.agencyDirty,
  };
}
