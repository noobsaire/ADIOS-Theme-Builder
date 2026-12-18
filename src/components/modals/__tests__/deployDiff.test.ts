import { describe, expect, it } from 'vitest';
import {
  computeDeployReadiness,
  computeLocationDeployDiff,
  type LocationAssignmentSummary,
} from '../DeployModal';

const BASE_LOCATIONS: LocationAssignmentSummary[] = [
  {
    locationId: 'LOC_1',
    name: 'Apex Dental',
    assignedThemeId: 'thm-a',
    assignedThemeName: 'Theme A',
  },
  {
    locationId: 'LOC_2',
    name: 'Bright MedSpa',
    assignedThemeId: 'thm-a',
    assignedThemeName: 'Theme A',
  },
  {
    locationId: 'LOC_3',
    name: 'Summit Fitness',
    assignedThemeId: 'thm-b',
    assignedThemeName: 'Theme B',
  },
  {
    locationId: 'LOC_4',
    name: 'Unassigned Clinic',
    assignedThemeId: null,
    assignedThemeName: null,
  },
];

describe('computeLocationDeployDiff', () => {
  describe('single mode (strictly additive)', () => {
    it('assigns and records override for LOC_3 without unassigning LOC_1 or LOC_2', () => {
      const diff = computeLocationDeployDiff({
        mode: 'single',
        activeThemeId: 'thm-a',
        locations: BASE_LOCATIONS,
        singleTargetLocationId: 'LOC_3',
        checkedLocationIds: ['LOC_1', 'LOC_2'],
      });

      expect(diff.assignLocationIds).toEqual(['LOC_3']);
      expect(diff.unassignLocationIds).toEqual([]);
      expect(diff.resets).toEqual([]);
      expect(diff.newAssignments).toEqual([]);
      expect(diff.overrides).toEqual([
        {
          locationId: 'LOC_3',
          locationName: 'Summit Fitness',
          previousThemeId: 'thm-b',
          previousThemeName: 'Theme B',
        },
      ]);
      expect(diff.hasAssignmentChanges).toBe(true);
    });

    it('records a clean new assignment when selecting unassigned LOC_4', () => {
      const diff = computeLocationDeployDiff({
        mode: 'single',
        activeThemeId: 'thm-a',
        locations: BASE_LOCATIONS,
        singleTargetLocationId: 'LOC_4',
        checkedLocationIds: ['LOC_1', 'LOC_2'],
      });

      expect(diff.assignLocationIds).toEqual(['LOC_4']);
      expect(diff.newAssignments).toEqual(['LOC_4']);
      expect(diff.overrides).toEqual([]);
      expect(diff.unassignLocationIds).toEqual([]);
      expect(diff.hasAssignmentChanges).toBe(true);
    });

    it('queues explicit reset for LOC_1 while preserving LOC_2', () => {
      const diff = computeLocationDeployDiff({
        mode: 'single',
        activeThemeId: 'thm-a',
        locations: BASE_LOCATIONS,
        singleTargetLocationId: null,
        checkedLocationIds: [],
        explicitResetLocationIds: ['LOC_1'],
      });

      expect(diff.assignLocationIds).toEqual([]);
      expect(diff.unassignLocationIds).toEqual(['LOC_1']);
      expect(diff.resets).toEqual(['LOC_1']);
      expect(diff.hasAssignmentChanges).toBe(true);
    });

    it('produces no assignment changes when selecting a location already on the active theme', () => {
      const diff = computeLocationDeployDiff({
        mode: 'single',
        activeThemeId: 'thm-a',
        locations: BASE_LOCATIONS,
        singleTargetLocationId: 'LOC_1',
        checkedLocationIds: [],
      });

      expect(diff.assignLocationIds).toEqual([]);
      expect(diff.unassignLocationIds).toEqual([]);
      expect(diff.overrides).toEqual([]);
      expect(diff.newAssignments).toEqual([]);
      expect(diff.hasAssignmentChanges).toBe(false);
    });

    it('prefers explicit reset if the same location is both selected and explicitly reset', () => {
      const diff = computeLocationDeployDiff({
        mode: 'single',
        activeThemeId: 'thm-a',
        locations: BASE_LOCATIONS,
        singleTargetLocationId: 'LOC_1',
        checkedLocationIds: [],
        explicitResetLocationIds: ['LOC_1'],
      });

      expect(diff.assignLocationIds).toEqual([]);
      expect(diff.unassignLocationIds).toEqual(['LOC_1']);
      expect(diff.hasAssignmentChanges).toBe(true);
    });
  });

  describe('multiple mode (checkboxes)', () => {
    it('returns no changes when checked set equals currently assigned locations', () => {
      const diff = computeLocationDeployDiff({
        mode: 'multiple',
        activeThemeId: 'thm-a',
        locations: BASE_LOCATIONS,
        singleTargetLocationId: null,
        checkedLocationIds: ['LOC_1', 'LOC_2'],
      });

      expect(diff.assignLocationIds).toEqual([]);
      expect(diff.unassignLocationIds).toEqual([]);
      expect(diff.overrides).toEqual([]);
      expect(diff.newAssignments).toEqual([]);
      expect(diff.hasAssignmentChanges).toBe(false);
    });

    it('computes assign, override, and unassign when unchecking LOC_2 and checking LOC_3', () => {
      const diff = computeLocationDeployDiff({
        mode: 'multiple',
        activeThemeId: 'thm-a',
        locations: BASE_LOCATIONS,
        singleTargetLocationId: null,
        checkedLocationIds: ['LOC_1', 'LOC_3'],
      });

      expect(diff.assignLocationIds).toEqual(['LOC_3']);
      expect(diff.unassignLocationIds).toEqual(['LOC_2']);
      expect(diff.resets).toEqual(['LOC_2']);
      expect(diff.newAssignments).toEqual([]);
      expect(diff.overrides).toEqual([
        {
          locationId: 'LOC_3',
          locationName: 'Summit Fitness',
          previousThemeId: 'thm-b',
          previousThemeName: 'Theme B',
        },
      ]);
      expect(diff.hasAssignmentChanges).toBe(true);
    });

    it('allows unchecking all locations as a valid 0-theme reset deploy', () => {
      const diff = computeLocationDeployDiff({
        mode: 'multiple',
        activeThemeId: 'thm-a',
        locations: BASE_LOCATIONS,
        singleTargetLocationId: null,
        checkedLocationIds: [],
      });

      expect(diff.assignLocationIds).toEqual([]);
      expect(diff.unassignLocationIds).toEqual(['LOC_1', 'LOC_2']);
      expect(diff.resets).toEqual(['LOC_1', 'LOC_2']);
      expect(diff.hasAssignmentChanges).toBe(true);
    });

    it('queues explicit reset on another theme location (LOC_3) without duplicates', () => {
      const diff = computeLocationDeployDiff({
        mode: 'multiple',
        activeThemeId: 'thm-a',
        locations: BASE_LOCATIONS,
        singleTargetLocationId: null,
        checkedLocationIds: ['LOC_1', 'LOC_2', 'LOC_3'],
        explicitResetLocationIds: ['LOC_3'],
      });

      expect(diff.assignLocationIds).toEqual([]);
      expect(diff.unassignLocationIds).toEqual(['LOC_3']);
      expect(diff.resets).toEqual(['LOC_3']);
      expect(diff.overrides).toEqual([]);
      expect(diff.hasAssignmentChanges).toBe(true);
    });

    it('ignores explicit reset on an already unassigned location', () => {
      const diff = computeLocationDeployDiff({
        mode: 'multiple',
        activeThemeId: 'thm-a',
        locations: BASE_LOCATIONS,
        singleTargetLocationId: null,
        checkedLocationIds: ['LOC_1', 'LOC_2'],
        explicitResetLocationIds: ['LOC_4'],
      });

      expect(diff.assignLocationIds).toEqual([]);
      expect(diff.unassignLocationIds).toEqual([]);
      expect(diff.hasAssignmentChanges).toBe(false);
    });
  });
});

describe('computeDeployReadiness', () => {
  it('excludes unsaved agencyDirty drafts from hasUnpublishedThemeEdits and canDeploy while surfacing warning', () => {
    const readiness = computeDeployReadiness({
      apiOnline: true,
      deploying: false,
      hasAssignmentChanges: false,
      isDirty: false,
      activeHasLiveLocations: false,
      hasSavedThemeUnpublishedEdits: false,
      agencyDirty: true,
      agencyUnpublished: false,
      hasInitialDeployment: true,
    });

    expect(readiness.hasUnpublishedThemeEdits).toBe(false);
    expect(readiness.canDeploy).toBe(false);
    expect(readiness.showUnsavedAgencyWarning).toBe(true);
  });

  it('allows deploy when a saved Agency & Login draft is unpublished on the server', () => {
    const readiness = computeDeployReadiness({
      apiOnline: true,
      deploying: false,
      hasAssignmentChanges: false,
      isDirty: false,
      activeHasLiveLocations: false,
      hasSavedThemeUnpublishedEdits: false,
      agencyDirty: false,
      agencyUnpublished: true,
      hasInitialDeployment: true,
    });

    expect(readiness.hasUnpublishedThemeEdits).toBe(true);
    expect(readiness.canDeploy).toBe(true);
    expect(readiness.showUnsavedAgencyWarning).toBe(false);
  });

  it('allows deploy when active theme has dirty edits on live locations or pending assignment changes', () => {
    const dirtyLive = computeDeployReadiness({
      apiOnline: true,
      deploying: false,
      hasAssignmentChanges: false,
      isDirty: true,
      activeHasLiveLocations: true,
      hasSavedThemeUnpublishedEdits: false,
      agencyDirty: false,
      agencyUnpublished: false,
      hasInitialDeployment: true,
    });
    expect(dirtyLive.hasUnpublishedThemeEdits).toBe(true);
    expect(dirtyLive.canDeploy).toBe(true);

    const offline = computeDeployReadiness({
      apiOnline: false,
      deploying: false,
      hasAssignmentChanges: true,
      isDirty: false,
      activeHasLiveLocations: false,
      hasSavedThemeUnpublishedEdits: false,
      agencyDirty: false,
      agencyUnpublished: false,
      hasInitialDeployment: true,
    });
    expect(offline.canDeploy).toBe(false);
  });
});
