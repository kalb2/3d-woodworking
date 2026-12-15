import React, { useEffect, useMemo } from 'react';
import { X } from 'lucide-react';
import { PRIVACY_POLICY_URL, TERMS_OF_USE_URL, openExternal } from '../../config/links';
import { PLUS_LIST_PRICES, PLUS_PRODUCT_LIFETIME, PLUS_PRODUCT_MONTHLY, PLUS_PRODUCT_YEARLY, type PlusProductId } from '../../plus/products';
import { usePlusStore } from '../../plus/usePlusStore';
import { usePaywallStore, type PaywallReason } from '../../plus/usePaywallStore';
import { restorePlusWithFeedback } from '../../plus/restoreFlow';
import { useReliableTap } from '../../utils/reliableTap';

const REASON_COPY: Record<PaywallReason, { title: string; detail: string }> = {
  fourth_project: {
    title: 'More than three projects',
    detail: 'Free includes three full projects. Plus keeps unlimited projects on this device, with cloud backup.',
  },
  cut_list_export: {
    title: 'Export and print cut lists',
    detail: 'View cut lists on screen for free. Plus unlocks CSV export, build plans, and sheet layouts.',
  },
  cloud_sync: {
    title: 'Cloud sync across devices',
    detail: 'Back up projects and open them on your other iPhone or iPad with Workbench Plus.',
  },
  describe_limit: {
    title: 'Keep using Describe it',
    detail: 'Free includes a few on-device designs. Plus removes the limit and unlocks the full Describe it experience.',
  },
  upgrade: {
    title: 'Workbench Plus',
    detail: 'Unlimited projects, cloud sync, cut-list export, and full Describe it.',
  },
};

export const PaywallSheet: React.FC = () => {
  const { open, reason, close } = usePaywallStore();
  const { products, purchasing, restoring, lastError, buy, init } = usePlusStore();
  const copy = REASON_COPY[reason];

  useEffect(() => {
    if (open) void init();
  }, [open, init]);

  const priceFor = (id: PlusProductId) => products.find((p) => p.id === id)?.price ?? '';

  const monthlyLabel = useMemo(() => {
    const p = priceFor(PLUS_PRODUCT_MONTHLY);
    return p ? `${p} / month` : `$${PLUS_LIST_PRICES.monthlyUsd.toFixed(2)} / month`;
  }, [products]);

  const yearlyLabel = useMemo(() => {
    const p = priceFor(PLUS_PRODUCT_YEARLY);
    return p ? `${p} / year` : `$${PLUS_LIST_PRICES.yearlyUsd.toFixed(2)} / year`;
  }, [products]);

  const lifetimeLabel = useMemo(() => {
    const p = priceFor(PLUS_PRODUCT_LIFETIME);
    return p ? `${p} once` : `$${PLUS_LIST_PRICES.lifetimeUsd.toFixed(2)} once`;
  }, [products]);

  const tapClose = useReliableTap(close);
  const tapRestore = useReliableTap(() => { void restorePlusWithFeedback(); });

  if (!open) return null;

  const busy = Boolean(purchasing || restoring);

  return (
    <div
      className="new-project-backdrop paywall-backdrop"
      data-testid="paywall-sheet"
      onPointerUp={(e) => { if (e.target === e.currentTarget && !busy) close(); }}
    >
      <section className="new-project-card-sheet glass-panel paywall-card" aria-labelledby="paywall-title">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
          <div>
            <h2 id="paywall-title" style={{ margin: '0 0 6px', fontSize: 20 }}>{copy.title}</h2>
            <p style={{ margin: 0, fontSize: 14, color: '#475569', lineHeight: 1.45 }}>{copy.detail}</p>
          </div>
          <button type="button" className="glass-button" aria-label="Close" style={{ padding: 6, minHeight: 40, minWidth: 40 }}
            onClick={tapClose} onPointerUp={tapClose}>
            <X size={16} />
          </button>
        </div>

        <ul className="paywall-benefits" data-testid="paywall-benefits">
          <li>Unlimited projects</li>
          <li>Cloud sync and backup</li>
          <li>Cut list export, build plans, sheet layout</li>
          <li>Full Describe it (on-device)</li>
        </ul>

        <div className="paywall-plans">
          <button type="button" className="glass-button active paywall-plan" data-testid="paywall-yearly"
            disabled={busy}
            onClick={() => { void buy(PLUS_PRODUCT_YEARLY).then((ok) => { if (ok) close(); }); }}>
            <span className="paywall-plan-title">Yearly</span>
            <span className="paywall-plan-price">{yearlyLabel}</span>
            <span className="paywall-plan-note">{PLUS_LIST_PRICES.yearlyTrialDays}-day free trial, then auto-renews yearly until canceled</span>
          </button>
          <button type="button" className="glass-button paywall-plan" data-testid="paywall-monthly"
            disabled={busy}
            onClick={() => { void buy(PLUS_PRODUCT_MONTHLY).then((ok) => { if (ok) close(); }); }}>
            <span className="paywall-plan-title">Monthly</span>
            <span className="paywall-plan-price">{monthlyLabel}</span>
            <span className="paywall-plan-note">Auto-renews monthly until canceled</span>
          </button>
          <button type="button" className="glass-button paywall-plan" data-testid="paywall-lifetime"
            disabled={busy}
            onClick={() => { void buy(PLUS_PRODUCT_LIFETIME).then((ok) => { if (ok) close(); }); }}>
            <span className="paywall-plan-title">Lifetime</span>
            <span className="paywall-plan-price">{lifetimeLabel}</span>
            <span className="paywall-plan-note">One-time purchase on this Apple ID</span>
          </button>
        </div>

        <p className="paywall-legal" data-testid="paywall-disclosure">
          Payment is charged to your Apple ID account. Subscriptions renew automatically unless canceled at least 24 hours before the end of the current period.
          Your account is charged for renewal within 24 hours prior to the end of the current period. Manage or cancel in Apple ID Subscriptions settings.
        </p>

        <div className="paywall-links">
          <button type="button" className="community-text-button" data-testid="paywall-terms"
            onClick={() => openExternal(TERMS_OF_USE_URL)}>Terms of Use</button>
          <button type="button" className="community-text-button" data-testid="paywall-privacy"
            onClick={() => openExternal(PRIVACY_POLICY_URL)}>Privacy Policy</button>
        </div>

        <button type="button" className="glass-button" data-testid="paywall-restore" disabled={busy}
          onClick={tapRestore} onPointerUp={tapRestore}>
          {restoring ? 'Restoring…' : 'Restore Purchases'}
        </button>

        {lastError && <p role="alert" className="profile-error" data-testid="paywall-error">{lastError}</p>}
        {purchasing && <p className="profile-note" data-testid="paywall-busy">Processing purchase…</p>}
      </section>
    </div>
  );
};