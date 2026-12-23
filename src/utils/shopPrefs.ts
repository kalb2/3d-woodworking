import { create } from 'zustand';

/** Common table and track saw blades: full kerf and thin kerf. */
export const KERF_CHOICES = [
  { value: 0.125, label: '1/8"' },
  { value: 0.09375, label: '3/32"' },
] as const;

const KEY = 'wb-saw-kerf';
const valid = (n: number) => (KERF_CHOICES.some((c) => c.value === n) ? n : 0.125);

function load(): number {
  try { return valid(Number(localStorage.getItem(KEY))); } catch { return 0.125; }
}

/** This device's saw. Cut list, cost, quick-start and Plans PDF all read it, so they agree. */
export const useShopPrefs = create<{ kerf: number; setKerf: (kerf: number) => void }>((set) => ({
  kerf: load(),
  setKerf: (kerf) => {
    const next = valid(kerf);
    try { localStorage.setItem(KEY, String(next)); } catch { /* private mode: keep for this session */ }
    set({ kerf: next });
  },
}));

export const sawKerf = () => useShopPrefs.getState().kerf;
export const kerfLabel = (kerf: number) => KERF_CHOICES.find((c) => c.value === kerf)?.label ?? `${kerf}"`;
