import { create } from 'zustand';

export type PaywallReason =
  | 'fourth_project'
  | 'cut_list_export'
  | 'cloud_sync'
  | 'describe_limit'
  | 'upgrade';

interface PaywallState {
  open: boolean;
  reason: PaywallReason;
  show: (reason: PaywallReason) => void;
  close: () => void;
}

export const usePaywallStore = create<PaywallState>((set) => ({
  open: false,
  reason: 'upgrade',
  show: (reason) => set({ open: true, reason }),
  close: () => set({ open: false }),
}));