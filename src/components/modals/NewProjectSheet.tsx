import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Hammer, Layers, Minus, Plus, ScanLine, X } from 'lucide-react';
import { isWallScanSupported, scanWalls } from '../../native/wallScan';
import { roomFromScan } from '../../generators/roomScan';
import { useProjectStore } from '../../state/useProjectStore';
import { useAppStore } from '../../state/useAppStore';
import { usePriceStore } from '../../cost/usePriceStore';
import { UNIT_CHOICES } from '../../utils/units';
import type { LengthUnit } from '../../types/furniture';
import { requireProjectSlot } from '../../plus/projectGate';
import { LengthField } from '../ui/LengthField';
import {
  QUICK_START_PROJECTS,
  buildQuickStartProject,
  findQuickStart,
  summarizeQuickStart,
  type QuickStartId,
} from '../../quickstart/quickStartProjects';

interface NewProjectSheetProps {
  open: boolean;
  onClose: () => void;
  onCreated?: () => void;
}

export const NewProjectSheet: React.FC<NewProjectSheetProps> = ({ open, onClose, onCreated }) => {
  const { projects, createProject, createProjectWithObjects } = useProjectStore();
  const createProjectFromScan = useProjectStore((s) => s.createProjectFromScan);
  const defaultUnit = useAppStore((s) => s.preferences.defaultUnit);
  const devicePrices = usePriceStore((s) => s.device);

  const [presetId, setPresetId] = useState<QuickStartId>('workbench');
  const [values, setValues] = useState<Record<string, number | string>>(() => ({
    ...findQuickStart('workbench').defaults,
  }));
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<LengthUnit>(defaultUnit);
  const [canScan, setCanScan] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setUnit(defaultUnit);
    let alive = true;
    void isWallScanSupported().then((ok) => { if (alive) setCanScan(ok); });
    return () => { alive = false; };
  }, [open, defaultUnit]);

  const spec = useMemo(() => findQuickStart(presetId), [presetId]);

  const previewProject = useMemo(() => {
    if (!open || presetId === 'blank') return null;
    return buildQuickStartProject(presetId, values, name.trim() || spec.name, unit);
  }, [open, presetId, values, name, spec.name, unit]);

  const summary = useMemo(() => {
    if (!previewProject) return null;
    return summarizeQuickStart(previewProject, devicePrices);
  }, [previewProject, devicePrices]);

  if (!open) return null;

  const selectPreset = (id: QuickStartId) => {
    setPresetId(id);
    setValues({ ...findQuickStart(id).defaults });
  };

  const setField = (key: string, value: number | string) => {
    setValues((cur) => ({ ...cur, [key]: value }));
  };

  const resetForm = () => {
    setName('');
    setPresetId('workbench');
    setValues({ ...findQuickStart('workbench').defaults });
    setUnit(defaultUnit);
  };

  const scanRoom = async () => {
    if (scanning) return;
    if (!requireProjectSlot()) {
      onClose();
      return;
    }
    setScanError(null);
    setScanning(true);
    try {
      const room = roomFromScan(await scanWalls());
      const title = name.trim() || `Room scan ${projects.length + 1}`;
      if (!createProjectFromScan(title, room, unit)) {
        setScanError('No walls found. Try scanning again.');
        return;
      }
      resetForm();
      onCreated?.();
      onClose();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!/cancel/i.test(msg)) setScanError(msg);
    } finally {
      setScanning(false);
    }
  };

  const submit = () => {
    // At the limit the paywall opens; close this sheet so it is not stacked under it.
    if (!requireProjectSlot()) {
      onClose();
      return;
    }
    if (presetId === 'blank') {
      const title = name.trim() || `Project ${projects.length + 1}`;
      createProject(title, unit);
    } else {
      const built = buildQuickStartProject(presetId, values, name.trim() || spec.name, unit);
      createProjectWithObjects(built.name, unit, built.objects, built.joints);
    }
    resetForm();
    onCreated?.();
    onClose();
  };

  const placeholderName = presetId === 'blank' ? `Project ${projects.length + 1}` : spec.name;

  return (
    <div
      className="new-project-backdrop"
      data-testid="new-project-sheet"
      onPointerUp={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        className="new-project-card-sheet glass-panel quickstart-sheet"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="quickstart-header">
          <div>
            <h2 style={{ margin: 0, fontSize: 18 }}>New project</h2>
            <p className="quickstart-lead">Pick a build to size, or start blank.</p>
          </div>
          <button
            type="button"
            className="glass-button"
            aria-label="Close"
            onClick={onClose}
            style={{ padding: '6px 10px', minHeight: 40, gap: 4 }}
          >
            <X size={15} />
            <span>Close</span>
          </button>
        </div>

        <div className="quickstart-body" data-testid="quickstart-body">
        {/* Project quick-start picker */}
        <div className="quickstart-section">
          <span className="quickstart-label">Start from</span>
          <div className="quickstart-grid" role="radiogroup" aria-label="Project type" data-testid="quickstart-grid">
            {QUICK_START_PROJECTS.map((item) => {
              const active = item.id === presetId;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  data-testid={`quickstart-option-${item.id}`}
                  className={`quickstart-card${active ? ' is-active' : ''}`}
                  onClick={() => selectPreset(item.id)}
                >
                  <span className="quickstart-card-title">{item.name}</span>
                  <span className="quickstart-card-sub">{item.subtitle}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Size & options for non-blank builds */}
        {spec.fields.length > 0 && (
          <div className="quickstart-section" data-testid="quickstart-fields">
            <span className="quickstart-label">Dimensions &amp; options</span>
            <div className="quickstart-dims">
              {spec.fields.map((field) => {
                if (field.kind === 'length') {
                  const val = Number(values[field.key] ?? spec.defaults[field.key] ?? 24);
                  return (
                    <label key={field.key} className="quickstart-dim-field">
                      <span>{field.label}</span>
                      <div className="quickstart-dim-input">
                        <LengthField
                          inches={val}
                          unit={unit}
                          min={field.min}
                          max={field.max}
                          aria-label={field.label}
                          data-testid={`quickstart-field-${field.key}`}
                          className="glass-input quickstart-length-input"
                          onCommit={(inches) => setField(field.key, inches)}
                        />
                      </div>
                    </label>
                  );
                }
                if (field.kind === 'int') {
                  const val = Math.round(Number(values[field.key] ?? spec.defaults[field.key] ?? field.min));
                  return (
                    <div key={field.key} className="quickstart-dim-field">
                      <span>{field.label}</span>
                      <div className="quickstart-stepper" data-testid={`quickstart-field-${field.key}`}>
                        <button
                          type="button"
                          className="glass-button quickstart-step-btn"
                          aria-label={`Decrease ${field.label}`}
                          onClick={() => setField(field.key, Math.max(field.min, val - 1))}
                        >
                          <Minus size={14} />
                        </button>
                        <span className="quickstart-step-val" data-testid={`quickstart-val-${field.key}`}>{val}</span>
                        <button
                          type="button"
                          className="glass-button quickstart-step-btn"
                          aria-label={`Increase ${field.label}`}
                          onClick={() => setField(field.key, Math.min(field.max, val + 1))}
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                  );
                }
                const current = String(values[field.key] ?? spec.defaults[field.key] ?? '');
                return (
                  <div key={field.key} className="quickstart-dim-field quickstart-dim-wide">
                    <span>{field.label}</span>
                    <div className="quickstart-choices" role="radiogroup" aria-label={field.label}>
                      {field.options.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={current === opt.value}
                          data-testid={`quickstart-choice-${field.key}-${opt.value}`}
                          className={`quickstart-choice-btn${current === opt.value ? ' is-active' : ''}`}
                          onClick={() => setField(field.key, opt.value)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Live Cut List / Lumber / Cost Summary */}
        {summary && summary.partCount > 0 && (
          <div className="quickstart-summary" data-testid="quickstart-summary" aria-live="polite">
            <div className="quickstart-summary-top">
              <span className="quickstart-summary-badge">
                <Layers size={14} />
                <span>{summary.partCount} {summary.partCount === 1 ? 'part' : 'parts'}</span>
              </span>
              {summary.hardwareCount > 0 && (
                <span className="quickstart-summary-meta">
                  {summary.hardwareCount} hardware
                </span>
              )}
              {summary.estimatedCost && (
                <span className="quickstart-summary-cost" data-testid="quickstart-summary-cost">
                  {summary.estimatedCost}
                </span>
              )}
            </div>
            {summary.stockLines.length > 0 && (
              <div className="quickstart-summary-stock" data-testid="quickstart-summary-stock">
                {summary.stockLines.join(' · ')}
              </div>
            )}
          </div>
        )}

        {/* Name & Units */}
        <details
          className="quickstart-more"
          data-testid="quickstart-more"
          // Opening it brings Name and Units into view instead of leaving them below the fold.
          onToggle={(event) => { if (event.currentTarget.open) event.currentTarget.scrollIntoView?.({ block: 'nearest' }); }}
        >
          <summary>
            <span>Name &amp; units</span>
            <span className="quickstart-more-value">{UNIT_CHOICES.find((c) => c.id === unit)?.label}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <div className="quickstart-more-body">
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600 }}>
              Name
              <input
                className="glass-input"
                data-testid="new-project-name"
                value={name}
                placeholder={placeholderName}
                onChange={(event) => setName(event.target.value)}
              />
            </label>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>Units</span>
              <div className="new-project-units" role="radiogroup" aria-label="Project units">
                {UNIT_CHOICES.map((choice) => (
                  <button
                    key={choice.id}
                    type="button"
                    role="radio"
                    aria-checked={unit === choice.id}
                    data-testid={`new-project-unit-${choice.id}`}
                    className={unit === choice.id ? 'is-active' : ''}
                    onClick={() => setUnit(choice.id)}
                  >
                    {choice.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </details>
        </div>

        <div className="quickstart-footer">
        <button type="submit" className="glass-button active" data-testid="new-project-create" style={{ minHeight: 46, gap: 8 }}>
          <Hammer size={16} />
          <span>{presetId === 'blank' ? 'Start blank project' : `Build ${spec.name}`}</span>
        </button>

        {canScan && (
          <button
            type="button"
            className="glass-button"
            data-testid="new-project-scan"
            disabled={scanning}
            onClick={() => { void scanRoom(); }}
            style={{ minHeight: 44, gap: 8 }}
          >
            <ScanLine size={16} />
            <span>{scanning ? 'Scanning…' : 'Start from a room scan'}</span>
          </button>
        )}
        {scanError && <span style={{ fontSize: 12, color: '#ef4444' }}>{scanError}</span>}
        </div>
      </form>
    </div>
  );
};
