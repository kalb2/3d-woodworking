import React from 'react';
import { useReliableTap } from '../utils/reliableTap';
import { formatMoney, hardwareShoppingList, type CostLine, type ProjectCost } from './cost';

const muted: React.CSSProperties = { color: '#475569' };

/** The pack size is already in the line under the name. */
const shortName = (label: string) => label.replace(/ \((?:\d+-pack|25 ft roll|16 oz bottle)\)$/, '');

/** '1 × 100-pack · need 36', '4 × $4.00', '1 × 16 oz bottle'. */
function detail(l: CostLine): string {
  if (l.unit === 'bottle') return `${l.quantity} × 16 oz bottle`;
  if (l.unit === 'each' || l.unit === 'pair') {
    const each = l.unitPrice != null ? ` × ${formatMoney(l.unitPrice)}` : '';
    return `${l.quantity}${l.unit === 'pair' ? (l.quantity === 1 ? ' pair' : ' pairs') : ''}${each}`;
  }
  return `${l.quantity} × ${l.unit} · need ${l.need}${l.key === 'pack:edge-banding' ? ' ft' : ''}`;
}

/** What to pick up in the hardware aisle: by store section, in whole packs, with estimated prices. */
export const HardwareList: React.FC<{ cost: ProjectCost }> = ({ cost }) => {
  const [open, setOpen] = React.useState(false);
  const tap = useReliableTap(() => setOpen((v) => !v));
  const { aisles, subtotal } = hardwareShoppingList(cost);
  if (!aisles.length) return null;
  const count = aisles.reduce((n, a) => n + a.lines.length, 0);
  return (
    <section data-testid="hardware-list" className="cut-section" style={{ flexShrink: 0 }}>
      <div className="cut-section-head">
        <div className="cut-section-title">Hardware shopping list</div>
        <button type="button" className="glass-button cut-small-button" data-testid="hardware-toggle" aria-expanded={open} onClick={tap} onPointerUp={tap}>
          {open ? 'Hide items' : 'Show items'}
        </button>
      </div>
      {open && aisles.map(({ aisle, lines }) => (
        <div key={aisle} data-testid="hardware-aisle">
          <div style={{ ...muted, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 14 }}>{aisle}</div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, fontSize: 14 }}>
            {lines.map((l) => (
              <li key={l.label} data-testid="hardware-line" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '6px 0' }}>
                <span style={{ minWidth: 0 }}>
                  <span style={{ fontWeight: 600, display: 'block' }}>{shortName(l.label)}</span>
                  <span style={{ ...muted, fontSize: 12, display: 'block' }}>
                    {detail(l)}{l.note?.startsWith('Suggested') ? ' · suggested' : ''}
                  </span>
                </span>
                <span style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', ...(l.total == null ? muted : {}) }}>{l.total == null ? 'no price' : formatMoney(l.total)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div data-testid="hardware-subtotal" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginTop: open ? 10 : 8, ...(open ? { fontWeight: 700 } : {}) }}>
        <span>{count} {count === 1 ? 'item' : 'items'}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatMoney(subtotal)}</span>
      </div>
    </section>
  );
};
