import React from 'react';
import { Box } from 'lucide-react';
import { communityMediaUrl } from '../../sync/communityClient';

interface BuildPreviewImageProps {
  /** Local data URL from project thumbnails. */
  localSrc?: string | null;
  /** R2 object key for published plan previews / photos. */
  remoteKey?: string | null;
  alt: string;
  className?: string;
  testId?: string;
}

export const BuildPreviewImage: React.FC<BuildPreviewImageProps> = ({
  localSrc,
  remoteKey,
  alt,
  className = 'build-preview-image',
  testId,
}) => {
  const src = localSrc || (remoteKey ? communityMediaUrl(remoteKey) : null);
  if (!src) {
    return (
      <div className={`build-preview-placeholder ${className}`} data-testid={testId} aria-hidden>
        <Box size={28} />
      </div>
    );
  }
  return (
    <img
      className={className}
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      data-testid={testId}
    />
  );
};