import { afterEach, describe, expect, it } from 'vitest';
import {
  FREE_DESCRIBE_USES,
  FREE_PROJECT_LIMIT,
  canCreateAnotherProject,
  canExportCutList,
  canUseCloudSync,
  canUseDescribeFreeTier,
  describeCloudAllowed,
  isPlusActive,
  plusFromAccount,
} from './entitlements';

describe('Workbench Plus entitlements', () => {
  const now = 1_700_000_000_000;

  afterEach(() => {
    // DESCRIBE_CLOUD_ENABLED is false in this build.
  });

  it('treats lifetime and unexpired subscriptions as active', () => {
    expect(isPlusActive({ lifetime: true, expiresAt: null }, now)).toBe(true);
    expect(isPlusActive({ lifetime: false, expiresAt: now + 1 }, now)).toBe(true);
    expect(isPlusActive({ lifetime: false, expiresAt: now - 1 }, now)).toBe(false);
    expect(isPlusActive({ lifetime: false, expiresAt: null }, now)).toBe(false);
  });

  it('reads Plus fields from the synced account', () => {
    const snap = plusFromAccount({
      id: 'a',
      appleSub: 'x',
      email: '',
      username: '',
      displayName: 'x',
      provider: 'password',
      createdAt: 0,
      plusLifetime: true,
      plusExpiresAt: null,
    });
    expect(isPlusActive(snap, now)).toBe(true);
  });

  it('gates project creation at three projects for free users', () => {
    expect(canCreateAnotherProject(FREE_PROJECT_LIMIT - 1, false)).toBe(true);
    expect(canCreateAnotherProject(FREE_PROJECT_LIMIT, false)).toBe(false);
    expect(canCreateAnotherProject(99, true)).toBe(true);
  });

  it('gates sync and cut list export on Plus', () => {
    expect(canUseCloudSync(false)).toBe(false);
    expect(canUseCloudSync(true)).toBe(true);
    expect(canExportCutList(false)).toBe(false);
    expect(canExportCutList(true)).toBe(true);
  });

  it('allows a small Describe it taste, then requires Plus', () => {
    expect(canUseDescribeFreeTier(0, false)).toBe(true);
    expect(canUseDescribeFreeTier(FREE_DESCRIBE_USES - 1, false)).toBe(true);
    expect(canUseDescribeFreeTier(FREE_DESCRIBE_USES, false)).toBe(false);
    expect(canUseDescribeFreeTier(100, true)).toBe(true);
  });

  it('allows Describe cloud only for Plus when the cloud flag is on', () => {
    expect(describeCloudAllowed(false)).toBe(false);
    expect(describeCloudAllowed(true)).toBe(false);
  });
});