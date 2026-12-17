import React, { useEffect, useState } from 'react';
import { Leaf } from 'lucide-react';
import type { MediaImageVariants } from '../types.ts';

interface ResilientImageProps {
  src?: string;
  variants?: MediaImageVariants;
  sizes?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  style?: React.CSSProperties;
  priority?: boolean;
}

export const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  variants,
  sizes = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw',
  alt,
  className = 'w-full h-full object-cover',
  fallbackLabel,
  style,
  priority = false,
}) => {
  const effectiveSrc = src || variants?.detail || variants?.card || variants?.highRes || variants?.thumbnail;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [effectiveSrc]);

  if (!effectiveSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[var(--ku-primary-soft)] dark:bg-slate-800 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Leaf className="h-8 w-8 mb-2 stroke-[1.5] opacity-80" />
        <span className="text-xs font-medium text-[var(--ku-text)] line-clamp-2 max-w-[180px]">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  const webpSrcSet = [
    variants?.mobile ? `${variants.mobile} 480w` : '',
    variants?.card ? `${variants.card} 600w` : '',
    variants?.detail ? `${variants.detail} 1200w` : '',
    variants?.highRes ? `${variants.highRes} 1800w` : '',
  ]
    .filter(Boolean)
    .join(', ');

  if (variants && (variants.avifUrl || webpSrcSet)) {
    return (
      <picture className="block w-full h-full">
        {variants.avifUrl && <source type="image/avif" srcSet={variants.avifUrl} />}
        {webpSrcSet && <source type="image/webp" srcSet={webpSrcSet} sizes={sizes} />}
        <img
          src={effectiveSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={className}
          style={style}
          loading={priority ? 'eager' : 'lazy'}
          decoding={priority ? 'sync' : 'async'}
          fetchPriority={priority ? 'high' : 'auto'}
        />
      </picture>
    );
  }

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      style={style}
      loading={priority ? 'eager' : 'lazy'}
      decoding={priority ? 'sync' : 'async'}
      fetchPriority={priority ? 'high' : 'auto'}
    />
  );
};
