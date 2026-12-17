import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Film,
  Heart,
  Minus,
  Play,
  Plus,
  QrCode,
  ShoppingBag,
  Star,
  X,
  ZoomIn,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { Product, ProductBatch, ProductMedia, ProductVariant } from '../types.ts';
import { extractVimeoId, extractYouTubeId } from './ProductMediaGallery.tsx';
import { ResilientImage } from './ResilientImage.tsx';

interface ProductQuickViewModalProps {
  product: Product | null;
  productMedia?: ProductMedia[];
  batches?: ProductBatch[];
  isWishlisted: boolean;
  onClose: () => void;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product, variant: ProductVariant, qty: number) => void;
  onBuyNow: (product: Product, variant: ProductVariant, qty: number) => void;
  onOpenFullDetails: (product: Product) => void;
  onNavigateTrace?: (batchNumber: string) => void;
}

export const ProductQuickViewModal: React.FC<ProductQuickViewModalProps> = ({
  product,
  productMedia = [],
  batches = [],
  isWishlisted,
  onClose,
  onToggleWishlist,
  onAddToCart,
  onBuyNow,
  onOpenFullDetails,
  onNavigateTrace,
}) => {
  const defaultVariant = product?.variants?.[0] || (product
    ? {
        id: `${product.id}-default`,
        weight: '500g',
        sku: product.sku,
        regularPrice: product.regularPrice,
        salePrice: product.salePrice,
        stock: product.stock,
      }
    : null);

  const [selectedVariantId, setSelectedVariantId] = useState<string>(defaultVariant?.id || '');
  const [activeImg, setActiveImg] = useState<string>('');
  const [showVideo, setShowVideo] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [qty, setQty] = useState(1);

  if (!product || !defaultVariant) return null;

  const activeVariant =
    product.variants?.find((v) => v.id === selectedVariantId) || defaultVariant;
  const displayImg = activeImg || product.images?.[0];
  const discountPct =
    activeVariant.regularPrice > activeVariant.salePrice
      ? Math.round(
          ((activeVariant.regularPrice - activeVariant.salePrice) / activeVariant.regularPrice) * 100
        )
      : 0;
  const productBatch = batches.find((b) => b.productId === product.id);
  const outOfStock = activeVariant.stock <= 0 || product.stock <= 0;

  const videos = productMedia.filter(
    (m) =>
      m.product_id === product.id &&
      (m.media_type === 'video' || m.media_type === 'usage_video' || m.media_type === 'youtube' || m.media_type === 'vimeo')
  );
  const primaryVideoUrl = videos[0]?.file_url || product.videoUrl || '';
  const primaryVideoPoster = videos[0]?.thumbnail_url || product.images?.[0];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Quick view ${product.name}`}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="w-full max-w-4xl bg-[var(--ku-card)] text-[var(--ku-text)] rounded-2xl border border-[var(--ku-border)] shadow-2xl overflow-y-auto grid grid-cols-1 md:grid-cols-12 max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Image & Video Column */}
        <div className="md:col-span-6 ku-surface-alt p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="relative aspect-[4/3] max-h-[250px] md:max-h-none w-full rounded-xl overflow-hidden bg-[var(--ku-card)] border border-[var(--ku-border)]">
            {showVideo && primaryVideoUrl ? (
              extractYouTubeId(primaryVideoUrl) ? (
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${extractYouTubeId(primaryVideoUrl)}?rel=0&autoplay=0`}
                  title={product.name}
                  className="w-full h-full border-0"
                  allowFullScreen
                />
              ) : extractVimeoId(primaryVideoUrl) ? (
                <iframe
                  src={`https://player.vimeo.com/video/${extractVimeoId(primaryVideoUrl)}?autoplay=0`}
                  title={product.name}
                  className="w-full h-full border-0"
                  allowFullScreen
                />
              ) : (
                <video
                  src={primaryVideoUrl}
                  poster={primaryVideoPoster}
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-contain bg-black"
                />
              )
            ) : (
              <div
                onClick={() => setZoomed((z) => !z)}
                className={`w-full h-full ${zoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'}`}
              >
                <ResilientImage
                  src={displayImg}
                  alt={product.name}
                  fallbackLabel={product.name}
                  className={`w-full h-full object-cover transition-transform duration-200 ${
                    zoomed ? 'scale-150' : ''
                  }`}
                />
                <span className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-white/90 text-stone-800 px-2 py-1 text-[10px] font-medium shadow-xs">
                  <ZoomIn className="h-3 w-3" />
                  {zoomed ? 'Reset' : 'Zoom'}
                </span>
              </div>
            )}
          </div>
          <div className="flex gap-2 overflow-x-auto items-center">
            {(product.images || []).map((img, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setShowVideo(false);
                  setActiveImg(img);
                  setZoomed(false);
                }}
                className={`h-16 w-20 rounded-lg overflow-hidden border transition-all shrink-0 ${
                  !showVideo && (displayImg || product.images[0]) === img
                    ? 'border-[var(--ku-primary)] ring-2 ring-[var(--ku-primary)]/20'
                    : 'border-[var(--ku-border)] opacity-75 hover:opacity-100'
                }`}
              >
                <ResilientImage src={img} alt={`${product.name} ${i + 1}`} className="w-full h-full object-cover" />
              </button>
            ))}
            {primaryVideoUrl && (
              <button
                type="button"
                onClick={() => setShowVideo(true)}
                className={`h-16 w-24 rounded-lg border flex flex-col items-center justify-center gap-1 text-[10px] font-semibold shrink-0 transition-all ${
                  showVideo
                    ? 'border-[var(--ku-primary)] bg-[var(--ku-primary)] text-white'
                    : 'border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-text)] hover:border-[var(--ku-primary)]'
                }`}
              >
                <Play className="h-4 w-4" />
                <span className="inline-flex items-center gap-1">
                  <Film className="h-3 w-3" />
                  Video
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Right Purchase Column */}
        <div className="md:col-span-6 p-6 sm:p-7 overflow-y-auto flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-[var(--ku-muted)]">
                <span className="uppercase tracking-wider">{product.categoryName || 'Organic Harvest'}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{activeVariant.sku}</span>
              </div>
              <h2 className="text-2xl font-display font-semibold text-[var(--ku-text)] leading-tight">
                {product.name}
              </h2>
              {product.bengaliName && (
                <p className="text-sm text-[var(--ku-muted)]">{product.bengaliName}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quick view"
              className="p-2 rounded-lg text-[var(--ku-muted)] hover:text-[var(--ku-text)] hover:bg-[var(--ku-surface-alt)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1">
              <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
              <span className="font-mono font-semibold text-[var(--ku-text)]">{product.rating.toFixed(1)}</span>
              <span className="text-[var(--ku-muted)]">({product.reviewCount} reviews)</span>
            </div>
            <span className="text-[var(--ku-border)]">|</span>
            <span className={`font-medium ${outOfStock ? 'text-rose-600' : 'text-[var(--ku-secondary)]'}`}>
              {outOfStock ? 'Out of stock' : `${activeVariant.stock} units in stock`}
            </span>
          </div>

          <div className="flex items-baseline gap-3">
            <span className="text-2xl font-mono tabular-nums font-bold text-[var(--ku-text)]">
              ৳{(activeVariant.salePrice * qty).toLocaleString()}
            </span>
            {activeVariant.regularPrice > activeVariant.salePrice && (
              <>
                <span className="text-sm font-mono tabular-nums text-[var(--ku-muted)] line-through">
                  ৳{(activeVariant.regularPrice * qty).toLocaleString()}
                </span>
                <span className="text-xs font-semibold text-[var(--ku-secondary)]">Save {discountPct}%</span>
              </>
            )}
          </div>

          {product.shortDescription && (
            <p className="text-sm text-[var(--ku-muted)] leading-relaxed">{product.shortDescription}</p>
          )}

          {product.benefits && product.benefits.length > 0 && (
            <ul className="space-y-1.5 text-xs text-[var(--ku-text)] ku-surface-alt border border-[var(--ku-border)] rounded-xl p-3.5">
              {product.benefits.slice(0, 3).map((b, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Check className="h-3.5 w-3.5 text-[var(--ku-secondary)] mt-0.5 shrink-0" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          )}

          {/* Variants */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[var(--ku-muted)]">
              Pack Size: <span className="font-mono text-[var(--ku-text)]">{activeVariant.weight}</span>
            </span>
            <div className="flex flex-wrap gap-2">
              {(product.variants?.length ? product.variants : [defaultVariant]).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVariantId(v.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs border transition-colors whitespace-nowrap ${
                    activeVariant.id === v.id
                      ? 'border-[var(--ku-primary)] bg-[var(--ku-primary)] text-white font-semibold'
                      : 'border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-text)] hover:border-[var(--ku-secondary)]'
                  }`}
                >
                  {v.weight} · ৳{v.salePrice}
                </button>
              ))}
            </div>
          </div>

          {/* Quantity + Buttons */}
          <div className="flex items-center gap-2.5 pt-1">
            <div className="inline-flex items-center border border-[var(--ku-border)] rounded-lg bg-[var(--ku-card)]">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="p-2.5 text-[var(--ku-muted)] hover:bg-[var(--ku-surface-alt)] rounded-l-lg"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="px-3 text-xs font-mono tabular-nums font-semibold text-[var(--ku-text)]">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(20, q + 1))}
                aria-label="Increase quantity"
                className="p-2.5 text-[var(--ku-muted)] hover:bg-[var(--ku-surface-alt)] rounded-r-lg"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              disabled={outOfStock}
              onClick={() => {
                onAddToCart(product, activeVariant, qty);
                onClose();
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 ku-btn-radius border border-[var(--ku-primary)] px-4 py-2.5 text-xs font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] dark:border-[var(--ku-primary-light)] hover:bg-[var(--ku-primary)]/5 disabled:opacity-40"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Add to Cart
            </button>

            <button
              type="button"
              disabled={outOfStock}
              onClick={() => {
                onBuyNow(product, activeVariant, qty);
                onClose();
              }}
              className="flex-1 inline-flex items-center justify-center ku-btn-radius bg-[var(--ku-primary)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-40"
            >
              Buy Now
            </button>
          </div>

          {/* Footer links */}
          <div className="mt-auto pt-3 border-t border-[var(--ku-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                className="inline-flex items-center gap-1 text-[var(--ku-muted)] hover:text-[var(--ku-text)]"
              >
                <Heart className={`h-3.5 w-3.5 ${isWishlisted ? 'fill-rose-600 text-rose-600' : ''}`} />
                {isWishlisted ? 'Saved' : 'Save'}
              </button>
              {productBatch && onNavigateTrace && (
                <button
                  type="button"
                  onClick={() => {
                    onNavigateTrace(productBatch.batchNumber);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 text-[var(--ku-secondary)] hover:underline font-medium"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  {productBatch.batchNumber}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onOpenFullDetails(product);
                onClose();
              }}
              className="inline-flex items-center gap-1 font-semibold text-[var(--ku-secondary)] hover:underline"
            >
              Full Product Details
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
