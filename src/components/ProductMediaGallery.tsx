import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Expand,
  Film,
  Image as ImageIcon,
  Pause,
  Play,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  CustomerReviewMedia,
  MediaImageVariants,
  Product,
  ProductMedia,
  ProductMediaType,
} from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface ProductMediaGalleryProps {
  product: Product;
  productMedia?: ProductMedia[];
  approvedReviewMedia?: CustomerReviewMedia[];
  externalActiveUrl?: string;
}

export interface GalleryItem {
  id: string;
  kind: 'photo' | 'video';
  sourceGroup: 'official' | 'customer';
  mediaType: ProductMediaType | 'review_image' | 'review_video';
  url: string;
  thumbnailUrl?: string;
  variants?: MediaImageVariants;
  title?: string;
  altText?: string;
  description?: string;
  duration?: number;
  isFeatured?: boolean;
}

const TYPE_LABELS: Record<string, string> = {
  image: 'Product',
  lifestyle: 'Lifestyle',
  packaging: 'Packaging',
  detail: 'Detail',
  size_comparison: 'Size Guide',
  video: 'Product Video',
  usage_video: 'Usage Video',
  youtube: 'YouTube',
  vimeo: 'Vimeo',
  review_image: 'Customer Photo',
  review_video: 'Customer Video',
};

export function extractYouTubeId(url: string): string | null {
  const m = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,15})/
  );
  return m ? m[1] : null;
}

export function extractVimeoId(url: string): string | null {
  const m = url.match(/vimeo\.com\/(?:video\/)?(\d{5,14})/);
  return m ? m[1] : null;
}

function formatDuration(sec?: number): string {
  if (!sec || sec <= 0) return '';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const ProductMediaGallery: React.FC<ProductMediaGalleryProps> = ({
  product,
  productMedia = [],
  approvedReviewMedia = [],
  externalActiveUrl,
}) => {
  const [filterTab, setFilterTab] = useState<'all' | 'photos' | 'videos' | 'customer'>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxZoom, setLightboxZoom] = useState(false);
  const [mp4Playing, setMp4Playing] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const touchStartX = useRef<number | null>(null);

  const allItems = useMemo<GalleryItem[]>(() => {
    const officialSorted = [...productMedia]
      .filter((m) => m.product_id === product.id)
      .sort((a, b) => {
        if (a.is_main && !b.is_main) return -1;
        if (!a.is_main && b.is_main) return 1;
        return a.display_order - b.display_order;
      });

    const items: GalleryItem[] = [];
    const seenUrls = new Set<string>();

    for (const m of officialSorted) {
      const isVid =
        m.media_type === 'video' ||
        m.media_type === 'usage_video' ||
        m.media_type === 'youtube' ||
        m.media_type === 'vimeo';
      if (!m.file_url) continue;
      seenUrls.add(m.file_url);
      items.push({
        id: m.id,
        kind: isVid ? 'video' : 'photo',
        sourceGroup: 'official',
        mediaType: m.media_type,
        url: m.file_url,
        thumbnailUrl: m.thumbnail_url || m.variants?.thumbnail,
        variants: m.variants,
        title: m.title,
        altText: m.alt_text || m.title || product.name,
        description: m.description,
        duration: m.duration,
        isFeatured: m.is_featured,
      });
    }

    // Fallback to product.images if not already represented in product_media
    (product.images || []).forEach((imgUrl, idx) => {
      if (!imgUrl || seenUrls.has(imgUrl)) return;
      seenUrls.add(imgUrl);
      items.push({
        id: `prod-img-${idx}`,
        kind: 'photo',
        sourceGroup: 'official',
        mediaType: idx === 0 ? 'image' : 'detail',
        url: imgUrl,
        thumbnailUrl: imgUrl,
        altText: `${product.name} view ${idx + 1}`,
        isFeatured: idx === 0,
      });
    });

    if (product.videoUrl && !seenUrls.has(product.videoUrl)) {
      const ytId = extractYouTubeId(product.videoUrl);
      const vmId = extractVimeoId(product.videoUrl);
      items.push({
        id: `prod-vid-legacy`,
        kind: 'video',
        sourceGroup: 'official',
        mediaType: ytId ? 'youtube' : vmId ? 'vimeo' : 'video',
        url: product.videoUrl,
        thumbnailUrl: ytId
          ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`
          : product.images?.[0],
        title: `${product.name} Video`,
        altText: `${product.name} product video`,
      });
    }

    // Customer approved review photos & videos
    for (const rm of approvedReviewMedia) {
      if (rm.product_id !== product.id || rm.approval_status !== 'approved') continue;
      items.push({
        id: rm.id,
        kind: rm.media_type === 'video' ? 'video' : 'photo',
        sourceGroup: 'customer',
        mediaType: rm.media_type === 'video' ? 'review_video' : 'review_image',
        url: rm.file_url,
        thumbnailUrl: rm.thumbnail_url || rm.file_url,
        altText: `Customer ${rm.media_type} for ${product.name}`,
      });
    }

    return items;
  }, [product, productMedia, approvedReviewMedia]);

  const photoItems = useMemo(() => allItems.filter((i) => i.kind === 'photo'), [allItems]);
  const videoItems = useMemo(() => allItems.filter((i) => i.kind === 'video'), [allItems]);
  const customerItems = useMemo(() => allItems.filter((i) => i.sourceGroup === 'customer'), [allItems]);

  const visibleItems = useMemo(() => {
    if (filterTab === 'photos') return photoItems;
    if (filterTab === 'videos') return videoItems;
    if (filterTab === 'customer') return customerItems;
    return allItems;
  }, [filterTab, allItems, photoItems, videoItems, customerItems]);

  useEffect(() => {
    setFilterTab('all');
    setActiveIndex(0);
    setZoomed(false);
    setLightboxOpen(false);
    setMp4Playing(false);
  }, [product.id]);

  useEffect(() => {
    if (!externalActiveUrl) return;
    const idx = visibleItems.findIndex((i) => i.url === externalActiveUrl);
    if (idx >= 0) {
      setActiveIndex(idx);
      setZoomed(false);
    }
  }, [externalActiveUrl, visibleItems]);

  useEffect(() => {
    if (activeIndex >= visibleItems.length) {
      setActiveIndex(0);
    }
    setMp4Playing(false);
    setZoomed(false);
  }, [activeIndex, visibleItems.length]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight') {
        setActiveIndex((prev) => (visibleItems.length ? (prev + 1) % visibleItems.length : 0));
      }
      if (e.key === 'ArrowLeft') {
        setActiveIndex((prev) =>
          visibleItems.length ? (prev - 1 + visibleItems.length) % visibleItems.length : 0
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, visibleItems.length]);

  const activeItem: GalleryItem | undefined = visibleItems[activeIndex] || visibleItems[0];

  const goPrev = () => {
    if (visibleItems.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + visibleItems.length) % visibleItems.length);
  };

  const goNext = () => {
    if (visibleItems.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % visibleItems.length);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!zoomed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setZoomOrigin({ x, y });
  };

  const toggleMp4Playback = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      void vid.play();
      setMp4Playing(true);
    } else {
      vid.pause();
      setMp4Playing(false);
    }
  };

  const renderMediaCanvas = (item: GalleryItem | undefined, isLightbox = false) => {
    if (!item) {
      return (
        <ResilientImage
          src={product.images?.[0]}
          alt={product.name}
          className="w-full h-full object-cover"
          priority
        />
      );
    }

    if (item.kind === 'video') {
      const ytId = item.mediaType === 'youtube' ? extractYouTubeId(item.url) : extractYouTubeId(item.url);
      if (ytId) {
        return (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${ytId}?rel=0&autoplay=0`}
            title={item.title || `${product.name} video`}
            className="w-full h-full border-0"
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
          />
        );
      }
      const vmId = item.mediaType === 'vimeo' ? extractVimeoId(item.url) : extractVimeoId(item.url);
      if (vmId) {
        return (
          <iframe
            src={`https://player.vimeo.com/video/${vmId}?autoplay=0`}
            title={item.title || `${product.name} video`}
            className="w-full h-full border-0"
            allow="fullscreen; picture-in-picture"
            allowFullScreen
          />
        );
      }

      // Self-hosted MP4 / WebM — NEVER autoplay with sound
      return (
        <div className="relative w-full h-full bg-black flex items-center justify-center">
          <video
            ref={isLightbox ? undefined : videoRef}
            src={item.url}
            poster={item.thumbnailUrl}
            controls
            playsInline
            preload="metadata"
            onPlay={() => setMp4Playing(true)}
            onPause={() => setMp4Playing(false)}
            className="w-full h-full object-contain"
          />
          {!isLightbox && !mp4Playing && (
            <button
              type="button"
              onClick={toggleMp4Playback}
              aria-label="Play product video"
              className="absolute inset-0 m-auto h-14 w-14 rounded-full bg-black/65 hover:bg-[var(--ku-primary)] text-white flex items-center justify-center transition-colors shadow-xl"
            >
              <Play className="h-6 w-6 fill-white ml-0.5" />
            </button>
          )}
        </div>
      );
    }

    // Photo item
    const activeZoom = isLightbox ? lightboxZoom : zoomed;
    return (
      <div
        onClick={() => (isLightbox ? setLightboxZoom((z) => !z) : setZoomed((z) => !z))}
        onMouseMove={isLightbox ? undefined : handleMouseMove}
        onMouseLeave={() => !isLightbox && setZoomed(false)}
        className={`relative w-full h-full overflow-hidden ${
          activeZoom ? 'cursor-zoom-out' : 'cursor-zoom-in'
        }`}
      >
        <ResilientImage
          src={isLightbox ? item.variants?.highRes || item.url : item.url}
          variants={item.variants}
          alt={item.altText || product.name}
          fallbackLabel={product.name}
          priority
          style={
            !isLightbox && zoomed
              ? { transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%` }
              : undefined
          }
          className={`w-full h-full transition-transform duration-200 ${
            isLightbox ? 'object-contain' : 'object-cover'
          } ${activeZoom ? 'scale-150' : ''}`}
        />
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Unified Media Type Switcher Tabs: All | Photos | Videos | Customer Media */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--ku-surface-alt)] border border-[var(--ku-border)] text-xs">
          <button
            type="button"
            onClick={() => setFilterTab('all')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
              filterTab === 'all'
                ? 'bg-[var(--ku-card)] text-[var(--ku-primary-dark)] dark:text-[var(--ku-primary-light)] shadow-xs'
                : 'text-[var(--ku-muted)] hover:text-[var(--ku-text)]'
            }`}
          >
            All ({allItems.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('photos')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors ${
              filterTab === 'photos'
                ? 'bg-[var(--ku-card)] text-[var(--ku-primary-dark)] dark:text-[var(--ku-primary-light)] shadow-xs'
                : 'text-[var(--ku-muted)] hover:text-[var(--ku-text)]'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            Photos ({photoItems.length})
          </button>
          {videoItems.length > 0 && (
            <button
              type="button"
              onClick={() => setFilterTab('videos')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                filterTab === 'videos'
                  ? 'bg-[var(--ku-card)] text-[var(--ku-primary-dark)] dark:text-[var(--ku-primary-light)] shadow-xs'
                  : 'text-[var(--ku-muted)] hover:text-[var(--ku-text)]'
              }`}
            >
              <Film className="h-3.5 w-3.5" />
              Videos ({videoItems.length})
            </button>
          )}
          {customerItems.length > 0 && (
            <button
              type="button"
              onClick={() => setFilterTab('customer')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                filterTab === 'customer'
                  ? 'bg-[var(--ku-card)] text-[var(--ku-primary-dark)] dark:text-[var(--ku-primary-light)] shadow-xs'
                  : 'text-[var(--ku-muted)] hover:text-[var(--ku-text)]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Customer ({customerItems.length})
            </button>
          )}
        </div>

        {activeItem && (
          <span className="text-[11px] font-medium text-[var(--ku-muted)]">
            {TYPE_LABELS[activeItem.mediaType] || 'Gallery'}
          </span>
        )}
      </div>

      {/* Desktop: Vertical Thumbnail Sidebar + Large Main Display | Mobile: Swipeable Carousel */}
      <div className="flex flex-col md:flex-row gap-3">
        {/* Desktop Vertical Thumbnail Rail */}
        {visibleItems.length > 1 && (
          <div className="hidden md:flex flex-col gap-2 w-20 max-h-[430px] overflow-y-auto pr-1 shrink-0">
            {visibleItems.map((item, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`View ${item.altText || `media ${idx + 1}`}`}
                  className={`relative h-20 w-full rounded-xl overflow-hidden border transition-all shrink-0 ${
                    isActive
                      ? 'border-[var(--ku-primary)] ring-2 ring-[var(--ku-primary)]/25'
                      : 'border-[var(--ku-border)] opacity-75 hover:opacity-100'
                  }`}
                >
                  <ResilientImage
                    src={item.thumbnailUrl || (item.kind === 'photo' ? item.url : product.images?.[0])}
                    alt={item.altText || `${product.name} thumbnail ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  {item.kind === 'video' && (
                    <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                      <Play className="h-5 w-5 fill-white" />
                    </span>
                  )}
                  <span className="absolute bottom-0.5 inset-x-0.5 rounded bg-black/60 text-[9px] text-white font-medium px-1 truncate text-center">
                    {TYPE_LABELS[item.mediaType] || 'Media'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Main Display Stage */}
        <div
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null || visibleItems.length <= 1) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
            const diff = touchStartX.current - endX;
            if (Math.abs(diff) > 36) {
              if (diff > 0) goNext();
              else goPrev();
            }
            touchStartX.current = null;
          }}
          className="relative flex-1 w-full aspect-[4/3] max-h-[460px] rounded-2xl overflow-hidden bg-[var(--ku-surface-alt)] border border-[var(--ku-border)]"
        >
          {renderMediaCanvas(activeItem, false)}

          {/* Previous / Next Buttons */}
          {visibleItems.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goPrev();
                }}
                aria-label="Previous media"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/90 hover:bg-white text-stone-800 border border-stone-200 flex items-center justify-center shadow-sm transition-colors"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  goNext();
                }}
                aria-label="Next media"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/90 hover:bg-white text-stone-800 border border-stone-200 flex items-center justify-center shadow-sm transition-colors"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}

          {/* Bottom Controls Bar */}
          <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
            <span className="rounded-full bg-black/60 backdrop-blur-sm px-3 py-1 text-[11px] font-mono text-white">
              {visibleItems.length ? `${activeIndex + 1} / ${visibleItems.length}` : '1 / 1'}
            </span>

            <div className="pointer-events-auto flex items-center gap-1.5">
              {activeItem?.kind === 'photo' && (
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/92 backdrop-blur-sm border border-stone-200 px-2.5 py-1.5 text-[11px] font-medium text-stone-700 hover:text-[var(--ku-primary)] shadow-xs"
                >
                  {zoomed ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">{zoomed ? 'Reset Zoom' : 'Zoom'}</span>
                </button>
              )}
              {activeItem?.kind === 'video' &&
                activeItem.mediaType !== 'youtube' &&
                activeItem.mediaType !== 'vimeo' && (
                  <button
                    type="button"
                    onClick={toggleMp4Playback}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/92 backdrop-blur-sm border border-stone-200 px-2.5 py-1.5 text-[11px] font-medium text-stone-700 hover:text-[var(--ku-primary)] shadow-xs"
                  >
                    {mp4Playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{mp4Playing ? 'Pause' : 'Play'}</span>
                  </button>
                )}
              <button
                type="button"
                onClick={() => {
                  setLightboxZoom(false);
                  setLightboxOpen(true);
                }}
                aria-label="Open full-screen viewer"
                className="inline-flex items-center gap-1 rounded-lg bg-white/92 backdrop-blur-sm border border-stone-200 px-2.5 py-1.5 text-[11px] font-medium text-stone-700 hover:text-[var(--ku-primary)] shadow-xs"
              >
                <Expand className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Fullscreen</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Caption if provided */}
      {(activeItem?.title || activeItem?.description) && (
        <div className="px-3.5 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs flex flex-wrap items-center justify-between gap-2">
          <div>
            {activeItem.title && <span className="font-semibold text-stone-900 mr-2">{activeItem.title}</span>}
            {activeItem.description && <span className="text-stone-600">{activeItem.description}</span>}
          </div>
          {activeItem.duration ? (
            <span className="font-mono text-[11px] text-stone-500">{formatDuration(activeItem.duration)}</span>
          ) : null}
        </div>
      )}

      {/* Mobile Horizontal Thumbnail Strip */}
      {visibleItems.length > 1 && (
        <div className="flex md:hidden gap-2 overflow-x-auto pb-1">
          {visibleItems.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`relative h-16 w-20 rounded-xl overflow-hidden border transition-all shrink-0 ${
                idx === activeIndex
                  ? 'border-[var(--ku-primary)] ring-2 ring-[var(--ku-primary)]/25'
                  : 'border-[var(--ku-border)] opacity-75'
              }`}
            >
              <ResilientImage
                src={item.thumbnailUrl || (item.kind === 'photo' ? item.url : product.images?.[0])}
                alt={item.altText || `${product.name} ${idx + 1}`}
                className="w-full h-full object-cover"
              />
              {item.kind === 'video' && (
                <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                  <Play className="h-4 w-4 fill-white" />
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Dedicated Product Video Strip (if product has multiple videos) */}
      {videoItems.length > 0 && filterTab !== 'videos' && (
        <div className="rounded-xl border border-[var(--ku-border)] bg-[var(--ku-card)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ku-text)]">
              <Film className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]" />
              Product Videos ({videoItems.length})
            </span>
            <button
              type="button"
              onClick={() => {
                setFilterTab('videos');
                setActiveIndex(0);
              }}
              className="text-xs font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:underline"
            >
              Switch to Video Player →
            </button>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-0.5">
            {videoItems.map((v, vIdx) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  setFilterTab('videos');
                  setActiveIndex(vIdx);
                }}
                className="flex items-center gap-2.5 p-2 rounded-lg border border-[var(--ku-border)] hover:border-[var(--ku-primary)] bg-[var(--ku-surface-alt)] shrink-0 text-left max-w-[230px]"
              >
                <div className="relative h-12 w-16 rounded-md overflow-hidden bg-stone-900 shrink-0">
                  <ResilientImage
                    src={v.thumbnailUrl || product.images?.[0]}
                    alt={v.title || 'Video preview'}
                    className="w-full h-full object-cover opacity-85"
                  />
                  <span className="absolute inset-0 flex items-center justify-center text-white">
                    <Play className="h-4 w-4 fill-white" />
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-stone-900 truncate">
                    {v.title || `Video ${vIdx + 1}`}
                  </p>
                  <p className="text-[11px] text-stone-500">
                    {TYPE_LABELS[v.mediaType]}
                    {v.duration ? ` · ${formatDuration(v.duration)}` : ''}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Full-Screen Lightbox Modal */}
      {lightboxOpen && activeItem && (
        <div
          className="fixed inset-0 z-50 bg-black/92 backdrop-blur-sm flex flex-col justify-between p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Full-screen media viewer"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="flex items-center justify-between text-white text-xs sm:text-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Camera className="h-4 w-4 text-[var(--ku-primary-light)] shrink-0" />
              <span className="font-semibold truncate">{activeItem.title || product.name}</span>
              <span className="font-mono text-white/70 shrink-0">
                {activeIndex + 1} / {visibleItems.length}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {activeItem.kind === 'photo' && (
                <button
                  type="button"
                  onClick={() => setLightboxZoom((z) => !z)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold"
                >
                  {lightboxZoom ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
                  {lightboxZoom ? 'Reset' : 'Zoom'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Close full-screen viewer"
                className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div
            className="relative flex-1 flex items-center justify-center my-4 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full max-w-5xl h-full max-h-[76vh] flex items-center justify-center">
              {renderMediaCanvas(activeItem, true)}
            </div>
            {visibleItems.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous"
                  className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next"
                  className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center"
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
              </>
            )}
          </div>

          {visibleItems.length > 1 && (
            <div
              className="flex justify-center gap-2 overflow-x-auto py-1"
              onClick={(e) => e.stopPropagation()}
            >
              {visibleItems.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`h-14 w-16 rounded-lg overflow-hidden border-2 shrink-0 transition-all ${
                    idx === activeIndex ? 'border-[var(--ku-primary-light)] scale-105' : 'border-white/20 opacity-60 hover:opacity-100'
                  }`}
                >
                  <ResilientImage
                    src={item.thumbnailUrl || (item.kind === 'photo' ? item.url : product.images?.[0])}
                    alt={item.altText || product.name}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
