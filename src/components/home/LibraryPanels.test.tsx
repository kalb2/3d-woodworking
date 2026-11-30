// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { CommunityPanel } from './LibraryPanels';

vi.mock('../../sync/communityClient', () => ({
  fetchCommunityFeed: vi.fn(async () => ({ plans: [] })),
  fetchMyCommunityPlans: vi.fn(async () => ({ plans: [] })),
  fetchCommunityPlan: vi.fn(),
  deleteCommunityPlan: vi.fn(),
  reportCommunityPlan: vi.fn(),
  blockCommunityCreator: vi.fn(),
}));

afterEach(cleanup);

describe('CommunityPanel', () => {
  it('keeps paste import behind a secondary disclosure', async () => {
    const r = render(
      <CommunityPanel
        token={null}
        signedIn={false}
        syncAvailable
        refreshKey={0}
        onOpenPlan={() => {}}
        onPreviewPlan={() => {}}
        onImportPayload={() => null}
        onToast={() => {}}
      />,
    );
    expect(r.queryByTestId('community-paste-input')).toBeNull();
    fireEvent.click(r.getByTestId('community-import-toggle'));
    await waitFor(() => {
      expect(r.getByTestId('community-paste-input')).toBeTruthy();
    });
  });
});