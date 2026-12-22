import React, { useEffect, useState, useRef } from 'react';
import {
  FolderOpen,
  Sliders,
  User,
  Users,
  GraduationCap,
  Plus,
  Play,
  Copy,
  Edit2,
  Trash2,
  Download,
  Upload,
  Check,
  Palette,
  Layers,
  Sparkles,
  Share2,
  Box,
  Compass,
  X,
  LayoutTemplate,
} from 'lucide-react';
import { useProjectStore, STANDARD_WOOD_PRESETS } from '../../state/useProjectStore';
import { formatLens, inchFraction } from '../../utils/lengthFormat';
import { countLabel } from '../../utils/countLabel';
import { useAppStore, ACCENT_COLOR_PRESETS } from '../../state/useAppStore';
import { useIsPhone } from '../../hooks/useIsPhone';
import { exportProjectJSON, importProjectFromJSON } from '../../utils/exportUtils';
import { openProjectFile, openedMessage } from '../../utils/projectFile';
import { saveMessage } from '../../native/fileExport';
import { fetchCommunityPlan } from '../../sync/communityClient';
import type { CommunityPlanDetail, CommunityPlanSummary } from '../../sync/community/types';
import { useAccountStore } from '../../state/useAccountStore';
import { syncServerConfigured } from '../../sync/client';
import type { FurnitureObject, LengthUnit, PresetTemplate } from '../../types/furniture';
import { NewProjectSheet } from '../modals/NewProjectSheet';
import { ShareSheet } from '../share/ShareSheet';
import { CommunityPlanDetailSheet } from '../community/CommunityPlanDetailSheet';
import { CommunityPanel, TemplatePreviewSheet, TemplatesPanel } from './LibraryPanels';
import { BuildPreviewImage } from '../ui/BuildPreviewImage';
import { readProjectThumbnail } from '../../utils/projectThumbnail';
import { collectStaleProjectThumbnails, runThumbnailQueue } from '../../utils/projectThumbnailQueue';
import { AccountSyncStrip, ProfilePanel } from './ProfilePanel';
import { requireProjectSlot, withProjectSlot } from '../../plus/projectGate';

const WELCOME_KEY = 'workbench_welcome_dismissed_v1';

type PreviewState =
  | { kind: 'template'; template: PresetTemplate }
  | { kind: 'community'; summary: CommunityPlanSummary; detail: CommunityPlanDetail | null };

export const HomeScreen: React.FC = () => {
  const isPhone = useIsPhone();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isImportSheetOpen, setIsImportSheetOpen] = useState(false);
  const [isNewProjectOpen, setIsNewProjectOpen] = useState(false);
  const [communityRefreshKey, setCommunityRefreshKey] = useState(0);
  const [thumbRevision, setThumbRevision] = useState(0);
  const [shareProject, setShareProject] = useState<Parameters<typeof exportProjectJSON>[0] | null>(null);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [showWelcome, setShowWelcome] = useState(() => {
    try {
      return localStorage.getItem(WELCOME_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    projects,
    activeProjectId,
    switchProject,
    renameProject,
    duplicateProject,
    deleteProject,
    importProject,
    addProjects,
    createProjectFromTemplate,
  } = useProjectStore();

  const { setView, preferences, updatePreferences, homeTab, setHomeTab } = useAppStore();
  const authToken = useAccountStore((state) => state.token);
  const signedIn = useAccountStore((state) => state.status === 'signed-in');
  const serverConfigured = useAccountStore((state) => state.serverConfigured);

  const refreshCommunity = () => setCommunityRefreshKey((value) => value + 1);

  useEffect(() => {
    if (homeTab === 'community') refreshCommunity();
  }, [homeTab]);

  useEffect(() => {
    if (homeTab !== 'projects') return undefined;
    const stale = collectStaleProjectThumbnails(projects);
    if (!stale.length) return undefined;
    return runThumbnailQueue(
      stale.map((project) => ({ kind: 'project', project })),
      () => setThumbRevision((value) => value + 1),
    );
  }, [homeTab, projects]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  const handleOpenProject = (id: string) => {
    switchProject(id);
    setView('editor');
  };

  const handleCreateNew = () => {
    setIsNewProjectOpen(true);
  };

  const handleStartRename = (id: string, name: string) => {
    setEditingId(id);
    setEditingName(name);
  };

  const handleSaveRename = (id: string) => {
    if (editingName.trim()) {
      renameProject(id, editingName.trim());
      showToast('Project renamed');
    }
    setEditingId(null);
  };

  const handleDuplicate = (id: string) => {
    withProjectSlot(() => {
      duplicateProject(id);
      showToast('Project duplicated');
    });
  };

  const handleDelete = (id: string, name: string) => {
    if (confirm(`Delete project "${name}"?`)) {
      deleteProject(id);
      showToast('Project deleted');
    }
  };

  const handleExportJSON = (e: React.MouseEvent, proj: any) => {
    e.stopPropagation();
    void exportProjectJSON(proj).then((result) => { if (result !== 'shared') showToast(saveMessage(result, `${proj.name}.json`)); });
  };

  const handleShare = (event: React.MouseEvent, project: typeof projects[number]) => {
    event.stopPropagation();
    setShareProject(project);
  };

  const startTemplate = (templateId: string) => {
    // At the limit the paywall opens; close the template preview so it is not stacked under it.
    if (!requireProjectSlot()) {
      setPreview(null);
      return;
    }
    {
      const ok = createProjectFromTemplate(templateId, preferences.defaultUnit);
      if (!ok) {
        showToast('Could not start that template.');
        return;
      }
      setPreview(null);
      setView('editor');
    }
  };

  const openCommunityPlan = (plan: CommunityPlanDetail) => {
    const imported = importProjectFromJSON(JSON.stringify({ project: plan.project }));
    if (!imported) {
      showToast('Could not open that plan.');
      return;
    }
    imported.name = plan.title;
    importProject(imported);
    setPreview(null);
    setView('editor');
  };

  const previewCommunityPlan = (summary: CommunityPlanSummary) => {
    setPreview({ kind: 'community', summary, detail: null });
    void fetchCommunityPlan(summary.id, authToken).then(({ plan }) => {
      setPreview({ kind: 'community', summary, detail: plan });
    }).catch(() => {
      showToast('Could not load that preview.');
    });
  };

  const importPastedPayload = (text: string): string | null => {
    const imported = importProjectFromJSON(text);
    if (!imported) return 'That text is not a Workbench share payload.';
    importProject(imported);
    setPreview(null);
    showToast(`Imported “${imported.name}”.`);
    setView('editor');
    return null;
  };

  const dismissWelcome = () => {
    setShowWelcome(false);
    try {
      localStorage.setItem(WELCOME_KEY, '1');
    } catch {
      // the banner can return next launch
    }
  };

  const previewRows = (objects: FurnitureObject[], unit: LengthUnit) =>
    objects.map((object) => ({
      id: object.id ?? object.name,
      name: object.name,
      shape: object.shape,
      size: formatLens([object.dimensions.length, object.dimensions.width, object.dimensions.height], unit),
    }));

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (!content) return;
      const opened = openProjectFile(content, useProjectStore.getState().projects);
      if (!opened) {
        showToast('That file is not a Workbench project or backup.');
        return;
      }
      setIsImportSheetOpen(false);
      if (opened.kind === 'project') {
        importProject(opened.projects[0]);
        handleOpenProject(opened.projects[0].id);
      } else {
        addProjects(opened.projects);
      }
      showToast(openedMessage(opened));
    };
    reader.readAsText(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    if (!isImportSheetOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsImportSheetOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isImportSheetOpen]);

  return (
    <div className={`home-screen${isPhone ? ' is-phone' : ''}`}>
      {/* Toast Notification */}
      {toastMessage && (
        <div className="toast">
          <Sparkles size={16} color="var(--accent-primary)" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Hidden File Input for Import */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleImportFile}
        accept=".json"
        style={{ display: 'none' }}
      />

      {/* Header — phone: brand only. Create/import live in the FAB bar. */}
      <header className="home-header">
        <div className="home-brand">
          <div className="home-brand-mark" aria-hidden="true">
            <Box size={isPhone ? 18 : 22} />
          </div>
          <div className="home-brand-text">
            <h1>The Workbench</h1>
            <div className="subtitle">3D WOODWORKING</div>
          </div>
        </div>

        <div className="home-header-end">
        <button
          type="button"
          className={`home-profile-btn${homeTab === 'profile' ? ' is-active' : ''}`}
          data-testid="home-profile"
          aria-label="Profile"
          title="Profile"
          onClick={() => setHomeTab('profile')}
        >
          <User size={18} />
        </button>

        <div className="home-header-actions">
          <button
            className="glass-button"
            onClick={() => fileInputRef.current?.click()}
            title="Import Project JSON"
          >
            <Upload size={16} />
            <span>Import JSON</span>
          </button>

          <button
            className="glass-button active"
            onClick={handleCreateNew}
          >
            <Plus size={18} />
            <span>New Project</span>
          </button>
        </div>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="home-tabs">
        <button
          className={`home-tab ${homeTab === 'projects' ? 'active' : ''}`}
          onClick={() => setHomeTab('projects')}
          data-testid="home-tab-projects"
        >
          <FolderOpen size={18} />
          <span>Projects ({projects.length})</span>
        </button>

        <button
          className={`home-tab ${homeTab === 'templates' ? 'active' : ''}`}
          onClick={() => setHomeTab('templates')}
          data-testid="home-tab-templates"
        >
          <LayoutTemplate size={18} />
          <span>Templates</span>
        </button>

        <button
          className={`home-tab ${homeTab === 'community' ? 'active' : ''}`}
          onClick={() => setHomeTab('community')}
          data-testid="home-tab-community"
        >
          <Users size={18} />
          <span>Community</span>
        </button>

        <button
          className={`home-tab ${homeTab === 'presets' ? 'active' : ''}`}
          onClick={() => setHomeTab('presets')}
        >
          <Sliders size={18} />
          <span>{isPhone ? 'Presets' : 'Presets & Preferences'}</span>
        </button>

        <button
          className={`home-tab ${homeTab === 'tutorials' ? 'active' : ''}`}
          onClick={() => setHomeTab('tutorials')}
        >
          <GraduationCap size={18} />
          <span>Tutorials</span>
        </button>
      </nav>

      {/* Content Area */}
      <main className="home-content">
        {/* PROJECTS TAB */}
        {homeTab === 'projects' && (
          <div>
            <AccountSyncStrip />
            {showWelcome && (
              <div className="home-welcome" data-testid="home-welcome">
                <div>
                  <strong>Build with shapes and stock</strong>
                  <p>Add boxes, boards, and round stock in the editor. Or start from a template and share it on this device.</p>
                </div>
                <div className="home-welcome-actions">
                  <button type="button" className="home-welcome-dismiss" onClick={dismissWelcome} aria-label="Dismiss welcome">
                    <X size={16} />
                  </button>
                </div>
              </div>
            )}
            {projects.length === 0 && (
              <div className="library-empty" data-testid="projects-empty">
                <Box size={28} />
                <div>
                  <strong>No projects yet</strong>
                  <p>Create a blank project or start from a template.</p>
                </div>
              </div>
            )}
          <div className="projects-grid">
            {/* Desktop / iPad create card — phone uses the FAB instead */}
            <div className="new-project-card" onClick={handleCreateNew}>
              <div className="icon-circle">
                <Plus size={28} />
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--text-main)' }}>Create New Project</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>Quick-start a real build or start blank</div>
              </div>
            </div>

            {/* Existing Project Cards */}
            {projects.map((proj) => {
              const isActive = proj.id === activeProjectId;
              const isEditing = editingId === proj.id;
              const formattedDate = new Date(proj.updatedAt).toLocaleDateString([], {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
              });

              return (
                <div
                  key={proj.id}
                  className={`project-card ${isActive ? 'active' : ''}`}
                  onClick={() => handleOpenProject(proj.id)}
                >
                  <BuildPreviewImage
                    key={`${proj.id}-${thumbRevision}`}
                    localSrc={readProjectThumbnail(proj.id)}
                    alt={`Preview of ${proj.name}`}
                    testId={`project-thumb-${proj.id}`}
                  />
                  <div className="card-header">
                    {isEditing ? (
                      <div style={{ display: 'flex', gap: 6, width: '100%' }} onClick={(e) => e.stopPropagation()}>
                        <input
                          className="glass-input"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveRename(proj.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                        />
                        <button
                          className="glass-button active"
                          onClick={() => handleSaveRename(proj.id)}
                          style={{ padding: '4px 10px', minHeight: 'auto', minWidth: 'auto' }}
                        >
                          <Check size={14} />
                        </button>
                      </div>
                    ) : (
                      <div className="card-title">{proj.name}</div>
                    )}
                  </div>

                  <div className="card-meta">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="card-badge">
                        <Box size={12} />
                        {countLabel(proj.objects.length, 'part')}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Unit: {proj.unit}</span>
                      {isActive && (
                        <span style={{ fontSize: 10, background: 'var(--accent-primary)', color: '#ffffff', padding: '2px 6px', borderRadius: 4, fontWeight: 700 }}>
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <span>Modified: {formattedDate}</span>
                  </div>

                  <div className="card-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      className="primary"
                      onClick={() => handleOpenProject(proj.id)}
                      title="Open 3D Canvas Editor"
                    >
                      <Play size={13} />
                      <span>Open</span>
                    </button>

                    <button
                      onClick={() => handleStartRename(proj.id, proj.name)}
                      title="Rename"
                    >
                      <Edit2 size={13} />
                    </button>

                    <button
                      onClick={() => handleDuplicate(proj.id)}
                      title="Duplicate Project"
                    >
                      <Copy size={13} />
                    </button>

                    <button
                      onClick={(e) => handleShare(e, proj)}
                      title="Share project"
                      data-testid={`project-share-${proj.id}`}
                    >
                      <Share2 size={13} />
                    </button>

                    <button
                      onClick={(e) => handleExportJSON(e, proj)}
                      title="Download .json file"
                    >
                      <Download size={13} />
                    </button>

                    {projects.length > 1 && (
                      <button
                        className="danger"
                        onClick={() => handleDelete(proj.id, proj.name)}
                        title="Delete"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          </div>
        )}

        {homeTab === 'templates' && (
          <TemplatesPanel
            onStart={startTemplate}
            onPreview={(template) => setPreview({ kind: 'template', template })}
          />
        )}

        {/* PRESETS & PREFERENCES TAB */}
        {homeTab === 'presets' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            <div>
              <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8, color: 'var(--text-main)' }}>
                Application Theme & Preferences
              </h3>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>
                Customize your primary accent color, default units, viewport background, and snapping behaviors.
              </p>

              <div className="prefs-grid">
                {/* Primary Accent Color Selector */}
                <div className="prefs-card" style={{ gridColumn: 'span 1' }}>
                  <h4>
                    <Palette size={16} />
                    Primary Accent Color
                  </h4>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '-4px 0 6px' }}>
                    Personalize buttons, highlights, badges, and selection gizmos across the entire studio.
                  </p>
                  
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                    {ACCENT_COLOR_PRESETS.map((preset) => {
                      const isSelected = preferences.accentColor?.toLowerCase() === preset.color.toLowerCase();
                      return (
                        <button
                          key={preset.id}
                          className={`color-swatch-btn ${isSelected ? 'active' : ''}`}
                          onClick={() => updatePreferences({ accentColor: preset.color })}
                          style={{ backgroundColor: preset.color }}
                          title={`${preset.name} (${preset.color})`}
                        >
                          {isSelected && <Check size={14} color="#ffffff" strokeWidth={3} />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="prefs-row" style={{ marginTop: 8, borderTop: '1px solid var(--panel-border)', paddingTop: 10 }}>
                    <label>Custom Accent Color</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        type="color"
                        value={preferences.accentColor || '#d97706'}
                        onChange={(e) => updatePreferences({ accentColor: e.target.value })}
                        style={{ width: 36, height: 28, borderRadius: 6, border: 'none', cursor: 'pointer', background: 'none' }}
                      />
                      <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'monospace', fontWeight: 600 }}>
                        {preferences.accentColor}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Viewport Canvas Style */}
                <div className="prefs-card">
                  <h4>
                    <Box size={16} />
                    3D Canvas Background
                  </h4>
                  <div className="prefs-row">
                    <label>Background Studio Tone</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        type="color"
                        value={preferences.backgroundColor}
                        onChange={(e) => updatePreferences({ backgroundColor: e.target.value })}
                        style={{ width: 36, height: 28, borderRadius: 6, border: 'none', cursor: 'pointer', background: 'none' }}
                      />
                      <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                        {preferences.backgroundColor}
                      </span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                    {[
                      { color: '#f8fafc', name: 'Crisp White' },
                      { color: '#f1f5f9', name: 'Light Slate' },
                      { color: '#ffffff', name: 'Pure White' },
                      { color: '#e2e8f0', name: 'Studio Gray' },
                      { color: '#fef3c7', name: 'Warm Cream' },
                      { color: '#0f172a', name: 'Dark Studio' }
                    ].map(item => (
                      <button
                        key={item.color}
                        onClick={() => updatePreferences({ backgroundColor: item.color })}
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 6,
                          backgroundColor: item.color,
                          border: preferences.backgroundColor === item.color ? '2px solid var(--accent-primary)' : '1px solid #cbd5e1',
                          cursor: 'pointer',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
                        }}
                        title={item.name}
                      />
                    ))}
                  </div>
                </div>

                {/* Default Measurements */}
                <div className="prefs-card">
                  <h4>
                    <Sliders size={16} />
                    Default Units
                  </h4>
                  <div className="prefs-row">
                    <label>Measurement System</label>
                    <div style={{ display: 'flex', gap: 4, background: '#f1f5f9', padding: 3, borderRadius: 8, border: '1px solid #cbd5e1' }}>
                      {(['in', 'cm', 'mm'] as const).map(u => (
                        <button
                          key={u}
                          onClick={() => updatePreferences({ defaultUnit: u })}
                          style={{
                            background: preferences.defaultUnit === u ? 'var(--accent-primary)' : 'transparent',
                            color: preferences.defaultUnit === u ? '#ffffff' : 'var(--text-muted)',
                            border: 'none',
                            borderRadius: 6,
                            padding: '4px 12px',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          {u}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Snapping & Floor Defaults */}
                <div className="prefs-card">
                  <h4>
                    <Compass size={16} />
                    Physics & Grid Snapping
                  </h4>
                  <div className="prefs-row">
                    <label>Floor Collision Barrier</label>
                    <button
                      className={`glass-button ${preferences.defaultFloorEnabled ? 'active' : ''}`}
                      onClick={() => updatePreferences({ defaultFloorEnabled: !preferences.defaultFloorEnabled })}
                      style={{ padding: '4px 14px', minHeight: 'auto', fontSize: 12 }}
                    >
                      {preferences.defaultFloorEnabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>

                  <div className="prefs-row">
                    <label>Magnetic Snap by Default</label>
                    <button
                      className={`glass-button ${preferences.defaultSnapEnabled ? 'active' : ''}`}
                      onClick={() => updatePreferences({ defaultSnapEnabled: !preferences.defaultSnapEnabled })}
                      style={{ padding: '4px 14px', minHeight: 'auto', fontSize: 12 }}
                    >
                      {preferences.defaultSnapEnabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Standard Lumber Presets Reference */}
            <div>
              <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8, color: 'var(--text-main)' }}>
                Standard Wood & Sheet Stock Catalog
              </h3>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>
                Pre-configured standard cuts available directly inside the 3D editor sidebar.
              </p>

              <div className="projects-grid">
                {STANDARD_WOOD_PRESETS.map((preset) => (
                  <div key={preset.id} className="prefs-card">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{
                        width: 34,
                        height: 34,
                        borderRadius: 8,
                        background: 'var(--accent-primary-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--accent-primary)'
                      }}>
                        <Layers size={18} />
                      </div>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-main)' }}>{preset.label}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{preset.description}</div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--text-muted)', borderTop: '1px solid var(--panel-border)', paddingTop: 10 }}>
                      <span>L: <strong style={{ color: '#ef4444' }}>{inchFraction(preset.dimensions.length)}"</strong></span>
                      <span>W: <strong style={{ color: '#3b82f6' }}>{inchFraction(preset.dimensions.width)}"</strong></span>
                      <span>H: <strong style={{ color: '#10b981' }}>{inchFraction(preset.dimensions.height)}"</strong></span>
                      <span>Finish: <strong style={{ color: 'var(--accent-primary)' }}>{preset.material.name}</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* PROFILE TAB */}
        {homeTab === 'profile' && <ProfilePanel />}

        {homeTab === 'community' && (
          <CommunityPanel
            token={authToken}
            signedIn={signedIn}
            syncAvailable={serverConfigured || syncServerConfigured()}
            refreshKey={communityRefreshKey}
            onOpenPlan={openCommunityPlan}
            onPreviewPlan={previewCommunityPlan}
            onImportPayload={importPastedPayload}
            onToast={showToast}
          />
        )}

        {/* TUTORIALS TAB */}
        {homeTab === 'tutorials' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div>
              <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8, color: 'var(--text-main)' }}>
                Mastering The Workbench
              </h3>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>
                Quick tips and gestures for building realistic woodworking mockups on iPhone and iPad.
              </p>
            </div>

            <div className="tutorials-grid">
              <div className="tutorial-card">
                <div className="step-num">1</div>
                <div>
                  <h4>Start with Shapes & Standard Cuts</h4>
                  <p>Open Add in the editor for boxes, boards, dowels, and plywood or MDF sheets. Or start a project from Templates.</p>
                </div>
              </div>

              <div className="tutorial-card">
                <div className="step-num">2</div>
                <div>
                  <h4>Color-Coded 3D Gizmos</h4>
                  <p>Select any piece to reveal Red (X), Green (Y), and Blue (Z) handles. Switch between Move, Grab Resize, and Rotate modes in the top toolbar.</p>
                </div>
              </div>

              <div className="tutorial-card">
                <div className="step-num">3</div>
                <div>
                  <h4>Transparent Floor Barrier</h4>
                  <p>The ground plane keeps stock from falling below the shop floor (Y ≥ 0).</p>
                </div>
              </div>

              <div className="tutorial-card">
                <div className="step-num">4</div>
                <div>
                  <h4>Magnetic Surface Snapping</h4>
                  <p>Turn on Magnet mode to snap faces together and align edges when shapes get close.</p>
                </div>
              </div>

              <div className="tutorial-card">
                <div className="step-num">5</div>
                <div>
                  <h4>Procedural Wood & Stains</h4>
                  <p>Select any part, then paint it with the color wheel or apply a wood such as oak, walnut, birch, pine, or plywood.</p>
                </div>
              </div>

              <div className="tutorial-card">
                <div className="step-num">6</div>
                <div>
                  <h4>Generate Cut Lists & Share</h4>
                  <p>Open Cut List for exact stock sizes, then Share to copy a payload, export JSON, or publish to Community.</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <div className="home-fab-bar" data-testid="home-fab-bar">
        <button
          type="button"
          className="home-fab-import"
          onClick={() => setIsImportSheetOpen(true)}
          title="Import project JSON"
          aria-label="Import project JSON"
          data-testid="home-fab-import"
        >
          <Upload size={20} />
        </button>
        <button
          type="button"
          className="home-fab-create"
          onClick={handleCreateNew}
          title="New Project"
          aria-label="New Project"
          data-testid="home-fab-create"
        >
          <Plus size={20} />
          <span>New Project</span>
        </button>
      </div>

      <NewProjectSheet
        open={isNewProjectOpen}
        onClose={() => setIsNewProjectOpen(false)}
        onCreated={() => setView('editor')}
      />

      <ShareSheet
        project={shareProject}
        onClose={() => setShareProject(null)}
        signedIn={signedIn}
        syncAvailable={serverConfigured || syncServerConfigured()}
        authToken={authToken}
        onPublished={() => {
          refreshCommunity();
          showToast('Published to Community');
        }}
      />

      {preview?.kind === 'template' && (
        <TemplatePreviewSheet
          title={preview.template.name}
          description={preview.template.description}
          badge={preview.template.category}
          rows={previewRows(preview.template.objects.map((object, index) => ({ ...object, id: `${preview.template.id}-${index}` })), preferences.defaultUnit)}
          startLabel="Start project"
          onClose={() => setPreview(null)}
          onStart={() => startTemplate(preview.template.id)}
        />
      )}

      {preview?.kind === 'community' && (
        <CommunityPlanDetailSheet
          summary={preview.summary}
          detail={preview.detail}
          token={authToken}
          rows={preview.detail
            ? previewRows(preview.detail.project.objects, preview.detail.project.unit)
            : []}
          onClose={() => setPreview(null)}
          onOpenCopy={() => {
            if (preview.detail) openCommunityPlan(preview.detail);
            else void fetchCommunityPlan(preview.summary.id, authToken).then(({ plan }) => openCommunityPlan(plan));
          }}
          onToast={showToast}
        />
      )}

      {isImportSheetOpen && (
        <div
          className="home-import-backdrop"
          onClick={() => setIsImportSheetOpen(false)}
          data-testid="import-sheet-backdrop"
        >
          <div
            className="home-import-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-sheet-title"
            onClick={(event) => event.stopPropagation()}
            data-testid="import-sheet"
          >
            <div className="home-import-sheet-header">
              <h2 id="import-sheet-title">Import JSON</h2>
              <button
                type="button"
                className="home-import-sheet-close"
                onClick={() => setIsImportSheetOpen(false)}
                aria-label="Close import"
                data-testid="import-sheet-close"
              >
                <X size={20} />
              </button>
            </div>
            <p className="home-import-sheet-copy">
              Choose a project or backup file (.json) from Files or iCloud Drive. A backup restores every project in it.
            </p>
            <button
              type="button"
              className="glass-button active home-import-sheet-pick"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={18} />
              <span>Choose JSON file</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
