import React, { useEffect, useRef, useState } from 'react';

export type ClpImageMotion = 'ambient' | 'reveal' | 'interactive' | 'static';

export interface ClpMotionImageProps {
  src: string;
  alt: string;
  motion?: ClpImageMotion;
  aspectRatio?: string; // e.g., "aspect-[16/9]", "aspect-[4/3]", "aspect-square"
  className?: string;
  imgClassName?: string;
  roundedClassName?: string;
  priority?: boolean;
  referrerPolicy?: React.HTMLAttributeReferrerPolicy;
  draggable?: boolean;
  onError?: () => void;
}

export const ClpMotionImage: React.FC<ClpMotionImageProps> = ({
  src,
  alt,
  motion = 'reveal',
  aspectRatio = 'aspect-[16/10]',
  className = '',
  imgClassName = '',
  roundedClassName = 'rounded-2xl',
  priority = false,
  referrerPolicy,
  draggable,
  onError,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [isVisible, setIsVisible] = useState(motion !== 'reveal');
  const [isLoaded, setIsLoaded] = useState(false);

  // Sync load state when src changes or image is already cached in browser
  useEffect(() => {
    const imgEl = imgRef.current;
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      setIsLoaded(true);
    } else {
      setIsLoaded(false);
    }
  }, [src]);

  // Scroll-triggered viewport detection for organic reveal mode
  useEffect(() => {
    if (motion !== 'reveal') {
      setIsVisible(true);
      return;
    }

    const node = containerRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -40px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [motion]);

  const motionClass =
    motion === 'ambient'
      ? 'clp-img-ambient'
      : motion === 'reveal'
        ? 'clp-img-reveal'
        : motion === 'interactive'
          ? 'clp-img-interactive'
          : '';

  return (
    <div
      ref={containerRef}
      className={`group relative overflow-hidden ${roundedClassName} bg-[var(--clp-surface-card)] ${aspectRatio} ${className}`}
    >
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy={referrerPolicy}
        draggable={draggable}
        onLoad={() => setIsLoaded(true)}
        onError={onError}
        data-visible={isVisible && isLoaded}
        className={`h-full w-full object-cover ${motionClass} ${
          motion !== 'reveal'
            ? `transition-opacity duration-500 ${isLoaded ? 'opacity-100' : 'opacity-0'}`
            : ''
        } ${imgClassName}`}
      />

      {/* Subtle theme-aware colour splash sheen for interactive cards */}
      {motion === 'interactive' && (
        <div className="clp-img-sheen absolute inset-0" aria-hidden="true" />
      )}
    </div>
  );
};
