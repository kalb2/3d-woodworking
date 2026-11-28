import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, ChevronDown, ExternalLink, Flag, Loader2, MoreHorizontal, Play, Sparkles, Trash2, Users } from 'lucide-react';
import { PROJECT_TEMPLATES } from '../../catalog/templates';
import { shapeLabel } from '../../catalog/shapeCatalog';
import { openExternal, SUPPORT_URL } from '../../config/links';
import type { PresetTemplate, TemplateCategory } from '../../types/furniture';
import type { CommunityPlanDetail, CommunityPlanSummary } from '../../sync/community/types';
import { REPORT_REASONS } from '../../sync/community/types';
import {
  blockCommunityCreator,
  deleteCommunityPlan,
  fetchCommunityFeed,
  fetchCommunityPlan,
  fetchMyCommunityPlans,
  reportCommunityPlan,
} from '../../sync/communityClient';
import { countLabel } from '../../utils/countLabel';
import { readCommunityPlanThumbnail } from '../../utils/projectThumbnail';
import { runCommunityPlanThumbnailQueue } from '../../utils/projectThumbnailQueue';
import { BuildPreviewImage } from '../ui/BuildPreviewImage';
import { ManagePlanPhotosSheet } from '../community/ManagePlanPhotosSheet';

const CATEGORIES: Array<TemplateCategory | 'All'> = ['All', 'Blocks', 'Boards', 'Rounds', 'Layouts'];
/** Display names; the stored category id 'Layouts' reads as 'Assemblies' (everything here is a template). */
const categoryLabel = (c: TemplateCategory | 'All') => (c === 'Layouts' ? 'Assemblies' : c);

function partCount(template: PresetTemplate): number {
  return template.objects.length;
}

export const TemplatesPanel: React.FC<{
  onStart: (templateId: string) => void;
  onPreview: (template: PresetTemplate) => void;
}> = ({ onStart, onPreview }) => {
  const [category, setCategory] = useState<TemplateCategory | 'All'>('All');
  const templates = useMemo(
    () => PROJECT_TEMPLATES.filter((template) => category === 'All' || template.category === category),
    [category],
  );

  return (
    <div className="library-panel" data-testid="templates-panel">
      <div className="library-intro">
        <h3>Start from a shape layout</h3>
        <p>
          These templates live in the app. Starting one creates a new project you can edit. Nothing is downloaded.
        </p>
      </div>
      <div className="library-chips" role="tablist" aria-label="Template categories">
        {CATEGORIES.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={category === item}
            className={`library-chip${category === item ? ' is-active' : ''}`}
            onClick={() => setCategory(item)}
          >
            {categoryLabel(item)}
          </button>
        ))}
      </div>
      <div className="projects-grid">
        {templates.map((template) => (
          <article key={template.id} className="project-card library-card" data-testid={`template-card-${template.id}`}>
            <div className="card-header">
              <div className="card-title">{template.name}</div>
            </div>
            <p className="library-card-copy">{template.description}</p>
            <div className="card-meta">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="card-badge">
                  <Box size={12} />
                  {partCount(template)} {partCount(template) === 1 ? 'shape' : 'shapes'}
                </span>
                <span className="library-kicker">{categoryLabel(template.category)}</span>
              </div>
              <span>{template.author ?? 'The Workbench'}</span>
            </div>
            <div className="card-actions">
              <button type="button" className="primary" data-testid={`template-start-${template.id}`} onClick={() => onStart(template.id)}>
                <Play size={13} />
                <span>Start</span>
              </button>
              <button type="button" data-testid={`template-preview-${template.id}`} onClick={() => onPreview(template)}>
                Preview
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};

const PlanCard: React.FC<{
  plan: CommunityPlanSummary;
  owned: boolean;
  token: string | null;
  onOpen: (plan: CommunityPlanDetail) => void;
  onPreview: (plan: CommunityPlanSummary) => void;
  onRefresh: () => void;
  onToast: (message: string) => void;
  onManagePhotos?: (plan: CommunityPlanSummary) => void;
  thumbRevision: number;
}> = ({ plan, owned, token, onOpen, onPreview, onRefresh, onToast, onManagePhotos, thumbRevision }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const openCopy = () => {
    void fetchCommunityPlan(plan.id, token).then(({ plan: detail }) => onOpen(detail)).catch((error: unknown) => {
      onToast(error instanceof Error ? error.message : 'Could not open that plan.');
    });
  };

  return (
    <article className="project-card library-card" data-testid={`community-plan-${plan.id}`}>
      <BuildPreviewImage
        key={`${plan.id}-${thumbRevision}`}
        localSrc={plan.previewImageKey ? null : readCommunityPlanThumbnail(plan.id)}
        remoteKey={plan.previewImageKey}
        alt={`Preview of ${plan.title}`}
        testId={`community-plan-thumb-${plan.id}`}
      />
      <div className="card-header community-card-header">
        <div className="card-title">{plan.title}</div>
        <div className="community-card-more">
          <button
            type="button"
            className="community-icon-button"
            aria-label="More actions"
            data-testid={`community-plan-more-${plan.id}`}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <MoreHorizontal size={16} />
          </button>
          {menuOpen && (
            <div className="community-menu" data-testid={`community-plan-menu-${plan.id}`}>
              {!owned && (
                <button type="button" onClick={() => { setReportOpen(true); setMenuOpen(false); }}>
                  <Flag size={14} />
                  <span>Report plan</span>
                </button>
              )}
              {!owned && token && (
                  <button
                    type="button"
                    onClick={() => {
                      void blockCommunityCreator(token, plan.creatorId).then(() => {
                        onToast('Blocked this maker. Their plans are hidden for you.');
                        onRefresh();
                      }).catch((error: unknown) => {
                        onToast(error instanceof Error ? error.message : 'Could not block this maker.');
                      });
                      setMenuOpen(false);
                    }}
                  >
                    <span>Block maker</span>
                  </button>
              )}
              {owned && token && onManagePhotos && (
                <button type="button" onClick={() => { onManagePhotos(plan); setMenuOpen(false); }}>
                  <span>Build photos</span>
                </button>
              )}
              {owned && token && (
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    void deleteCommunityPlan(token, plan.id).then(() => {
                      onToast('Plan removed from Community.');
                      onRefresh();
                    }).catch((error: unknown) => {
                      onToast(error instanceof Error ? error.message : 'Could not remove this plan.');
                    });
                    setMenuOpen(false);
                  }}
                >
                  <Trash2 size={14} />
                  <span>Remove publish</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {plan.description && <p className="library-card-copy">{plan.description}</p>}
      <div className="card-meta">
        <span className="card-badge">
          <Box size={12} />
          {countLabel(plan.preview?.objectCount ?? 0, 'shape')}
        </span>
        <span>{plan.creatorName}</span>
      </div>
      <div className="card-actions">
        <button type="button" className="primary" onClick={openCopy}>
          <Play size={13} />
          <span>Open copy</span>
        </button>
        <button type="button" onClick={() => onPreview(plan)}>
          Preview
        </button>
      </div>

      {reportOpen && (
        <div className="community-inline-sheet" data-testid={`community-report-${plan.id}`}>
          <p>Why are you reporting this plan?</p>
          <div className="community-report-reasons">
            {REPORT_REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                onClick={() => {
                  void reportCommunityPlan(token, plan.id, reason).then((result) => {
                    onToast(result.duplicate ? 'You already reported this plan.' : 'Report sent. Thanks.');
                    setReportOpen(false);
                    onRefresh();
                  }).catch((error: unknown) => {
                    onToast(error instanceof Error ? error.message : 'Could not send that report.');
                  });
                }}
              >
                {reason}
              </button>
            ))}
          </div>
          <button type="button" className="community-text-button" onClick={() => setReportOpen(false)}>
            Cancel
          </button>
        </div>
      )}
    </article>
  );
};

export const CommunityPanel: React.FC<{
  token: string | null;
  signedIn: boolean;
  syncAvailable: boolean;
  refreshKey: number;
  onOpenPlan: (plan: CommunityPlanDetail) => void;
  onPreviewPlan: (plan: CommunityPlanSummary) => void;
  onImportPayload: (text: string) => string | null;
  onToast: (message: string) => void;
}> = ({
  token,
  signedIn,
  syncAvailable,
  refreshKey,
  onOpenPlan,
  onPreviewPlan,
  onImportPayload,
  onToast,
}) => {
  const [feed, setFeed] = useState<CommunityPlanSummary[]>([]);
  const [featured, setFeatured] = useState<CommunityPlanSummary[]>([]);
  const [mine, setMine] = useState<CommunityPlanSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [paste, setPaste] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [photoPlan, setPhotoPlan] = useState<CommunityPlanSummary | null>(null);
  const [thumbRevision, setThumbRevision] = useState(0);

  const load = useCallback(() => {
    if (!syncAvailable) {
      setFeed([]);
      setFeatured([]);
      setMine([]);
      setError('Community needs cloud sync. Open Profile to sign in.');
      return;
    }
    setLoading(true);
    setError(null);
    void Promise.all([
      fetchCommunityFeed({ token }),
      fetchCommunityFeed({ featuredOnly: true, token }),
      signedIn && token ? fetchMyCommunityPlans(token) : Promise.resolve({ plans: [] as CommunityPlanSummary[] }),
    ]).then(([all, featuredOnly, owned]) => {
      setFeed(all.plans);
      setFeatured(featuredOnly.plans);
      setMine(owned.plans);
    }).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Could not load Community.');
    }).finally(() => setLoading(false));
  }, [signedIn, syncAvailable, token]);

  useEffect(() => { load(); }, [load, refreshKey]);

  useEffect(() => {
    if (loading || error) return undefined;
    const unique = new Map<string, CommunityPlanSummary>();
    for (const plan of [...featured, ...feed, ...mine]) unique.set(plan.id, plan);
    return runCommunityPlanThumbnailQueue([...unique.values()], token, () => {
      setThumbRevision((value) => value + 1);
    });
  }, [loading, error, featured, feed, mine, token]);

  return (
    <>
    <div className="library-panel" data-testid="community-panel">
      <div className="library-intro">
        <h3>Community</h3>
        <p>
          Browse public plans from other makers, open a copy into your projects, or publish your own when you are signed in.
        </p>
        <button type="button" className="community-text-button" data-testid="community-support-link" onClick={() => openExternal(SUPPORT_URL)}>
          <ExternalLink size={14} />
          <span>Questions or safety concerns</span>
        </button>
      </div>

      {loading && (
        <div className="library-empty" data-testid="community-loading">
          <Loader2 size={24} className="community-spinner" />
          <span>Loading public plans…</span>
        </div>
      )}

      {!loading && error && (
        <div className="library-empty" data-testid="community-error">
          <Users size={28} />
          <div>
            <strong>Community is offline</strong>
            <p>{error}</p>
          </div>
        </div>
      )}

      {!loading && !error && featured.length > 0 && (
        <>
          <h4 className="library-section-title">Featured</h4>
          <div className="projects-grid" data-testid="community-featured">
            {featured.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                owned={Boolean(token && plan.creatorId && mine.some((item) => item.id === plan.id))}
                token={token}
                onOpen={onOpenPlan}
                onPreview={onPreviewPlan}
                onRefresh={load}
                onToast={onToast}
                onManagePhotos={token ? setPhotoPlan : undefined}
                thumbRevision={thumbRevision}
              />
            ))}
          </div>
        </>
      )}

      {!loading && !error && (
        <>
          <h4 className="library-section-title">Public feed</h4>
          {feed.length === 0 ? (
            <div className="library-empty" data-testid="community-empty">
              <Sparkles size={28} />
              <div>
                <strong>No public plans yet</strong>
                <p>Open a project, tap Share, then Publish to Community.</p>
              </div>
            </div>
          ) : (
            <div className="projects-grid" data-testid="community-feed">
              {feed.map((plan) => (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  owned={Boolean(signedIn && mine.some((item) => item.id === plan.id))}
                  token={token}
                  onOpen={onOpenPlan}
                  onPreview={onPreviewPlan}
                onRefresh={load}
                onToast={onToast}
                onManagePhotos={token ? setPhotoPlan : undefined}
                thumbRevision={thumbRevision}
              />
            ))}
          </div>
          )}
        </>
      )}

      {signedIn && !loading && !error && (
        <>
          <h4 className="library-section-title">My published plans</h4>
          {mine.length === 0 ? (
            <p className="library-card-copy">You have not published any plans yet.</p>
          ) : (
            <div className="projects-grid" data-testid="community-mine">
              {mine.map((plan) => (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  owned
                  token={token}
                  onOpen={onOpenPlan}
                  onPreview={onPreviewPlan}
                  onRefresh={load}
                  onToast={onToast}
                  onManagePhotos={token ? setPhotoPlan : undefined}
                  thumbRevision={thumbRevision}
                />
              ))}
            </div>
          )}
        </>
      )}

      <button
        type="button"
        className="community-secondary-toggle"
        data-testid="community-import-toggle"
        aria-expanded={importOpen}
        onClick={() => setImportOpen((open) => !open)}
      >
        <ChevronDown size={16} className={importOpen ? 'is-open' : ''} />
        <span>Import a share payload</span>
      </button>

      {importOpen && (
        <form
          className="library-paste"
          data-testid="community-paste"
          onSubmit={(event) => {
            event.preventDefault();
            const importError = onImportPayload(paste);
            if (importError) {
              setPasteError(importError);
              return;
            }
            setPaste('');
            setPasteError(null);
            setImportOpen(false);
          }}
        >
          <p>Paste JSON from Share on this or another device. This adds a project locally and does not publish.</p>
          <textarea
            value={paste}
            onChange={(event) => setPaste(event.target.value)}
            placeholder='{"kind":"workbench-share","project":{...}}'
            rows={4}
            data-testid="community-paste-input"
          />
          {pasteError && <div className="library-paste-error">{pasteError}</div>}
          {paste.trim() && (
            <button type="submit" className="glass-button active" data-testid="community-paste-import">
              Import payload
            </button>
          )}
        </form>
      )}
    </div>
    {photoPlan && token && (
      <ManagePlanPhotosSheet
        plan={photoPlan}
        token={token}
        onClose={() => setPhotoPlan(null)}
        onChanged={load}
        onToast={onToast}
      />
    )}
    </>
  );
};

export const TemplatePreviewSheet: React.FC<{
  title: string;
  description: string;
  badge: string;
  rows: Array<{ id: string; name: string; shape: string; size: string }>;
  onClose: () => void;
  onStart: () => void;
  startLabel: string;
}> = ({ title, description, badge, rows, onClose, onStart, startLabel }) => (
  <div className="home-import-backdrop" onClick={onClose} data-testid="template-preview-backdrop">
    <div
      className="home-import-sheet template-preview"
      role="dialog"
      aria-modal="true"
      aria-labelledby="template-preview-title"
      onClick={(event) => event.stopPropagation()}
      data-testid="template-preview"
    >
      <div className="home-import-sheet-header">
        <h2 id="template-preview-title">{title}</h2>
        <button type="button" className="home-import-sheet-close" onClick={onClose} aria-label="Close preview">
          ×
        </button>
      </div>
      <p className="home-import-sheet-copy">{description}</p>
      <span className="card-badge">{badge}</span>
      <ul className="template-preview-list">
        {rows.map((row) => (
          <li key={row.id}>
            <strong>{row.name}</strong>
            <span>{shapeLabel(row.shape)}</span>
            <span>{row.size}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="glass-button active home-import-sheet-pick" data-testid="template-preview-start" onClick={onStart}>
        <Play size={18} />
        <span>{startLabel}</span>
      </button>
    </div>
  </div>
);