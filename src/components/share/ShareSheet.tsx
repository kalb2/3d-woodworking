import React, { useState } from 'react';
import { Check, Copy, Download, Share2, Users, X } from 'lucide-react';
import type { FurnitureProject } from '../../types/furniture';
import { copyProjectToClipboard, exportProjectJSON } from '../../utils/exportUtils';
import { saveMessage } from '../../native/fileExport';
import { canUseSystemShare, systemShareProject } from '../../utils/share';
import { PublishCommunitySheet } from './PublishCommunitySheet';

interface ShareSheetProps {
  project: FurnitureProject | null;
  onClose: () => void;
  onPublished?: () => void;
  signedIn: boolean;
  syncAvailable: boolean;
  authToken: string | null;
}

export const ShareSheet: React.FC<ShareSheetProps> = ({
  project,
  onClose,
  onPublished,
  signedIn,
  syncAvailable,
  authToken,
}) => {
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);

  if (!project) return null;

  const flash = (message: string) => {
    setNotice(message);
  };

  return (
    <>
      <div
        className="home-import-backdrop"
        onClick={onClose}
        data-testid="share-sheet-backdrop"
      >
        <div
          className="home-import-sheet share-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-sheet-title"
          onClick={(event) => event.stopPropagation()}
          data-testid="share-sheet"
        >
          <div className="home-import-sheet-header">
            <h2 id="share-sheet-title">Share “{project.name}”</h2>
            <button
              type="button"
              className="home-import-sheet-close"
              onClick={onClose}
              aria-label="Close share"
              data-testid="share-sheet-close"
            >
              <X size={20} />
            </button>
          </div>

          <p className="home-import-sheet-copy">
            Copy or export the project file, or publish a public plan for Community when you are signed in.
          </p>

          {notice && <div className="share-sheet-notice" data-testid="share-sheet-notice">{notice}</div>}

          <button
            type="button"
            className="glass-button active home-import-sheet-pick"
            data-testid="share-copy"
            onClick={() => {
              void copyProjectToClipboard(project).then((ok) => {
                setCopied(ok);
                flash(ok ? 'Share payload copied.' : 'Could not copy the payload.');
              });
            }}
          >
            {copied ? <Check size={18} /> : <Copy size={18} />}
            <span>{copied ? 'Copied' : 'Copy share payload'}</span>
          </button>

          <button
            type="button"
            className="glass-button home-import-sheet-pick"
            data-testid="share-download"
            onClick={() => {
              void exportProjectJSON(project).then((result) => {
                flash(result === 'shared' ? 'Project file sent.' : saveMessage(result, `${project.name}.json`));
              });
            }}
          >
            <Download size={18} />
            <span>Save project file</span>
          </button>

          <button
            type="button"
            className="glass-button home-import-sheet-pick"
            data-testid="share-system"
            onClick={() => {
              if (!canUseSystemShare()) {
                flash('System share is not available here. Copy the payload instead.');
                return;
              }
              void systemShareProject(project).then((result) => {
                if (result === 'shared') flash('Sent through the system share sheet.');
                else if (result === 'failed') flash('System share failed. Copy the payload instead.');
                else if (result === 'unavailable') flash('System share is not available here.');
              });
            }}
          >
            <Share2 size={18} />
            <span>{canUseSystemShare() ? 'System share…' : 'System share unavailable'}</span>
          </button>

          <button
            type="button"
            className="glass-button home-import-sheet-pick"
            data-testid="share-publish-community"
            onClick={() => {
              if (!syncAvailable) {
                flash('Community needs cloud sync. Set up Profile first.');
                return;
              }
              if (!signedIn || !authToken) {
                flash('Sign in from Profile to publish to Community.');
                return;
              }
              setPublishOpen(true);
            }}
          >
            <Users size={18} />
            <span>Publish to Community</span>
          </button>
        </div>
      </div>

      {publishOpen && authToken && (
        <PublishCommunitySheet
          project={project}
          token={authToken}
          onClose={() => setPublishOpen(false)}
          onPublished={() => onPublished?.()}
          onNotice={flash}
        />
      )}
    </>
  );
};