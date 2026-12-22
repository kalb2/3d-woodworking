import React from 'react';
import type { FurnitureProject } from '../types/furniture';
import { useReliableTap } from '../utils/reliableTap';
import { assemblySteps } from './assembly';
import { stepDiagram, type StepDiagram } from './assemblyDiagram';
import { partSize } from './format';
import { groupParts, partNumbers } from './parts';

const muted: React.CSSProperties = { color: '#475569' };
const label: React.CSSProperties = { ...muted, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 10 };
const list: React.CSSProperties = { listStyle: 'none', margin: 0, padding: 0, fontSize: 14, lineHeight: 1.5 };
const nav: React.CSSProperties = { minHeight: 40, whiteSpace: 'nowrap' };

const points = (pts: Array<[number, number]>) => pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ');

/** The exploded drawing: built parts in grey, this step's parts in amber with arrows home. */
export const ExplodedDiagram: React.FC<{ diagram: StepDiagram; title: string }> = ({ diagram, title }) => {
  const head = `arrow-${React.useId().replace(/:/g, '')}`;
  return (
    <svg data-testid="assembly-diagram" viewBox={`0 0 ${diagram.width} ${diagram.height}`} role="img" aria-label={`Exploded view: ${title}`} style={{ width: '100%', display: 'block', background: '#fff', borderRadius: 12 }}>
      <defs>
        <marker id={head} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0 0 L8 4 L0 8 z" fill="#b45309" />
        </marker>
      </defs>
      {diagram.faces.map((f, i) => {
        const g = Math.round(f.shade * 232);
        const fill = f.isNew ? `rgb(${Math.round(f.shade * 250)},${Math.round(f.shade * 205)},${Math.round(f.shade * 130)})` : `rgb(${g},${g},${g})`;
        return <polygon key={i} data-new={f.isNew || undefined} points={points(f.pts)} fill={fill} stroke={f.isNew ? '#7c2d12' : '#94a3b8'} strokeWidth={0.7} strokeLinejoin="round" />;
      })}
      {diagram.arrows.map((a) => (
        <line key={a.partId} data-testid="assembly-arrow" x1={a.from[0]} y1={a.from[1]} x2={a.to[0]} y2={a.to[1]} stroke="#b45309" strokeWidth={1} strokeDasharray="4 3" markerEnd={`url(#${head})`} />
      ))}
      {diagram.balloons.map((b, i) => (
        <g key={i} data-testid="assembly-balloon">
          <line x1={b.at[0]} y1={b.at[1]} x2={b.ball[0]} y2={b.ball[1]} stroke="#0f172a" strokeWidth={0.6} />
          <circle cx={b.ball[0]} cy={b.ball[1]} r={10} fill="#fff" stroke="#0f172a" strokeWidth={1} />
          <text x={b.ball[0]} y={b.ball[1]} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={700} fill="#0f172a">{b.n}</text>
        </g>
      ))}
    </svg>
  );
};

/** One build step at a time: drawing, the parts with sizes, and what fastens them. */
export const AssemblyView: React.FC<{ project: FurnitureProject }> = ({ project }) => {
  const [at, setAt] = React.useState(0);
  const groups = groupParts(project);
  const steps = assemblySteps(project, partNumbers(groups));
  const i = Math.min(at, steps.length - 1);
  const prev = useReliableTap(() => setAt(Math.max(0, i - 1)));
  const next = useReliableTap(() => setAt(Math.min(steps.length - 1, i + 1)));
  const step = steps[i];
  if (!step) return <p data-testid="assembly-empty" style={{ ...muted, padding: 24, textAlign: 'center' }}>Add parts to see how they go together.</p>;

  const rows = groups.flatMap((g) => {
    const here = step.parts.filter((p) => p.no === g.no);
    return here.length ? [{ no: g.no, name: here.length === 1 ? here[0].name : g.item.name, qty: here.length, size: partSize(g.item.lengthIn, g.item.widthIn, g.item.thicknessIn, project.unit) }] : [];
  });
  const fixings = [...step.joints, ...(step.fasteners ?? []), ...(step.hardware ?? [])];

  return (
    <section data-testid="assembly-view" style={{ flexShrink: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
        <h3 data-testid="assembly-title" style={{ margin: 0, fontSize: 16, color: '#b45309' }}>{step.title}</h3>
        <span data-testid="assembly-count" style={{ ...muted, fontSize: 12, whiteSpace: 'nowrap' }}>Step {step.n} of {steps.length}</span>
      </div>
      <ExplodedDiagram diagram={stepDiagram(project, steps, i)} title={step.title} />
      {steps.length > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, gap: 8 }}>
          {i > 0 ? <button type="button" className="glass-button" data-testid="assembly-prev" style={nav} onClick={prev} onPointerUp={prev}>Previous step</button> : <span />}
          {i < steps.length - 1 && <button type="button" className="glass-button active" data-testid="assembly-next" style={nav} onClick={next} onPointerUp={next}>Next step</button>}
        </div>
      )}
      <p style={{ fontSize: 14, lineHeight: 1.5, margin: '10px 0 0' }}>{step.hint}</p>
      {rows.length > 0 && (
        <>
          <div style={label}>Parts</div>
          <ul style={list}>
            {rows.map((r) => (
              <li key={r.no} data-testid="assembly-part"><strong>#{r.no} {r.name}</strong>{r.qty > 1 ? ` ×${r.qty}` : ''}<span style={muted}> · {r.size}</span></li>
            ))}
          </ul>
        </>
      )}
      {fixings.length > 0 && (
        <>
          <div style={label}>Fasten with</div>
          <ul style={list}>{fixings.map((f) => <li key={f} data-testid="assembly-fixing">{f}</li>)}</ul>
        </>
      )}
    </section>
  );
};
