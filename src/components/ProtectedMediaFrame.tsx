import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, Shield } from 'lucide-react';
import { ClpMotionImage, type ClpImageMotion } from './ClpMotionImage';

interface ProtectedMediaFrameProps {
  src: string;
  alt: string;
  title: string;
  watermarkLabel?: string;
  watermarkEnabled?: boolean;
  motion?: ClpImageMotion;
  priority?: boolean;
  aspectRatio?: string;
  className?: string;
  imgClassName?: string;
  onProtectionNotice?: (message: string) => void;
  showCornerMark?: boolean;
}

export function ProtectedMediaFrame({
  src,
  alt,
  title,
  watermarkLabel = '© CLP Design Labs · Protected Original',
  watermarkEnabled = true,
  motion = 'reveal',
  priority = false,
  aspectRatio = '',
  className = '',
  imgClassName = '',
  onProtectionNotice,
  showCornerMark = true,
}: ProtectedMediaFrameProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  const handleContextMenu = (e: React.MouseEvent) => {
    if (!watermarkEnabled) return;
    e.preventDefault();
    onProtectionNotice?.(`Protected artwork: ${watermarkLabel}. Licensing inquiry required for reproduction.`);
  };

  const handleDragStart = (e: React.DragEvent) => {
    if (!watermarkEnabled) return;
    e.preventDefault();
  };

  return (
    <div
      className={`relative overflow-hidden drm-protected-frame ${className}`}
      style={{ backgroundColor: 'var(--bg-subtle)' }}
      onContextMenu={handleContextMenu}
      onDragStart={handleDragStart}
    >
      {!src ? (
        <div
          className="w-full h-full"
          style={{ backgroundColor: 'var(--stage-bg)' }}
          aria-hidden="true"
        />
      ) : !hasError ? (
        <ClpMotionImage
          src={src}
          alt={alt}
          motion={motion}
          priority={priority}
          aspectRatio={aspectRatio}
          roundedClassName="rounded-none"
          className="w-full h-full"
          imgClassName={imgClassName}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setHasError(true)}
        />
      ) : (
        <div
          className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-2"
          style={{
            background:
              'linear-gradient(135deg, var(--bg-surface) 0%, var(--bg-subtle) 100%)',
            color: 'var(--text-muted)',
          }}
          role="img"
          aria-label={alt}
        >
          <ImageIcon className="w-7 h-7 opacity-60" aria-hidden="true" />
          <span className="text-sm font-semibold" style={{ color: 'var(--clp-ink)' }}>
            {title}
          </span>
          <span className="clp-muted !text-xs opacity-75">External artwork frame</span>
        </div>
      )}

      {/* Protective transparent glass shield preventing direct drag/save */}
      {watermarkEnabled && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none select-none"
        >
          {showCornerMark && (
            <div
              className="absolute bottom-2.5 right-3 flex items-center gap-1.5 px-2.5 py-1 clp-mono !text-[11px] font-medium tracking-wide theme-section-overlay"
              style={{
                borderRadius: 'var(--radius-control)',
                color: 'var(--overlay-text)',
              }}
            >
              <Shield className="w-3 h-3 shrink-0" style={{ color: 'var(--overlay-icon-color)' }} />
              <span className="truncate max-w-[200px]">{watermarkLabel}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
