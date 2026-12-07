const KEY = 'workbench_describe_uses_v1';

export function readDescribeUses(): number {
  try {
    const raw = localStorage.getItem(KEY);
    const n = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function recordDescribeUse(): number {
  const next = readDescribeUses() + 1;
  try {
    localStorage.setItem(KEY, String(next));
  } catch {
    // Best-effort only.
  }
  return next;
}