// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';

const { useProjectStore } = await import('../../state/useProjectStore');
const { GroupBar } = await import('./GroupBar');
const { usePaywallStore } = await import('../../plus/usePaywallStore');
const { useSelectTip } = await import('../../utils/longPress');

afterEach(() => { cleanup(); usePaywallStore.setState({ open: false }); });

describe('long-press tip and the paywall', () => {
  it('the tip is hidden while the paywall is open and comes back after it closes', () => {
    localStorage.clear();
    useSelectTip.setState({ seen: false });
    const s = () => useProjectStore.getState();
    s().createProject('Tip', 'in');
    s().addObject('board');
    const id = s().projects.find((p) => p.id === s().activeProjectId)!.objects.slice(-1)[0].id;
    act(() => s().selectObject(id));
    const r = render(<GroupBar />);
    expect(r.getByTestId('select-tip')).toBeTruthy();
    act(() => usePaywallStore.getState().show('upgrade'));
    expect(r.queryByTestId('select-tip')).toBeNull();
    act(() => usePaywallStore.getState().close());
    expect(r.getByTestId('select-tip')).toBeTruthy();
  });
});
