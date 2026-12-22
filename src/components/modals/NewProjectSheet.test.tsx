// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, within } from '@testing-library/react';

window.matchMedia ??= ((q: string) => ({
  matches: false,
  media: q,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  onchange: null,
  dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;

const { NewProjectSheet } = await import('./NewProjectSheet');
const { CutListDrawer } = await import('./CutListDrawer');
const { useProjectStore } = await import('../../state/useProjectStore');
const { usePaywallStore } = await import('../../plus/usePaywallStore');
const { grantPlusForTests } = await import('../../plus/usePlusStore');

afterEach(() => {
  cleanup();
  grantPlusForTests(false);
  usePaywallStore.setState({ open: false });
  act(() => {
    useProjectStore.getState().replaceAllProjects([useProjectStore.getState().projects[0]]);
  });
});

describe('NewProjectSheet Quick-Start Wizard', () => {
  it('shows all 8 quick-start options and a live shop summary by default', () => {
    const r = render(<NewProjectSheet open onClose={() => {}} />);
    expect(r.getByTestId('quickstart-grid')).toBeTruthy();
    expect(r.getByTestId('quickstart-option-workbench').getAttribute('aria-checked')).toBe('true');
    expect(r.getByTestId('quickstart-option-blank')).toBeTruthy();
    const summary = r.getByTestId('quickstart-summary');
    expect(summary.textContent).toContain('parts');
    expect(r.getByTestId('quickstart-summary-stock').textContent).toContain('2×4');
    expect(r.getByTestId('quickstart-summary-cost').textContent).toContain('Est. $');
  });

  it('updates live shop summary when options change and hides dimensions on Blank', () => {
    const r = render(<NewProjectSheet open onClose={() => {}} />);
    const initialSummary = r.getByTestId('quickstart-summary').textContent ?? '';
    fireEvent.click(r.getByTestId('quickstart-choice-lowerShelf-no'));
    const openBaseSummary = r.getByTestId('quickstart-summary').textContent ?? '';
    expect(openBaseSummary).not.toBe(initialSummary);

    // Switch to Raised Bed and step courses up
    fireEvent.click(r.getByTestId('quickstart-option-raised-bed'));
    expect(r.getByTestId('quickstart-val-tiers').textContent).toBe('2');
    fireEvent.click(r.getByLabelText('Increase 2×6 courses'));
    expect(r.getByTestId('quickstart-val-tiers').textContent).toBe('3');
    expect(r.getByTestId('quickstart-summary').textContent).toContain('16 parts');

    // Switch to Blank: progressive disclosure hides fields & summary
    fireEvent.click(r.getByTestId('quickstart-option-blank'));
    expect(r.queryByTestId('quickstart-fields')).toBeNull();
    expect(r.queryByTestId('quickstart-summary')).toBeNull();
  });

  it('creates a real multi-part project in the store when submitted', () => {
    const onClose = vi.fn();
    const onCreated = vi.fn();
    const r = render(<NewProjectSheet open onClose={onClose} onCreated={onCreated} />);

    fireEvent.click(r.getByTestId('quickstart-option-bookshelf'));
    fireEvent.change(r.getByTestId('new-project-name'), { target: { value: 'Office Bookcase' } });
    fireEvent.click(r.getByTestId('new-project-unit-cm'));
    fireEvent.click(r.getByTestId('new-project-create'));

    expect(onCreated).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);

    const st = useProjectStore.getState();
    const created = st.projects.find((p) => p.id === st.activeProjectId)!;
    expect(created.name).toBe('Office Bookcase');
    expect(created.unit).toBe('cm');
    expect(created.objects.length).toBeGreaterThan(5);
    expect((created.joints ?? []).length).toBeGreaterThan(0);
  });

  it('respects the 3-project free limit and opens the paywall on a 4th quick-start project', () => {
    act(() => {
      while (useProjectStore.getState().projects.length < 3) {
        useProjectStore.getState().createProject('P' + useProjectStore.getState().projects.length, 'in');
      }
    });
    const onClose = vi.fn();
    const r = render(<NewProjectSheet open onClose={onClose} />);
    fireEvent.click(r.getByTestId('new-project-create'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(usePaywallStore.getState().open).toBe(true);
    expect(usePaywallStore.getState().reason).toBe('fourth_project');
    expect(useProjectStore.getState().projects.length).toBe(3);
  });
});

describe('CutListDrawer Plans PDF button', () => {
  it('shows Plans PDF when parts exist and gates it with Workbench Plus', () => {
    const r = render(<CutListDrawer isOpen onClose={() => {}} />);
    const btn = r.getByTestId('cut-export-plans');
    expect(within(btn).getByText('Plans PDF')).toBeTruthy();

    fireEvent.click(btn);
    expect(usePaywallStore.getState().open).toBe(true);
    expect(usePaywallStore.getState().reason).toBe('cut_list_export');
  });

  it('hides Plans PDF when the project has no parts (no disabled ghost button)', () => {
    act(() => {
      const st = useProjectStore.getState();
      useProjectStore.setState({
        projects: st.projects.map((p) => (p.id === st.activeProjectId ? { ...p, objects: [] } : p)),
      });
    });
    const r = render(<CutListDrawer isOpen onClose={() => {}} />);
    expect(r.queryByTestId('cut-export-plans')).toBeNull();
  });
});
