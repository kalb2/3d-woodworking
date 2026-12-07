import { useProjectStore } from '../state/useProjectStore';
import { canCreateAnotherProject } from './entitlements';
import { usePaywallStore } from './usePaywallStore';
import { workbenchPlusActive } from './usePlusStore';

export function hasProjectSlot(): boolean {
  const count = useProjectStore.getState().projects.length;
  return canCreateAnotherProject(count, workbenchPlusActive());
}

export function requireProjectSlot(): boolean {
  if (hasProjectSlot()) return true;
  usePaywallStore.getState().show('fourth_project');
  return false;
}

/** Run `action` when another project is allowed; otherwise show the Plus paywall. */
export function withProjectSlot(action: () => void): void {
  if (!requireProjectSlot()) return;
  action();
}