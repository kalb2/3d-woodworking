import React from 'react';
import { usePlusNotice } from '../../plus/usePlusNotice';

/** Short confirmation for Restore ("Plus restored" / "No purchases to restore."), above the paywall and every screen. */
export const PlusNotice: React.FC = () => {
  const message = usePlusNotice((s) => s.message);
  if (!message) return null;
  return (
    <div className="plus-notice" role="status" data-testid="plus-notice">{message}</div>
  );
};
