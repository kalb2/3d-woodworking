// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';

window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;

// The 3D canvas is not needed for the Home view.
vi.mock('../viewport/FurnitureCanvas', () => ({ FurnitureCanvas: () => null }));

const { App } = await import('../../App');
const { useProjectStore } = await import('../../state/useProjectStore');
const { useAppStore } = await import('../../state/useAppStore');
const { usePaywallStore } = await import('../../plus/usePaywallStore');
const { grantPlusForTests } = await import('../../plus/usePlusStore');
const { usePlusNotice } = await import('../../plus/usePlusNotice');
const { PROJECT_TEMPLATES } = await import('../../catalog/templates');

afterEach(() => {
  cleanup();
  grantPlusForTests(false);
  usePaywallStore.setState({ open: false });
  usePlusNotice.getState().clear();
  act(() => useAppStore.getState().setView('home'));
});

function fillToLimit() {
  act(() => {
    useAppStore.getState().setView('home');
    while (useProjectStore.getState().projects.length < 3) useProjectStore.getState().createProject('P' + useProjectStore.getState().projects.length, 'in');
  });
  expect(useProjectStore.getState().projects.length).toBeGreaterThanOrEqual(3);
}

describe('Paywall on the Home screen', () => {
  it('the 4th New Project shows the paywall on Home and closes the New project sheet', async () => {
    fillToLimit();
    const r = render(<App />);
    fireEvent.click(r.getByTestId('home-fab-create'));
    expect(r.getByTestId('new-project-sheet')).toBeTruthy();
    fireEvent.click(r.getByTestId('new-project-create'));
    expect(r.getByTestId('paywall-sheet')).toBeTruthy();
    expect(r.queryByTestId('new-project-sheet')).toBeNull();
  });

  it('Profile "View Plus plans" shows the paywall on Home, with or without an account', () => {
    act(() => useAppStore.getState().setHomeTab('profile'));
    const r = render(<App />);
    expect(r.getByTestId('profile-plus')).toBeTruthy();
    expect(r.getByTestId('profile-restore-purchases')).toBeTruthy();
    fireEvent.click(r.getByTestId('profile-upgrade-plus'));
    expect(r.getByTestId('paywall-sheet')).toBeTruthy();
  });

  it('a template at the limit shows the paywall and closes the preview', () => {
    fillToLimit();
    act(() => useAppStore.getState().setHomeTab('templates'));
    const r = render(<App />);
    const template = PROJECT_TEMPLATES[0];
    // From the preview sheet: the preview closes so the paywall is not stacked under it.
    fireEvent.click(r.getByTestId('template-preview-' + template.id));
    fireEvent.click(r.getByTestId('template-preview-start'));
    expect(r.getByTestId('paywall-sheet')).toBeTruthy();
    expect(r.queryByTestId('template-preview')).toBeNull();
    // From the card's Start button.
    act(() => usePaywallStore.getState().close());
    fireEvent.click(r.getByTestId('template-start-' + template.id));
    expect(r.getByTestId('paywall-sheet')).toBeTruthy();
  });

  it('closing the paywall leaves nothing pending: opening a project afterwards shows no paywall', () => {
    fillToLimit();
    const r = render(<App />);
    act(() => usePaywallStore.getState().show('fourth_project'));
    expect(r.getByTestId('paywall-sheet')).toBeTruthy();
    act(() => usePaywallStore.getState().close());
    expect(r.queryByTestId('paywall-sheet')).toBeNull();
    act(() => useAppStore.getState().setView('editor'));
    expect(r.queryByTestId('paywall-sheet')).toBeNull();
  });

  it('there is only one paywall in the page whichever view is showing', () => {
    const r = render(<App />);
    act(() => usePaywallStore.getState().show('upgrade'));
    expect(r.getAllByTestId('paywall-sheet')).toHaveLength(1);
    act(() => useAppStore.getState().setView('editor'));
    expect(r.getAllByTestId('paywall-sheet')).toHaveLength(1);
  });
});
