import React, { useState } from 'react';
import { Check, Heart, Play, ShoppingBag, Tag, Zap } from 'lucide-react';
import type { Product, ProductVariant } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface ProductCardProps {
  product: Product;
  isWishlisted: boolean;
  isCompared?: boolean;
  onToggleWishlist: (productId: string) => void;
  onToggleCompare?: (product: Product) => void;
  onSelectProduct: (product: Product) => void;
  onQuickView?: (product: Product) => void;
  onAddToCart: (product: Product, variant: ProductVariant, qty: number) => void;
  onBuyNow: (product: Product, variant: ProductVariant) => void;
  onSelectSupplier?: (merchantId: string, merchantName: string) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  isWishlisted,
  isCompared = false,
  onToggleWishlist,
  onSelectProduct,
  onAddToCart,
}) => {
  const activeVariant = product.variants?.[0] || {
    id: `${product.id}-default`,
    weight: '500g',
    sku: product.sku,
    regularPrice: product.regularPrice,
    salePrice: product.salePrice,
    stock: product.stock,
  };
  const [justAdded, setJustAdded] = useState(false);

  const discountPct =
    activeVariant.regularPrice > activeVariant.salePrice
      ? Math.round(
          ((activeVariant.regularPrice - activeVariant.salePrice) /
            activeVariant.regularPrice) *
            100
        )
      : 0;
  const outOfStock = activeVariant.stock <= 0 || product.stock <= 0;
  const currentImg = product.images?.[0] || '';
  const hasVideo = Boolean(product.videoUrl || (product.videoCount && product.videoCount > 0));
  const soldCount = Math.max(
    12,
    Math.round((product.reviewCount || 8) * (product.bestSeller ? 5.2 : 3.4))
  );

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (outOfStock) return;
    onAddToCart(product, activeVariant, 1);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <article
      className={`ku-regular-card group flex h-full w-full min-w-0 flex-col overflow-hidden border bg-white dark:bg-[#111923] ${
        isCompared
          ? 'ring-2 ring-[var(--ku-primary)] border-[var(--ku-primary)]'
          : ''
      }`}
    >
      {/* Square Organic Photo Frame (OfferTopUp Media Soft Gradient + Crisp Inner Frame) */}
      <div
        className="relative aspect-square overflow-hidden border-b border-[var(--ku-border)] p-2 sm:p-2.5 dark:bg-slate-800/75"
        style={{
          background:
            'linear-gradient(145deg, #fbfefc 0%, color-mix(in srgb, var(--ku-primary, #16a34a) 6%, #f7fbf9) 100%)',
        }}
      >
        <button
          type="button"
          onClick={() => onSelectProduct(product)}
          className="block w-full h-full overflow-hidden rounded-[10px] border border-slate-200/70 dark:border-slate-700/60 bg-white dark:bg-slate-900 text-left focus-visible:outline-none"
        >
          <ResilientImage
            src={currentImg}
            alt={product.name}
            fallbackLabel={product.name}
            className="w-full h-full object-cover transition duration-300 ease-out group-hover:scale-105"
          />
        </button>

        {/* Top-Left OfferTopUp Flash/Discount Corner Tag */}
        {discountPct > 0 && !outOfStock && (
          <span
            className="pointer-events-none absolute left-2.5 top-2.5 z-10 inline-flex items-center gap-0.5 rounded-md px-2 py-0.5 text-[10px] font-extrabold text-white shadow-sm tabular-nums"
            style={{ background: 'var(--ku-gradient-primary, var(--ku-primary))' }}
          >
            <Zap className="h-2.5 w-2.5 fill-amber-300 text-amber-300" />
            -{discountPct}%
          </span>
        )}
        {outOfStock && (
          <span className="pointer-events-none absolute left-2.5 top-2.5 z-10 ku-status-pill ku-status-cancel shadow-xs">
            স্টক শেষ
          </span>
        )}

        {/* Top-Right Wishlist Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleWishlist(product.id);
          }}
          aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
          className="absolute right-2.5 top-2.5 z-10 grid h-8 w-8 place-items-center rounded-full bg-white/95 dark:bg-slate-900/90 border border-[var(--ku-border)] shadow-sm backdrop-blur transition hover:scale-105"
        >
          <Heart
            className={`h-3.5 w-3.5 transition ${
              isWishlisted ? 'fill-rose-600 text-rose-600' : 'text-[#50607A] dark:text-[#8A9BB5]'
            }`}
          />
        </button>

        {/* Bottom-Right Circular HQ Video Indicator Button when Product has Video */}
        {hasVideo && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectProduct(product);
            }}
            aria-label="Watch product video"
            title="Video Available"
            className="absolute right-3 bottom-3 z-10 grid h-7 w-7 place-items-center rounded-full bg-black/65 text-white border border-white/35 shadow-md backdrop-blur-xs transition hover:scale-110"
          >
            <Play className="h-3 w-3 fill-white ml-0.5" />
          </button>
        )}
      </div>

      {/* OfferTopUp Crisp Organic Card Details */}
      <div className="flex flex-1 flex-col px-3 pb-3 pt-2">
        <button
          type="button"
          onClick={() => onSelectProduct(product)}
          className="text-left focus-visible:outline-none"
        >
          <p className="text-[10px] font-extrabold uppercase tracking-wide text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] truncate">
            {product.categoryName || 'Organic'}
          </p>
          <h3 className="mt-0.5 line-clamp-2 min-h-[34px] text-[13px] sm:text-sm font-bold leading-[17px] text-[#081149] dark:text-[#E8EDF8] transition group-hover:text-[var(--ku-primary)] dark:group-hover:text-[var(--ku-primary-light)]">
            {product.name}
          </h3>
        </button>

        <div className="mt-auto pt-2">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <p className="text-base sm:text-lg font-black tabular-nums text-[#081149] dark:text-white">
              ৳{activeVariant.salePrice.toLocaleString()}
            </p>
            {activeVariant.regularPrice > activeVariant.salePrice && (
              <span className="text-xs font-medium tabular-nums text-[#64748B] dark:text-[#8A9BB5] line-through">
                ৳{activeVariant.regularPrice.toLocaleString()}
              </span>
            )}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 text-[11px] font-semibold text-[#50607A] dark:text-[#8A9BB5] tabular-nums">
              <Tag className="h-3 w-3 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]" />
              {soldCount} Sold
            </span>
            <button
              type="button"
              disabled={outOfStock}
              onClick={handleQuickAdd}
              className={`rounded-md px-2.5 py-1 text-[10px] font-extrabold transition duration-200 whitespace-nowrap inline-flex items-center gap-1 ${
                justAdded
                  ? 'bg-[var(--ku-primary)] text-white shadow-xs'
                  : 'bg-[var(--ku-primary-soft)] dark:bg-white/10 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] border border-[rgb(var(--ku-primary-rgb)/0.2)] hover:bg-[var(--ku-primary)] hover:text-white'
              } disabled:opacity-40`}
            >
              {justAdded ? (
                <>
                  <Check className="h-3 w-3" />
                  Added
                </>
              ) : (
                <>
                  <ShoppingBag className="h-3 w-3" />
                  অর্ডার
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
