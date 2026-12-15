import { create } from 'zustand';

interface PlusNoticeState {
  message: string | null;
  show: (message: string) => void;
  clear: () => void;
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** One short confirmation (for example "Plus restored"), shown above whatever screen is open. */
export const usePlusNotice = create<PlusNoticeState>((set) => ({
  message: null,
  show: (message) => {
    if (timer) clearTimeout(timer);
    set({ message });
    timer = setTimeout(() => set({ message: null }), 3000);
  },
  clear: () => {
    if (timer) clearTimeout(timer);
    set({ message: null });
  },
}));
