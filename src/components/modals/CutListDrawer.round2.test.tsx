// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { buildQuickStartProject, findQuickStart, type QuickStartId } from '../../quickstart/quickStartProjects';

const { useProjectStore } = await import('../../state/useProjectStore');
const { CutListDrawer } = await import('./CutListDrawer');
const { grantPlusForTests } = await import('../../plus/usePlusStore');
const { usePaywallStore } = await import('../../plus/usePaywallStore');
const { useShopPrefs } = await import('../../utils/shopPrefs');

let tick = 0;
const tap = (el: Element) => { const spy = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000 * ++tick); fireEvent.click(el); spy.mockRestore(); };

function seed(id: QuickStartId) {
  act(() => useProjectStore.getState().createProject('Seed', 'in'));
  const built = buildQuickStartProject(id, findQuickStart(id).defaults, 'Seed', 'in');
  act(() => useProjectStore.setState((st) => ({ projects: st.projects.map((p) => (p.id === st.activeProjectId ? { ...p, objects: built.objects, joints: built.joints } : p)) })));
}

afterEach(() => { cleanup(); grantPlusForTests(false); usePaywallStore.getState().close(); useShopPrefs.getState().setKerf(0.125); });

describe('Cut list drawer: round 2', () => {
  it('shows the hardware shopping list free, by store section, with a labeled hide button', () => {
    seed('base-cabinet');
    const r = render(<CutListDrawer isOpen onClose={() => {}} />);
    expect(r.queryByTestId('hardware-line')).toBeNull(); // collapsed until asked
    expect(r.getByTestId('hardware-subtotal').textContent).toMatch(/\d+ items.*\$/);
    tap(r.getByTestId('hardware-toggle'));
    expect(r.getByTestId('hardware-list').textContent).toContain('Cabinet hardware');
    expect(r.getAllByTestId('hardware-line').length).toBeGreaterThan(1);
    expect(r.getByTestId('cost-hardware').textContent).toContain('Hardware');
    tap(r.getByTestId('hardware-toggle'));
    expect(r.queryByTestId('hardware-line')).toBeNull();
    expect(r.getByTestId('hardware-toggle').textContent).toBe('Show items');
  });
  it('asks a free user to upgrade at Assembly guide and sheet layout, and shows neither', () => {
    seed('base-cabinet');
    const r = render(<CutListDrawer isOpen onClose={() => {}} />);
    expect(usePaywallStore.getState().open).toBe(false);
    tap(r.getByTestId('cut-tab-assembly'));
    expect(usePaywallStore.getState().open).toBe(true);
    expect(r.queryByTestId('assembly-view')).toBeNull();
    act(() => usePaywallStore.getState().close());
    tap(r.getByTestId('sheet-layout-toggle'));
    expect(usePaywallStore.getState().open).toBe(true);
    expect(r.queryByTestId('sheet-diagram')).toBeNull();
    expect(r.queryByTestId('kerf-choice')).toBeNull();
  });
  it('steps through the guide for Plus, with no dead buttons', () => {
    grantPlusForTests(true);
    seed('workbench');
    const r = render(<CutListDrawer isOpen onClose={() => {}} />);
    tap(r.getByTestId('cut-tab-assembly'));
    expect(r.getByTestId('assembly-title').textContent).toBe('Legs');
    expect(r.queryByTestId('assembly-prev')).toBeNull();
    expect(r.getByTestId('assembly-diagram')).toBeTruthy();
    expect(r.getAllByTestId('assembly-part').length).toBeGreaterThan(0);
    for (let i = 0; i < 3; i++) tap(r.getByTestId('assembly-next'));
    expect(r.getByTestId('assembly-title').textContent).toBe('Top');
    expect(r.queryByTestId('assembly-next')).toBeNull();
    expect(r.container.querySelector('button:disabled')).toBeNull();
    tap(r.getByTestId('cut-tab-list'));
    expect(r.getByTestId('hardware-list')).toBeTruthy();
    // Plus lapses while on the guide: it goes away.
    tap(r.getByTestId('cut-tab-assembly'));
    act(() => grantPlusForTests(false));
    expect(r.queryByTestId('assembly-view')).toBeNull();
  });
  it('shows waste, kerf and cut order with the sheet layout', () => {
    grantPlusForTests(true);
    seed('base-cabinet');
    const r = render(<CutListDrawer isOpen onClose={() => {}} />);
    tap(r.getByTestId('sheet-layout-toggle'));
    expect(r.getAllByTestId('sheet-diagram')[0].querySelector('figcaption')!.textContent).toMatch(/\d+% waste$/);
    tap(r.getAllByTestId('cut-order-toggle')[0]);
    expect(r.getByTestId('cut-order').textContent).toMatch(/Rip|Crosscut/);
    tap(r.getAllByTestId('kerf-choice')[1]);
    expect(r.getAllByTestId('kerf-choice')[1].getAttribute('aria-pressed')).toBe('true');
  });
});
