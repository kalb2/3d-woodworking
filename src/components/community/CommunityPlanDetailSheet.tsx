import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Flag, Play, X } from 'lucide-react';
import { BuildPreviewImage } from '../ui/BuildPreviewImage';
import type { CommunityPlanDetail, CommunityPlanSummary } from '../../sync/community/types';
import { REPORT_REASONS } from '../../sync/community/types';
import { communityMediaUrl, reportPlanPhoto } from '../../sync/communityClient';

export const CommunityPlanDetailSheet: React.FC<{
  summary: CommunityPlanSummary;
  detail?: CommunityPlanDetail | null;
  token: string | null;
  rows: Array<{ id: string; name: string; shape: string; size: string }>;
  onClose: () => void;
  onOpenCopy: () => void;
  onToast: (message: string) => void;
}> = ({ summary, detail, token, rows, onClose, onOpenCopy, onToast }) => {
  const photos = detail?.photos ?? [];
  const [photoIndex, setPhotoIndex] = useState(0);
  const [reportPhotoId, setReportPhotoId] = useState<string | null>(null);

  const activePhoto = photos[photoIndex];

  return (
    <div className="home-import-backdrop" onClick={onClose} data-testid="community-detail-backdrop">
      <div
        className="home-import-sheet template-preview community-detail-sheet"
        role="dialog"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
        data-testid="community-detail-sheet"
      >
        <div className="home-import-sheet-header">
          <h2>{summary.title}</h2>
          <button type="button" className="home-import-sheet-close" onClick={onClose} aria-label="Close preview">
            <X size={20} />
          </button>
        </div>
        <p className="home-import-sheet-copy">{summary.description || `By ${summary.creatorName}`}</p>

        <BuildPreviewImage
          remoteKey={summary.previewImageKey}
          alt={`3D preview of ${summary.title}`}
          testId="community-detail-3d-preview"
        />

        {photos.length > 0 && (
          <section className="community-photo-gallery" data-testid="community-photo-gallery">
            <div className="community-gallery-head">
              <strong>Build photos</strong>
              {photos.length > 1 && (
                <span>{photoIndex + 1} / {photos.length}</span>
              )}
            </div>
            <div className="community-gallery-stage">
              {photos.length > 1 && (
                <button type="button" aria-label="Previous photo" onClick={() => setPhotoIndex((i) => (i + photos.length - 1) % photos.length)}>
                  <ChevronLeft size={18} />
                </button>
              )}
              <img src={communityMediaUrl(activePhoto.objectKey)} alt="Build photo" className="community-gallery-photo" />
              {photos.length > 1 && (
                <button type="button" aria-label="Next photo" onClick={() => setPhotoIndex((i) => (i + 1) % photos.length)}>
                  <ChevronRight size={18} />
                </button>
              )}
            </div>
            <button
              type="button"
              className="community-text-button"
              onClick={() => setReportPhotoId(activePhoto.id)}
            >
              <Flag size={14} />
              <span>Report this photo</span>
            </button>
          </section>
        )}

        <ul className="template-preview-list">
          {rows.map((row) => (
            <li key={row.id}>
              <strong>{row.name}</strong>
              <span>{row.shape}</span>
              <span>{row.size}</span>
            </li>
          ))}
        </ul>

        <button type="button" className="glass-button active home-import-sheet-pick" onClick={onOpenCopy}>
          <Play size={18} />
          <span>Open copy</span>
        </button>
      </div>

      {reportPhotoId && (
        <section className="community-inline-sheet community-detail-report" data-testid="community-photo-report">
          <p>Why are you reporting this photo?</p>
          <div className="community-report-reasons">
            {REPORT_REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                onClick={() => {
                  void reportPlanPhoto(token, summary.id, reportPhotoId, reason).then(() => {
                    onToast('Report sent. Thanks.');
                    setReportPhotoId(null);
                  }).catch((error: unknown) => {
                    onToast(error instanceof Error ? error.message : 'Could not send that report.');
                  });
                }}
              >
                {reason}
              </button>
            ))}
          </div>
          <button type="button" className="community-text-button" onClick={() => setReportPhotoId(null)}>Cancel</button>
        </section>
      )}
    </div>
  );
};