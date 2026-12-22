import React from 'react';
import { useReliableTap } from '../utils/reliableTap';
import { EXAMPLE_NOTE, buyText, formatMoney, hardwareShoppingList, type ProjectCost } from './cost';

const muted: React.CSSProperties = { color: '#475569' };

/** What to pick up in the hardware aisle: by store section, in whole packs, with estimated prices. */
export const HardwareList: React.FC<{ cost: ProjectCost }> = ({ cost }) => {
  const [open, setOpen] = React.useState(true);
  const tap = useReliableTap(() => setOpen((v) => !v));
  const { aisles, subtotal } = hardwareShoppingList(cost);
  if (!aisles.length) return null;
  const example = aisles.some((a) => a.lines.some((l) => l.example));
  return (
    <section data-testid="hardware-list" style={{ borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: 12, flexShrink: 0 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <div style={{ fontWeight: 700, color: '#e09f3e' }}>Hardware shopping list</div>
        <button type="button" className="glass-button" data-testid="hardware-toggle" aria-expanded={open} onClick={tap} onPointerUp={tap} style={{ fontSize: 12, padding: '4px 10px', minHeight: 'auto' }}>
          {open ? 'Hide items' : 'Show items'}
        </button>
      </div>
      {open && aisles.map(({ aisle, lines }) => (
        <div key={aisle} data-testid="hardware-aisle">
          <div style={{ ...muted, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 8 }}>{aisle}</div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, fontSize: 14 }}>
            {lines.map((l) => (
              <li key={l.label} data-testid="hardware-line" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '5px 0' }}>
                <span style={{ minWidth: 0 }}>
                  <span style={{ fontWeight: 600, display: 'block' }}>{l.label}</span>
                  <span style={{ ...muted, fontSize: 12, display: 'block' }}>
                    {buyText(l)}{l.unitPrice != null ? ` at ${formatMoney(l.unitPrice)}` : ''}{l.note ? ` · ${l.note}` : ''}
                  </span>
                </span>
                <span style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', ...(l.total == null ? muted : {}) }}>{l.total == null ? 'no price' : formatMoney(l.total)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div data-testid="hardware-subtotal" style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 14, marginTop: 4 }}>
        <span>Hardware</span><span>{formatMoney(subtotal)}</span>
      </div>
      {open && example && <div style={{ ...muted, fontSize: 12, marginTop: 2 }}>{EXAMPLE_NOTE}</div>}
    </section>
  );
};
