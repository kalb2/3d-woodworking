import React, { useEffect, useRef, useState } from 'react';
import { Box } from 'lucide-react';
import { useProjectStore } from './state/useProjectStore';
import { useAccountStore } from './state/useAccountStore';
import { useAppStore } from './state/useAppStore';
import { useIsPhone } from './hooks/useIsPhone';
import { FurnitureCanvas } from './components/viewport/FurnitureCanvas';
import { IPadHeader } from './components/layout/iPadHeader';
import { OverlayLaunchTab } from './components/layout/OverlayChrome';
import {
  PhoneBottomSheet,
  PhoneCanvasHeader,
  PhoneMenuSheet,
} from './components/layout/PhoneCanvasChrome';
import { SidebarNav } from './components/sidebar/SidebarNav';
import { ObjectInspector } from './components/inspector/ObjectInspector';
import { CutListDrawer } from './components/modals/CutListDrawer';
import { BuiltInSheet } from './builtins/BuiltInSheet';
import { GroupBar } from './components/layout/GroupBar';
import { MeasureAimGuide, MeasureBar } from './measure/MeasureBar';
import { useMeasure } from './measure/useMeasure';
import { HoleModeBar } from './components/layout/HoleModeBar';
import { useUndoShortcuts } from './components/layout/UndoRedoButtons';
import { HomeScreen } from './components/home/HomeScreen';
import { SaveErrorBanner } from './components/layout/SaveErrorBanner';
import { TransformMenu } from './components/layout/TransformMenu';
import { ShareSheet } from './components/share/ShareSheet';
import { syncServerConfigured } from './sync/client';
import { captureProjectThumbnail } from './utils/projectThumbnail';
import { JoinSheet } from './joinery/JoinSheet';
import { DescribeSheet } from './ai/DescribeSheet';
import { PaywallSheet } from './components/plus/PaywallSheet';
import { PlusNotice } from './components/plus/PlusNotice';
import { usePlusStore } from './plus/usePlusStore';
import { startPlusAutoRefresh } from './plus/autoRefresh';

export const App: React.FC = () => {
  useUndoShortcuts();
  const { loadProjects, selectedObjectId, projects, activeProjectId } = useProjectStore();
  const loadSession = useAccountStore((state) => state.loadSession);
  const authToken = useAccountStore((state) => state.token);
  const signedIn = useAccountStore((state) => state.status === 'signed-in');
  const serverConfigured = useAccountStore((state) => state.serverConfigured);
  const {
    currentView,
    loadPreferences,
    overlays,
    openOverlay,
    setSidebarPanel,
    resetOverlaysForLayout,
    setOverlayOpen,
    dismissOverlays,
  } = useAppStore();
  const isPhone = useIsPhone();
  const [isCutListOpen, setIsCutListOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const prevView = useRef(currentView);
  const activeProject = projects.find((project) => project.id === activeProjectId) ?? null;

  useEffect(() => {
    if (prevView.current === 'editor' && currentView === 'home' && activeProject) {
      queueMicrotask(() => captureProjectThumbnail(activeProject));
    }
    prevView.current = currentView;
  }, [currentView, activeProject]);

  useEffect(() => {
    if (currentView !== 'editor' || !activeProject) return;
    const handle = window.setTimeout(() => captureProjectThumbnail(activeProject), 2500);
    return () => clearTimeout(handle);
  }, [currentView, activeProject?.id, activeProject?.updatedAt]);

  useEffect(() => {
    loadProjects();
    loadPreferences();
    void loadSession();
    void usePlusStore.getState().init();
  }, [loadProjects, loadPreferences, loadSession]);

  // Plus follows StoreKit while the app is open: foreground and transaction updates (read-only, no restore).
  useEffect(() => startPlusAutoRefresh(), []);

  // Debug builds launched with WB_AI_SELFTEST=1 run one on-device Describe it check (logs only).
  useEffect(() => {
    void import('./native/onDeviceAi').then(async (m) => {
      const bridge = m.onDeviceBridge();
      if (!bridge || !(await m.aiSelfTestRequested())) return;
      const { runAiSelfTest } = await import('./ai/selfTest');
      await runAiSelfTest(bridge);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (currentView !== 'editor') return;
    resetOverlaysForLayout(isPhone);
  }, [currentView, isPhone, resetOverlaysForLayout]);

  useEffect(() => {
    if (currentView !== 'editor' || !isPhone || selectedObjectId) return;
    setOverlayOpen('materials', false);
  }, [selectedObjectId, isPhone, currentView, setOverlayOpen]);

  if (currentView === 'home') {
    return (
      <>
        <HomeScreen />
        <SaveErrorBanner />
        <PaywallSheet />
        <PlusNotice />
      </>
    );
  }

  const anyOverlayOpen =
    overlays.sidebar ||
    overlays.inspector ||
    overlays.materials ||
    overlays.tools ||
    overlays.menu ||
    overlays.settings;
  const showDesktopLaunchers = !isPhone;

  return (
    <div className={`editor-root${isPhone ? ' is-phone' : ''}`}>
      <SaveErrorBanner />
      {/* 3D Furniture Viewport */}
      <FurnitureCanvas />

      {anyOverlayOpen && (
        <div
          className="overlay-backdrop"
          data-testid="overlay-backdrop"
          onPointerUp={(event) => {
            event.preventDefault();
            event.stopPropagation();
            dismissOverlays();
          }}
        />
      )}

      {isPhone ? (
        <PhoneCanvasHeader />
      ) : (
        <IPadHeader
          onOpenCutList={() => setIsCutListOpen(true)}
          onShareProject={() => setIsShareOpen(true)}
        />
      )}

      {isPhone && (
        <>
          <PhoneBottomSheet>
            <SidebarNav />
            <ObjectInspector />
          </PhoneBottomSheet>
          <PhoneMenuSheet
            onOpenCutList={() => setIsCutListOpen(true)}
            onShareProject={() => setIsShareOpen(true)}
          />
        </>
      )}

      {showDesktopLaunchers && !overlays.sidebar && (
        <OverlayLaunchTab
          label="Shapes"
          icon={<Box size={16} color="#e09f3e" />}
          placement="left"
          onOpen={() => {
            setSidebarPanel('shapes');
            openOverlay('sidebar', isPhone);
          }}
        />
      )}


      {!isPhone && (
        <>
          <SidebarNav />
          <ObjectInspector />
        </>
      )}

      <TransformMenu />

      <BuiltInSheet />
      <JoinSheet />
      <DescribeSheet />
      <MeasureOrGroupBar />
      <HoleModeBar />

      <CutListDrawer
        isOpen={isCutListOpen}
        onClose={() => setIsCutListOpen(false)}
      />

      <ShareSheet
        project={isShareOpen ? (projects.find((project) => project.id === activeProjectId) ?? null) : null}
        onClose={() => setIsShareOpen(false)}
        signedIn={signedIn}
        syncAvailable={serverConfigured || syncServerConfigured()}
        authToken={authToken}
      />
      <PaywallSheet />
      <PlusNotice />
    </div>
  );
};

export default App;

/** The tape measure (or a selected dimension) takes the top bar; otherwise groups. */
function MeasureOrGroupBar() {
  const busy = useMeasure((m) => m.active || Boolean(m.selectedId));
  return busy ? <><MeasureBar /><MeasureAimGuide /></> : <GroupBar />;
}
