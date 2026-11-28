import React, { useRef, useState } from 'react';
import { ImagePlus, Trash2, X } from 'lucide-react';
import { BuildPreviewImage } from '../ui/BuildPreviewImage';
import type { CommunityPlanPhoto, CommunityPlanSummary } from '../../sync/community/types';
import {
  communityMediaUrl,
  deletePlanPhoto,
  fetchCommunityPlan,
  uploadPlanPhoto,
} from '../../sync/communityClient';
import { filesToResizedJpegBlobs } from '../../utils/imageResize';
import { COMMUNITY_MAX_PHOTOS_PER_PLAN } from '../../sync/community/types';

export const ManagePlanPhotosSheet: React.FC<{
  plan: CommunityPlanSummary;
  token: string;
  onClose: () => void;
  onChanged: () => void;
  onToast: (message: string) => void;
}> = ({ plan, token, onClose, onChanged, onToast }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [photos, setPhotos] = useState<CommunityPlanPhoto[]>([]);

  React.useEffect(() => {
    void fetchCommunityPlan(plan.id, token).then(({ plan: detail }) => setPhotos(detail.photos));
  }, [plan.id, token]);

  const remaining = COMMUNITY_MAX_PHOTOS_PER_PLAN - photos.length;

  return (
    <div className="home-import-backdrop" onClick={onClose} data-testid="manage-photos-backdrop">
      <div
        className="home-import-sheet share-sheet"
        role="dialog"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
        data-testid="manage-photos-sheet"
      >
        <div className="home-import-sheet-header">
          <h2>Build photos</h2>
          <button type="button" className="home-import-sheet-close" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <p className="home-import-sheet-copy">
          Add up to {COMMUNITY_MAX_PHOTOS_PER_PLAN} photos of the finished piece. The 3D preview stays on the card.
        </p>

        <BuildPreviewImage remoteKey={plan.previewImageKey} alt={plan.title} />

        <div className="community-photo-manage-list">
          {photos.map((photo) => (
            <figure key={photo.id} className="community-photo-thumb">
              <img src={communityMediaUrl(photo.objectKey)} alt="" />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => {
                  setBusy(true);
                  void deletePlanPhoto(token, plan.id, photo.id).then(() => {
                    setPhotos((list) => list.filter((item) => item.id !== photo.id));
                    onChanged();
                    onToast('Photo removed.');
                  }).catch((error: unknown) => {
                    onToast(error instanceof Error ? error.message : 'Could not remove that photo.');
                  }).finally(() => setBusy(false));
                }}
              >
                <Trash2 size={14} />
              </button>
            </figure>
          ))}
        </div>

        {remaining > 0 && (
          <>
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(event) => {
                const files = event.target.files;
                if (!files?.length) return;
                setBusy(true);
                void filesToResizedJpegBlobs(files).then(async (blobs) => {
                  const slice = blobs.slice(0, remaining);
                  for (const blob of slice) {
                    const { photo } = await uploadPlanPhoto(token, plan.id, blob);
                    setPhotos((list) => [...list, photo]);
                  }
                  onChanged();
                  onToast(slice.length === 1 ? 'Photo added.' : `${slice.length} photos added.`);
                }).catch((error: unknown) => {
                  onToast(error instanceof Error ? error.message : 'Could not add photos.');
                }).finally(() => {
                  setBusy(false);
                  if (inputRef.current) inputRef.current.value = '';
                });
              }}
            />
            <button
              type="button"
              className="glass-button home-import-sheet-pick"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
            >
              <ImagePlus size={18} />
              <span>{busy ? 'Uploading…' : 'Add from Photos'}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};