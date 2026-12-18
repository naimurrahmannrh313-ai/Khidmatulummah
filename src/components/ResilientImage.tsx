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

export function resolveAppAssetUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (/^(https?:|data:|blob:|\/\/)/i.test(trimmed)) {
    return trimmed;
  }
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  if (normalizedBase !== '/' && trimmed.startsWith(normalizedBase)) {
    return trimmed;
  }
  if (
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/') ||
    trimmed === '/icon.svg' ||
    trimmed === '/apple-touch-icon.png' ||
    trimmed.startsWith('/pwa-')
  ) {
    return `${normalizedBase}${trimmed.slice(1)}`;
  }
  return trimmed;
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
  const effectiveSrc = resolveAppAssetUrl(
    src || variants?.detail || variants?.card || variants?.highRes || variants?.thumbnail
  );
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

  const avifSrc = resolveAppAssetUrl(variants?.avifUrl);
  const mobileSrc = resolveAppAssetUrl(variants?.mobile);
  const cardSrc = resolveAppAssetUrl(variants?.card);
  const detailSrc = resolveAppAssetUrl(variants?.detail);
  const highResSrc = resolveAppAssetUrl(variants?.highRes);

  const webpSrcSet = [
    mobileSrc ? `${mobileSrc} 480w` : '',
    cardSrc ? `${cardSrc} 600w` : '',
    detailSrc ? `${detailSrc} 1200w` : '',
    highResSrc ? `${highResSrc} 1800w` : '',
  ]
    .filter(Boolean)
    .join(', ');

  if (variants && (avifSrc || webpSrcSet)) {
    return (
      <picture className="block w-full h-full">
        {avifSrc && <source type="image/avif" srcSet={avifSrc} />}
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
