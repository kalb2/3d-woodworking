import React, { useState } from 'react';
import { Loader2, Users, X } from 'lucide-react';
import type { FurnitureProject } from '../../types/furniture';
import { publishCommunityPlan, uploadPlanPreview } from '../../sync/communityClient';
import { captureProjectThumbnail, projectThumbnailBlob } from '../../utils/projectThumbnail';
import { COMMUNITY_DESC_MAX, COMMUNITY_TITLE_MAX } from '../../sync/community/types';

interface PublishCommunitySheetProps {
  project: FurnitureProject;
  token: string;
  onClose: () => void;
  onPublished: () => void;
  onNotice: (message: string) => void;
}

export const PublishCommunitySheet: React.FC<PublishCommunitySheetProps> = ({
  project,
  token,
  onClose,
  onPublished,
  onNotice,
}) => {
  const [title, setTitle] = useState(project.name.slice(0, COMMUNITY_TITLE_MAX));
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <div className="home-import-backdrop" onClick={onClose} data-testid="publish-community-backdrop">
      <div
        className="home-import-sheet share-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="publish-community-title"
        onClick={(event) => event.stopPropagation()}
        data-testid="publish-community-sheet"
      >
        <div className="home-import-sheet-header">
          <h2 id="publish-community-title">Publish to Community</h2>
          <button type="button" className="home-import-sheet-close" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <p className="home-import-sheet-copy">
          Anyone signed in can browse public plans. You can remove yours anytime from Community → My published plans.
        </p>
        <label className="community-field">
          <span>Title</span>
          <input
            value={title}
            maxLength={COMMUNITY_TITLE_MAX}
            onChange={(event) => setTitle(event.target.value)}
            data-testid="publish-community-title-input"
          />
        </label>
        <label className="community-field">
          <span>Short description</span>
          <textarea
            value={description}
            maxLength={COMMUNITY_DESC_MAX}
            rows={3}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What is this build for?"
            data-testid="publish-community-description-input"
          />
        </label>
        <button
          type="button"
          className="glass-button active home-import-sheet-pick"
          disabled={busy || !title.trim()}
          data-testid="publish-community-submit"
          onClick={() => {
            setBusy(true);
            void (async () => {
              try {
                const { plan } = await publishCommunityPlan(token, {
                  title: title.trim(),
                  description: description.trim(),
                  project,
                });
                captureProjectThumbnail(project);
                const blob = await projectThumbnailBlob(project.id);
                if (blob) {
                  try {
                    await uploadPlanPreview(token, plan.id, blob);
                  } catch {
                    onNotice('Published, but the preview image did not upload.');
                    onPublished();
                    onClose();
                    return;
                  }
                }
                onPublished();
                onClose();
                onNotice('Published to Community.');
              } catch (error: unknown) {
                onNotice(error instanceof Error ? error.message : 'Could not publish this plan.');
              } finally {
                setBusy(false);
              }
            })();
          }}
        >
          {busy ? <Loader2 size={18} className="community-spinner" /> : <Users size={18} />}
          <span>{busy ? 'Publishing…' : 'Publish public plan'}</span>
        </button>
      </div>
    </div>
  );
};