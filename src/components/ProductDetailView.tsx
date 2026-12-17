import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Camera,
  Check,
  Film,
  FlaskConical,
  Heart,
  MessageCircle,
  Minus,
  PackageCheck,
  Pencil,
  Play,
  Plus,
  QrCode,
  Scale,
  Share2,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Star,
  Store,
  Tag,
  Trash2,
  Truck,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { createSubscription, submitProductReviewWithMedia } from '../lib/firestoreStore.ts';
import { buildStorefrontProductWhatsAppOrderMessage } from '../lib/whatsappChatOrderParser.ts';
import type {
  CustomerReviewMedia,
  Product,
  ProductBatch,
  ProductMedia,
  ProductReview,
  ProductVariant,
} from '../types.ts';
import {
  computeProductLabProfile,
  FarmToTableTimeline,
  NutritionalRadarChart,
  OriginRouteMapSvg,
} from './OrganicAnalyticsWidgets.tsx';
import { ProductCard } from './ProductCard.tsx';
import { extractVimeoId, extractYouTubeId } from './ProductMediaGallery.tsx';
import { ResilientImage } from './ResilientImage.tsx';

interface ProductDetailViewProps {
  product: Product;
  productMedia?: ProductMedia[];
  reviewMedia?: CustomerReviewMedia[];
  allProducts: Product[];
  reviews: ProductReview[];
  batches: ProductBatch[];
  user: User | null;
  aiEnabled: boolean;
  whatsappNumber?: string;
  wishlist: string[];
  compareIds?: string[];
  canEditProduct?: boolean;
  onEditProduct?: (product: Product) => void;
  onDeleteProduct?: (product: Product) => void;
  onRequestRfq?: (product: Product, qty?: number) => void;
  onSelectSupplier?: (merchantId: string, merchantName: string) => void;
  onToggleWishlist: (id: string) => void;
  onToggleCompare?: (product: Product) => void;
  onAddToCart: (product: Product, variant: ProductVariant, qty: number) => void;
  onBuyNow: (product: Product, variant: ProductVariant, qty: number) => void;
  onSelectProduct: (product: Product) => void;
  onQuickView?: (product: Product) => void;
  onNavigateTrace: (batchNumber: string) => void;
  onSignInPrompt: () => void;
  onBack: () => void;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  product,
  productMedia = [],
  reviewMedia = [],
  allProducts,
  reviews,
  batches,
  user,
  aiEnabled,
  whatsappNumber = '8801918335661',
  wishlist,
  compareIds = [],
  canEditProduct = false,
  onEditProduct,
  onDeleteProduct,
  onRequestRfq,
  onSelectSupplier,
  onToggleWishlist,
  onToggleCompare,
  onAddToCart,
  onBuyNow,
  onSelectProduct,
  onQuickView,
  onNavigateTrace,
  onSignInPrompt,
  onBack,
}) => {
  const fallbackVariant: ProductVariant = {
    id: `${product.id}-default`,
    weight: '500g',
    sku: product.sku,
    regularPrice: product.regularPrice,
    salePrice: product.salePrice,
    stock: product.stock,
  };

  const [selectedVariant, setSelectedVariant] = useState<ProductVariant>(
    product.variants?.[0] || fallbackVariant
  );
  const [qty, setQty] = useState(1);
  const [activeGalleryIdx, setActiveGalleryIdx] = useState(0);
  const [zoomHovered, setZoomHovered] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [shareCopied, setShareCopied] = useState(false);
  const [justAddedCart, setJustAddedCart] = useState(false);
  const [confirmDeleteInline, setConfirmDeleteInline] = useState(false);

  // Optional subscription toggle
  const [showSubscribePanel, setShowSubscribePanel] = useState(false);
  const [subFreq, setSubFreq] = useState<'weekly' | 'monthly'>('monthly');
  const [subNotice, setSubNotice] = useState('');

  // Exact HunterGadgets clean tab bar underneath (`বিবরণ`, `ল্যাব ও ডেলিভারি`, `রিভিউ`)
  const [activeTab, setActiveTab] = useState<'description' | 'lab' | 'reviews'>('description');
  const tabsRef = useRef<HTMLDivElement | null>(null);
  const labProfile = computeProductLabProfile(product);

  // Review state + Photo/Video attachments
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [reviewNotice, setReviewNotice] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewUploading, setReviewUploading] = useState(false);
  const [reviewDraftMedia, setReviewDraftMedia] = useState<
    Array<{ media_type: 'image' | 'video'; file_url: string; thumbnail_url?: string }>
  >([]);
  const [previewReviewMedia, setPreviewReviewMedia] = useState<{
    media_type: 'image' | 'video';
    file_url: string;
    thumbnail_url?: string;
  } | null>(null);

  // Related / Recommended products
  const [fbtProducts, setFbtProducts] = useState<Product[]>([]);

  useEffect(() => {
    const firstVar = product.variants?.[0] || {
      id: `${product.id}-default`,
      weight: '500g',
      sku: product.sku,
      regularPrice: product.regularPrice,
      salePrice: product.salePrice,
      stock: product.stock,
    };
    setSelectedVariant(firstVar);
    setQty(1);
    setActiveGalleryIdx(0);
    setShowSubscribePanel(false);
    setSubNotice('');
    setReviewNotice('');
    setReviewDraftMedia([]);
    setActiveTab('description');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [product]);

  useEffect(() => {
    let active = true;
    const relatedFallback = allProducts
      .filter((p) => p.id !== product.id && p.published)
      .slice(0, 5);
    setFbtProducts(relatedFallback);

    if (!aiEnabled || allProducts.length < 2) return;
    fetch('/api/ai/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        currentProductName: product.name,
        products: allProducts
          .filter((p) => p.id !== product.id && p.published)
          .map((p) => ({ id: p.id, name: p.name, categoryName: p.categoryName })),
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { recommendedIds?: string[] } | null) => {
        if (!active || !data?.recommendedIds?.length) return;
        const matched = data.recommendedIds
          .map((id) => allProducts.find((p) => p.id === id))
          .filter((p): p is Product => Boolean(p));
        if (matched.length > 0) {
          const extras = allProducts.filter(
            (p) => p.id !== product.id && p.published && !matched.some((m) => m.id === p.id)
          );
          setFbtProducts([...matched, ...extras].slice(0, 5));
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [product.id, product.name, aiEnabled, allProducts]);

  // Unified gallery media list (images + productMedia + video)
  const galleryItems = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'photo' | 'video';
      mediaType?: string;
      url: string;
      thumb: string;
    }> = [];
    const seen = new Set<string>();

    const sortedMedia = [...productMedia]
      .filter((m) => m.product_id === product.id && m.file_url)
      .sort((a, b) => {
        if (a.is_main && !b.is_main) return -1;
        if (!a.is_main && b.is_main) return 1;
        return a.display_order - b.display_order;
      });

    for (const m of sortedMedia) {
      if (seen.has(m.file_url)) continue;
      seen.add(m.file_url);
      const isVid =
        m.media_type === 'video' ||
        m.media_type === 'usage_video' ||
        m.media_type === 'youtube' ||
        m.media_type === 'vimeo';
      items.push({
        id: m.id,
        kind: isVid ? 'video' : 'photo',
        mediaType: m.media_type,
        url: m.file_url,
        thumb: m.thumbnail_url || m.variants?.thumbnail || m.file_url,
      });
    }

    for (const [idx, imgUrl] of (product.images || []).entries()) {
      if (!imgUrl || seen.has(imgUrl)) continue;
      seen.add(imgUrl);
      items.push({
        id: `img-${idx}`,
        kind: 'photo',
        url: imgUrl,
        thumb: imgUrl,
      });
    }

    if (product.videoUrl && !seen.has(product.videoUrl)) {
      seen.add(product.videoUrl);
      items.push({
        id: 'prod-video',
        kind: 'video',
        url: product.videoUrl,
        thumb: product.images?.[0] || '',
      });
    }

    if (items.length === 0) {
      items.push({ id: 'fallback', kind: 'photo', url: '', thumb: '' });
    }
    return items;
  }, [product, productMedia]);

  const activeMedia = galleryItems[activeGalleryIdx] || galleryItems[0];
  const productBatches = batches.filter((b) => b.productId === product.id);
  const productReviews = reviews.filter((r) => r.productId === product.id && r.approved);
  const approvedProductReviewMedia = reviewMedia.filter(
    (m) => m.product_id === product.id && m.approval_status === 'approved'
  );

  const relatedItemsList = useMemo(() => {
    const sameCat = allProducts.filter(
      (p) => p.id !== product.id && p.published && p.categoryId === product.categoryId
    );
    const merged = [...sameCat];
    for (const p of fbtProducts) {
      if (p.id !== product.id && !merged.some((m) => m.id === p.id)) {
        merged.push(p);
      }
    }
    return merged.slice(0, 10);
  }, [allProducts, fbtProducts, product.id, product.categoryId]);

  const variantsToShow = product.variants?.length ? product.variants : [fallbackVariant];
  const outOfStock = selectedVariant.stock <= 0 || product.stock <= 0;
  const discountPct =
    selectedVariant.regularPrice > selectedVariant.salePrice
      ? Math.round(
          ((selectedVariant.regularPrice - selectedVariant.salePrice) /
            selectedVariant.regularPrice) *
            100
        )
      : 0;

  const sortedBulkTiers = [...(product.bulkTiers || [])].sort((a, b) => a.minQty - b.minQty);
  const matchedBulkTier = sortedBulkTiers.filter((t) => qty >= t.minQty).slice(-1)[0] || null;
  const baseFirstVariantId = variantsToShow[0]?.id;
  const effectiveUnitPrice = matchedBulkTier
    ? selectedVariant.id === baseFirstVariantId || product.salePrice <= 0
      ? matchedBulkTier.unitPrice
      : Math.max(
          1,
          Math.round(selectedVariant.salePrice * (matchedBulkTier.unitPrice / product.salePrice))
        )
    : selectedVariant.salePrice;
  const effectiveVariant: ProductVariant =
    effectiveUnitPrice !== selectedVariant.salePrice
      ? { ...selectedVariant, salePrice: effectiveUnitPrice }
      : selectedVariant;
  const soldCountEstimate = Math.max(12, Math.round((product.reviewCount || 8) * (product.bestSeller ? 5.2 : 3.4)));

  const handleGalleryMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setZoomOrigin({ x, y });
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch {
      setShareCopied(false);
    }
  };

  const handleAddToCartFeedback = () => {
    if (outOfStock) return;
    onAddToCart(product, effectiveVariant, qty);
    setJustAddedCart(true);
    setTimeout(() => setJustAddedCart(false), 1400);
  };

  const handleStartSubscription = async () => {
    if (!user) {
      onSignInPrompt();
      return;
    }
    try {
      await createSubscription({
        userId: user.uid,
        customerName: user.displayName || 'Customer',
        productId: product.id,
        productName: product.name,
        variantLabel: selectedVariant.weight,
        quantity: qty,
        frequency: subFreq,
        price: effectiveUnitPrice * qty,
        nextDeliveryDate: new Date(Date.now() + (subFreq === 'weekly' ? 7 : 30) * 86400000)
          .toISOString()
          .slice(0, 10),
      });
      setSubNotice(
        `সাপ্তাহিক/মাসিক অটো-ডেলিভারি (${subFreq}) চালু হয়েছে! আপনার অ্যাকাউন্ট থেকে যেকোনো সময় নিয়ন্ত্রণ করতে পারবেন।`
      );
    } catch (err) {
      setSubNotice(err instanceof Error ? err.message : 'Unable to start subscription.');
    }
  };

  const handleReviewFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    if (!user) {
      onSignInPrompt();
      return;
    }
    if (reviewDraftMedia.length + files.length > 4) {
      setReviewNotice('সর্বোচ্চ ৪টি ছবি বা ভিডিও যুক্ত করা যাবে।');
      return;
    }
    setReviewUploading(true);
    setReviewNotice('');
    try {
      const token = await user.getIdToken();
      const formData = new FormData();
      files.forEach((f) => formData.append('files', f));
      const resp = await fetch('/api/media/upload-review-media', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = (await resp.json()) as {
        items?: Array<{ media_type: 'image' | 'video'; file_url: string; thumbnail_url?: string }>;
        error?: string;
      };
      if (!resp.ok || !data.items) {
        throw new Error(data.error || 'Upload failed.');
      }
      setReviewDraftMedia((prev) => [...prev, ...data.items!].slice(0, 4));
    } catch (err) {
      setReviewNotice(err instanceof Error ? err.message : 'Failed to upload review media.');
    } finally {
      setReviewUploading(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onSignInPrompt();
      return;
    }
    if (reviewText.trim().length < 4) {
      setReviewNotice('দয়া করে অন্তত ৪ অক্ষরের একটি রিভিউ লিখুন।');
      return;
    }
    setReviewSubmitting(true);
    try {
      await submitProductReviewWithMedia(
        {
          productId: product.id,
          productName: product.name,
          userId: user.uid,
          userName: user.displayName || user.email || 'Verified Buyer',
          rating: reviewRating,
          comment: reviewText.trim(),
        },
        reviewDraftMedia
      );
      setReviewText('');
      setReviewDraftMedia([]);
      setReviewNotice('ধন্যবাদ! আপনার রিভিউ অ্যাডমিন অনুমোদনের পর প্রদর্শিত হবে।');
    } catch (err) {
      setReviewNotice(err instanceof Error ? err.message : 'Could not submit review.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const waHref = `https://wa.me/${whatsappNumber.replace(/[^0-9]/g, '') || '8801918335661'}?text=${encodeURIComponent(
    buildStorefrontProductWhatsAppOrderMessage({
      productName: product.name,
      weight: selectedVariant.weight,
      price: effectiveUnitPrice,
      quantity: qty,
    })
  )}`;

  return (
    <div className="max-w-[1280px] w-full mx-auto px-3 sm:px-4 py-4 md:py-6 pb-20 md:pb-12">
      {/* Compact Breadcrumb Row */}
      <div className="mx-auto max-w-[1120px] mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 font-bold text-slate-800 dark:text-slate-200 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            ফিরে যান
          </button>
          <span>/</span>
          <span>{product.categoryName || 'Organic Harvest'}</span>
          <span>/</span>
          <span className="truncate max-w-[200px] sm:max-w-xs font-medium text-slate-700 dark:text-slate-300">
            {product.name}
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-400">SKU: {selectedVariant.sku}</span>
      </div>

      {/* Admin / Owning Merchant Quick Edit & Delete Strip */}
      {canEditProduct && (onEditProduct || onDeleteProduct) && (
        <div className="mx-auto max-w-[1120px] mb-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111923] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
            <ShieldCheck className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] shrink-0" />
            <span>Admin / Merchant Controls</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onEditProduct && (
              <button
                type="button"
                onClick={() => onEditProduct(product)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black dark:bg-white text-white dark:text-black text-xs font-bold hover:opacity-90"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Product
              </button>
            )}
            {onDeleteProduct && !confirmDeleteInline && (
              <button
                type="button"
                onClick={() => setConfirmDeleteInline(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-bold hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            )}
            {onDeleteProduct && confirmDeleteInline && (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeleteInline(false);
                    onDeleteProduct(product);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteInline(false)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Exact HunterGadgets Floating White Sheet Card */}
      <div className="mx-auto w-full max-w-[760px] bg-white dark:bg-[#111923] px-4 pb-8 pt-4 text-[#080b35] dark:text-slate-100 md:max-w-[1120px] md:rounded-[28px] md:px-8 md:pb-12 md:pt-8 md:shadow-[0_20px_70px_rgba(15,23,42,0.08)] border border-slate-100 dark:border-slate-800">
        <div className="grid gap-7 md:grid-cols-[minmax(0,1fr)_minmax(360px,0.9fr)] md:items-start">
          {/* LEFT: Square Hover-Zoom Studio Gallery + Thumbnail Strip */}
          <div>
            <div
              onMouseEnter={() => activeMedia.kind === 'photo' && setZoomHovered(true)}
              onMouseLeave={() => setZoomHovered(false)}
              onMouseMove={handleGalleryMouseMove}
              className="group relative overflow-hidden rounded-3xl bg-slate-50 dark:bg-slate-800/70 shadow-[0_18px_50px_rgba(91,24,223,0.08)] md:cursor-zoom-in"
            >
              <div className="relative aspect-square">
                {activeMedia.kind === 'video' ? (
                  (() => {
                    const ytId = extractYouTubeId(activeMedia.url);
                    const vmId = extractVimeoId(activeMedia.url);
                    if (ytId) {
                      return (
                        <iframe
                          src={`https://www.youtube.com/embed/${ytId}`}
                          title={product.name}
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      );
                    }
                    if (vmId) {
                      return (
                        <iframe
                          src={`https://player.vimeo.com/video/${vmId}`}
                          title={product.name}
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      );
                    }
                    return (
                      <video
                        src={activeMedia.url}
                        poster={activeMedia.thumb}
                        controls
                        playsInline
                        className="w-full h-full object-contain bg-black"
                      />
                    );
                  })()
                ) : (
                  <div
                    className="w-full h-full transition-transform duration-200 ease-out"
                    style={{
                      transform: zoomHovered ? 'scale(1.65)' : 'scale(1)',
                      transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                    }}
                  >
                    <ResilientImage
                      src={activeMedia.url}
                      alt={product.name}
                      fallbackLabel={product.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>

              {/* Top-Left Discount Badge */}
              {discountPct > 0 && !outOfStock && (
                <span className="pointer-events-none absolute left-3 top-3 z-10 rounded-xl bg-black text-white px-2.5 py-1 text-xs font-black shadow-sm tabular-nums">
                  -{discountPct}%
                </span>
              )}

              {/* Top-Right Circular Wishlist Heart Button (Exact HunterGadgets) */}
              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                aria-label="Add to wishlist"
                aria-pressed={wishlist.includes(product.id)}
                className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-white/85 dark:bg-slate-900/85 shadow-sm backdrop-blur transition hover:scale-105 hover:bg-white"
              >
                <Heart
                  className={`h-4 w-4 transition ${
                    wishlist.includes(product.id) ? 'fill-rose-600 text-rose-600' : 'text-slate-400'
                  }`}
                />
              </button>

              {/* Bottom-Right Subtle Zoom Indicator */}
              {activeMedia.kind === 'photo' && (
                <span className="pointer-events-none absolute bottom-4 right-4 hidden md:grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white opacity-85 transition group-hover:opacity-0">
                  <ZoomIn className="h-4 w-4" />
                </span>
              )}
            </div>

            {/* Thumbnail Strip (h-20 w-20 rounded-xl) */}
            {galleryItems.length > 1 && (
              <div className="mt-3 flex flex-wrap gap-2.5">
                {galleryItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveGalleryIdx(idx)}
                    aria-label={`${product.name} image ${idx + 1}`}
                    className={`relative h-20 w-20 overflow-hidden rounded-xl border bg-slate-50 dark:bg-slate-800 transition ${
                      activeGalleryIdx === idx
                        ? 'border-black dark:border-white ring-1 ring-black/20'
                        : 'border-transparent hover:border-slate-300'
                    }`}
                  >
                    <ResilientImage
                      src={item.thumb}
                      alt={`${product.name} ${idx + 1}`}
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
          </div>

          {/* RIGHT: Sticky HunterGadgets Purchase Module */}
          <div className="md:sticky md:top-24">
            {/* Stock Status + QR Lot + Star Rating Header */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <span className={`ku-status-pill ${outOfStock ? 'ku-status-cancel' : 'ku-status-complete'}`}>
                <PackageCheck className="h-3.5 w-3.5" />
                {outOfStock ? 'স্টক শেষ' : `${selectedVariant.stock} স্টকে আছে`}
              </span>

              <div className="flex items-center gap-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('reviews');
                    tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="inline-flex items-center gap-1 font-bold text-[var(--ku-body)] hover:underline"
                >
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  <span>{product.rating.toFixed(1)}</span>
                  <span className="text-[var(--ku-muted)]">({product.reviewCount})</span>
                </button>
                {productBatches.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigateTrace(productBatches[0].batchNumber)}
                    className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:underline"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    QR
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-4">
              {/* Product Title + Price + Sold Count */}
              <div>
                <h1 className="text-xl font-black leading-snug text-[#081149] dark:text-[#E8EDF8] sm:text-2xl">
                  {product.name}
                </h1>
                {product.bengaliName && (
                  <p className="mt-0.5 text-sm font-medium text-[var(--ku-muted)]">
                    {product.bengaliName}
                  </p>
                )}

                <div className="mt-2.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <span className="text-3xl font-black tracking-tight text-[#081149] dark:text-[#E8EDF8] tabular-nums">
                    ৳{(effectiveUnitPrice * qty).toLocaleString()}
                  </span>
                  {selectedVariant.regularPrice > effectiveUnitPrice && (
                    <span className="text-base font-semibold text-[var(--ku-muted)] line-through tabular-nums">
                      ৳{(selectedVariant.regularPrice * qty).toLocaleString()}
                    </span>
                  )}
                  {matchedBulkTier && (
                    <span className="text-xs font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                      (৳{effectiveUnitPrice.toLocaleString()}/{product.unitLabel || 'pack'} পাইকারি রেট)
                    </span>
                  )}
                </div>

                <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--ku-muted)] tabular-nums">
                  <Tag className="h-3.5 w-3.5" />
                  {soldCountEstimate} Sold · {product.originRegion || labProfile.originRegion}
                </p>
              </div>

              {/* Clean Pack Weight / Variant Selector */}
              {variantsToShow.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[var(--ku-body)]">
                      পরিমাণ / প্যাক সাইজ:{' '}
                      <strong className="text-[#081149] dark:text-[#E8EDF8]">{selectedVariant.weight}</strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {variantsToShow.map((variant) => {
                      const active = selectedVariant.id === variant.id;
                      const vOut = variant.stock <= 0;
                      return (
                        <button
                          key={variant.id}
                          type="button"
                          onClick={() => setSelectedVariant(variant)}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold transition ${
                            active
                              ? 'border-[var(--ku-primary)] bg-[var(--ku-primary)] text-white shadow-xs'
                              : 'border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] hover:border-[var(--ku-primary)]/45'
                          } ${vOut ? 'opacity-50' : ''}`}
                        >
                          {variant.weight} · ৳{variant.salePrice.toLocaleString()}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Compact Bulk Pricing Tiers Strip (if wholesale tiers exist) */}
              {sortedBulkTiers.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {sortedBulkTiers.map((tier) => {
                    const isTierActive = matchedBulkTier?.minQty === tier.minQty;
                    return (
                      <button
                        key={tier.minQty}
                        type="button"
                        onClick={() => setQty(tier.minQty)}
                        className={`p-2 rounded-xl border text-left transition ${
                          isTierActive
                            ? 'border-[var(--ku-primary)] bg-[var(--ku-primary-soft)] dark:bg-slate-800'
                            : 'border-[var(--ku-border)] hover:border-[var(--ku-primary)]/45'
                        }`}
                      >
                        <span className="block text-[10px] font-semibold text-[var(--ku-muted)]">
                          {tier.label || `${tier.minQty}+ pcs`}
                        </span>
                        <span className="block text-xs font-black text-[#101C49] dark:text-white tabular-nums">
                          ৳{tier.unitPrice.toLocaleString()}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Brand Badge + Quantity Stepper Row (Exact HunterGadgets Row) */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {onSelectSupplier && product.merchantId ? (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectSupplier(
                        product.merchantId!,
                        product.merchantName || product.brand || 'Khidmatul'
                      )
                    }
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm font-black text-slate-900 dark:text-white hover:bg-slate-200 transition"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    Brand: {product.brand || product.merchantName || 'Khidmatul'}
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-2 rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                    <ShoppingBag className="h-4 w-4" />
                    Brand: {product.brand || product.merchantName || 'Khidmatul'}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <span className="text-sm font-black text-[#080b35] dark:text-white">পরিমাণ</span>
                  <div className="flex shrink-0 items-center overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-[#080b35] dark:text-white">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      disabled={qty <= 1}
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      className="grid h-9 w-8 place-items-center transition hover:bg-white dark:hover:bg-slate-700 active:scale-95 disabled:opacity-40"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="grid h-9 w-9 select-none place-items-center bg-white dark:bg-slate-900 text-sm font-black tabular-nums">
                      {qty}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      onClick={() => setQty((q) => Math.min(999, q + 1))}
                      className="grid h-9 w-8 place-items-center transition hover:bg-white dark:hover:bg-slate-700 active:scale-95"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Dual Primary CTA Buttons: কার্টে যোগ করুন + Buy Now (Exact HunterGadgets) */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={handleAddToCartFeedback}
                  className="inline-flex items-center justify-center whitespace-nowrap transition-all duration-200 disabled:pointer-events-none disabled:opacity-50 hover:shadow-md h-10 px-3 w-full gap-1.5 rounded-xl border border-black dark:border-white bg-white dark:bg-transparent text-xs font-black uppercase text-black dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {justAddedCart ? (
                    <>
                      <Check className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]" />
                      <span>যোগ হয়েছে</span>
                    </>
                  ) : (
                    <>
                      <ShoppingCart className="h-3.5 w-3.5" />
                      <span>কার্টে যোগ করুন</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => onBuyNow(product, effectiveVariant, qty)}
                  className="inline-flex items-center justify-center whitespace-nowrap transition-all duration-200 disabled:pointer-events-none disabled:opacity-50 h-10 px-4 py-2 rounded-xl bg-black dark:bg-white text-xs font-black uppercase text-white dark:text-black shadow-md hover:opacity-90 gap-1.5"
                >
                  <ShoppingBag className="h-4 w-4" />
                  <span>Buy Now</span>
                </button>
              </div>

              {/* Full-Width Green WhatsApp Order CTA (Exact HunterGadgets #098d20) */}
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center whitespace-nowrap transition-all duration-200 shadow-sm hover:shadow-md h-10 px-4 py-2 w-full rounded-xl bg-[#098d20] text-sm font-black uppercase text-white hover:bg-[#087d1d]"
              >
                <MessageCircle className="mr-2 h-4 w-4" />
                Chat on WhatsApp
              </a>

              {/* Full-Width Share Button (Exact HunterGadgets) */}
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center justify-center whitespace-nowrap transition-all duration-200 hover:shadow-sm h-10 px-4 py-2 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-black uppercase text-slate-600 dark:text-slate-300 hover:border-slate-300 hover:bg-slate-50"
              >
                <Share2 className="mr-2 h-4 w-4" />
                {shareCopied ? 'Link Copied!' : 'Share this product'}
              </button>

              {/* Subtle Secondary Utilities: Bulk RFQ, Compare, Subscribe */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs font-semibold text-slate-500">
                {onRequestRfq && (
                  <button
                    type="button"
                    onClick={() => onRequestRfq(product, Math.max(qty, product.moq || 5))}
                    className="hover:text-[#F56B01] transition"
                  >
                    পাইকারি কোট (RFQ) →
                  </button>
                )}
                {onToggleCompare && (
                  <button
                    type="button"
                    onClick={() => onToggleCompare(product)}
                    className={`inline-flex items-center gap-1 transition ${
                      compareIds.includes(product.id)
                        ? 'text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-bold'
                        : 'hover:text-[var(--ku-primary)]'
                    }`}
                  >
                    <Scale className="h-3.5 w-3.5" />
                    Compare
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowSubscribePanel((v) => !v)}
                  className="inline-flex items-center gap-1 hover:text-[var(--ku-primary)] transition"
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  অটো-ডেলিভারি
                </button>
              </div>

              {showSubscribePanel && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">সাপ্তাহিক / মাসিক অটো ডেলিভারি</span>
                    <div className="flex gap-1.5">
                      {(['weekly', 'monthly'] as const).map((freq) => (
                        <button
                          key={freq}
                          type="button"
                          onClick={() => setSubFreq(freq)}
                          className={`px-2.5 py-1 rounded-lg font-bold capitalize border ${
                            subFreq === freq
                              ? 'bg-[var(--ku-primary)] text-white border-[var(--ku-primary)]'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {freq}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={outOfStock}
                    onClick={() => void handleStartSubscription()}
                    className="w-full py-2 rounded-lg text-white font-bold transition hover:opacity-95 disabled:opacity-40"
                    style={{ background: 'var(--ku-gradient-primary)' }}
                  >
                    Activate {subFreq} Plan (৳{(effectiveUnitPrice * qty).toLocaleString()})
                  </button>
                  {subNotice && (
                    <p className="text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-medium">
                      {subNotice}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Clean Tab Card Directly Below Purchase Grid (Exact HunterGadgets mt-7 Box) */}
        <div
          ref={tabsRef}
          className="mt-8 overflow-hidden rounded-2xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-[#111923] shadow-[0_8px_32px_rgba(15,23,42,0.04)]"
        >
          <div className="grid grid-cols-3 border-b border-slate-100 dark:border-slate-800 text-center text-xs sm:text-sm font-black text-slate-500">
            <button
              type="button"
              onClick={() => setActiveTab('description')}
              className={`px-3 py-4 transition border-b-2 ${
                activeTab === 'description'
                  ? 'border-black dark:border-white text-[#080b35] dark:text-white'
                  : 'border-transparent hover:text-slate-700'
              }`}
            >
              বিবরণ
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('lab')}
              className={`px-3 py-4 transition border-b-2 ${
                activeTab === 'lab'
                  ? 'border-black dark:border-white text-[#080b35] dark:text-white'
                  : 'border-transparent hover:text-slate-700'
              }`}
            >
              ল্যাব ও ডেলিভারি
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reviews')}
              className={`px-3 py-4 transition border-b-2 ${
                activeTab === 'reviews'
                  ? 'border-black dark:border-white text-[#080b35] dark:text-white'
                  : 'border-transparent hover:text-slate-700'
              }`}
            >
              রিভিউ ({productReviews.length})
            </button>
          </div>

          <div className="p-5 sm:p-6">
            {activeTab === 'description' && (
              <div className="space-y-6 text-sm leading-7 text-slate-600 dark:text-slate-300">
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-[#080b35] dark:text-white mb-2">
                    {product.name}
                  </h2>
                  <p className="whitespace-pre-line">
                    {product.longDescription || product.shortDescription}
                  </p>
                </div>

                {product.benefits && product.benefits.length > 0 && (
                  <div>
                    <h3 className="text-base font-black text-[#080b35] dark:text-white mb-2.5">
                      প্রধান বৈশিষ্ট্য ও উপকারিতা
                    </h3>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {product.benefits.map((b, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span className="h-5 w-5 rounded-full bg-[var(--ku-primary-soft)] text-[var(--ku-primary-dark)] dark:text-[var(--ku-primary-light)] flex items-center justify-center shrink-0 mt-1">
                            <Check className="h-3 w-3 stroke-[3]" />
                          </span>
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                  <table className="w-full text-xs sm:text-sm">
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(product.specifications || []).map((spec, idx) => (
                        <tr key={idx}>
                          <td className="px-4 py-3 font-bold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/60 w-2/5">
                            {spec.label}
                          </td>
                          <td className="px-4 py-3">{spec.value}</td>
                        </tr>
                      ))}
                      <tr>
                        <td className="px-4 py-3 font-bold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/60">
                          নির্বাচিত প্যাক
                        </td>
                        <td className="px-4 py-3 font-semibold">{selectedVariant.weight}</td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-bold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/60">
                          উৎপত্তিস্থল
                        </td>
                        <td className="px-4 py-3">{product.originRegion || labProfile.originRegion}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'lab' && (
              <div className="space-y-8">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FlaskConical className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]" />
                      <h3 className="text-base font-black text-[#080b35] dark:text-white">
                        ৫-ধাপের খামার থেকে টেবিল যাচাইকরণ ({labProfile.purityScore}/100 Purity)
                      </h3>
                    </div>
                    {productBatches.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onNavigateTrace(productBatches[0].batchNumber)}
                        className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:underline"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        Batch Certificate: {productBatches[0].batchNumber}
                      </button>
                    )}
                  </div>
                  <FarmToTableTimeline stages={labProfile.timelineStages} />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-6 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 sm:p-5 space-y-3">
                    <h4 className="text-sm font-black text-[#080b35] dark:text-white">
                      Nutritional Density &amp; Purity Radar
                    </h4>
                    <NutritionalRadarChart
                      metrics={labProfile.radarMetrics}
                      purityScore={labProfile.purityScore}
                    />
                  </div>
                  <div className="lg:col-span-6 space-y-4">
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      {labProfile.labChecks.map((chk) => (
                        <div
                          key={chk.label}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-1"
                        >
                          <span className="block text-slate-500">{chk.label}</span>
                          <span className="block font-mono font-bold text-sm text-[#080b35] dark:text-white">
                            {chk.value}
                          </span>
                          <span className="block text-[10px] font-bold uppercase text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                            {chk.status}
                          </span>
                        </div>
                      ))}
                    </div>
                    <OriginRouteMapSvg
                      originLabel={labProfile.routeNodes.originLabel}
                      sortingHub={labProfile.routeNodes.sortingHub}
                      dispatchHub={labProfile.routeNodes.dispatchHub}
                      distanceKm={labProfile.routeNodes.distanceKm}
                      collectiveName={labProfile.collectiveName}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    {
                      zone: 'চুয়াডাঙ্গা জেলা',
                      eta: 'একই দিন – ২৪ ঘণ্টা',
                      detail: 'আলমডাঙ্গা ও চুয়াডাঙ্গা হাব থেকে সরাসরি ইনসুলেটেড প্যাকিং ডেলিভারি।',
                    },
                    {
                      zone: 'ঢাকা মেট্রো',
                      eta: '২৪ – ৪৮ ঘণ্টা',
                      detail: 'Steadfast ও Pathao-তে প্রতিদিনের ট্রাংক ডিসপ্যাচ।',
                    },
                    {
                      zone: 'সারা বাংলাদেশ (৬৪ জেলা)',
                      eta: '২ – ৪ কর্মদিবস',
                      detail: 'ক্যাশ অন ডেলিভারিতে হোম ডেলিভারি বা পিকআপ পয়েন্ট।',
                    },
                  ].map((d) => (
                    <div
                      key={d.zone}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-1.5"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                        <Truck className="h-3.5 w-3.5" />
                        {d.zone}
                      </div>
                      <p className="text-base font-black text-[#080b35] dark:text-white">{d.eta}</p>
                      <p className="text-xs text-slate-500 leading-relaxed">{d.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'reviews' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-7 space-y-4">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-4 text-center sm:border-r border-slate-100 sm:pr-4">
                      <p className="text-4xl font-mono font-black text-[#080b35] dark:text-white">
                        {product.rating.toFixed(1)}
                      </p>
                      <div className="flex items-center justify-center gap-0.5 text-amber-500 my-1">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`h-4 w-4 ${
                              i < Math.round(product.rating) ? 'fill-amber-500' : 'text-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-xs text-slate-500">{product.reviewCount} রেটিং</p>
                    </div>
                    <div className="sm:col-span-8 space-y-1.5">
                      {[5, 4, 3, 2, 1].map((star) => {
                        const count = productReviews.filter((r) => r.rating === star).length;
                        const pct =
                          productReviews.length > 0
                            ? Math.round((count / productReviews.length) * 100)
                            : star === 5
                              ? 82
                              : star === 4
                                ? 14
                                : 4;
                        return (
                          <div key={star} className="flex items-center gap-2 text-xs">
                            <span className="w-7 font-mono">{star}★</span>
                            <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full bg-amber-500 rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="w-8 text-right font-mono text-slate-500">{pct}%</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {productReviews.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      এখনো কোনো রিভিউ যুক্ত হয়নি। প্রথম রিভিউটি আপনি দিন!
                    </p>
                  ) : (
                    productReviews.map((rev) => {
                      const approvedItemsForReview =
                        approvedProductReviewMedia.filter((m) => m.review_id === rev.id).length > 0
                          ? approvedProductReviewMedia.filter((m) => m.review_id === rev.id)
                          : rev.mediaItems || [];
                      return (
                        <div
                          key={rev.id}
                          className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold">{rev.userName}</span>
                            <div className="flex items-center gap-0.5 text-amber-500">
                              {Array.from({ length: rev.rating }).map((_, i) => (
                                <Star key={i} className="h-3.5 w-3.5 fill-amber-500" />
                              ))}
                            </div>
                          </div>
                          <p className="text-sm text-slate-600 dark:text-slate-300">{rev.comment}</p>
                          {approvedItemsForReview.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {approvedItemsForReview.map((item) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => setPreviewReviewMedia(item)}
                                  className="relative h-16 w-16 rounded-lg overflow-hidden border border-slate-200"
                                >
                                  <ResilientImage
                                    src={item.thumbnail_url || item.file_url}
                                    alt="Customer review media"
                                    className="w-full h-full object-cover"
                                  />
                                  {item.media_type === 'video' && (
                                    <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                                      <Play className="h-4 w-4 fill-white" />
                                    </span>
                                  )}
                                </button>
                              ))}
                            </div>
                          )}
                          {rev.adminReply && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                              <strong className="text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">Store Reply:</strong> {rev.adminReply}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="lg:col-span-5">
                  <form
                    onSubmit={handleReviewSubmit}
                    className="p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4"
                  >
                    <h3 className="text-base font-black">আপনার মতামত লিখুন</h3>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">রেটিং</label>
                      <div className="flex gap-1.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setReviewRating(star)}
                            className="p-1"
                            aria-label={`Rate ${star} stars`}
                          >
                            <Star
                              className={`h-5 w-5 ${
                                star <= reviewRating ? 'fill-amber-500 text-amber-500' : 'text-slate-300'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">রিভিউ</label>
                      <textarea
                        rows={3}
                        value={reviewText}
                        onChange={(e) => setReviewText(e.target.value)}
                        placeholder="স্বাদ, ঘ্রাণ ও প্যাকেজিং সম্পর্কে লিখুন..."
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-sm bg-transparent"
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <Camera className="h-3.5 w-3.5" />
                          ছবি / ভিডিও যুক্ত করুন (সর্বোচ্চ ৪টি)
                        </span>
                        <span className="font-mono">{reviewDraftMedia.length}/4</span>
                      </div>
                      <label className="flex items-center justify-center gap-2 p-3 rounded-xl border border-dashed border-slate-300 hover:border-black cursor-pointer text-xs font-semibold text-slate-600">
                        <Upload className="h-4 w-4" />
                        <span>{reviewUploading ? 'আপলোড হচ্ছে...' : 'ছবি বা ভিডিও আপলোড করুন'}</span>
                        <input
                          type="file"
                          multiple
                          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                          onChange={handleReviewFilesChange}
                          disabled={reviewUploading || reviewDraftMedia.length >= 4}
                          className="hidden"
                        />
                      </label>
                      {reviewDraftMedia.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {reviewDraftMedia.map((m, idx) => (
                            <div
                              key={idx}
                              className="relative h-14 w-14 rounded-lg overflow-hidden border border-slate-200"
                            >
                              <ResilientImage
                                src={m.thumbnail_url || m.file_url}
                                alt="Review upload"
                                className="w-full h-full object-cover"
                              />
                              {m.media_type === 'video' && (
                                <span className="absolute bottom-0.5 left-0.5 rounded bg-black/70 text-white p-0.5">
                                  <Film className="h-3 w-3" />
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setReviewDraftMedia((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="absolute top-0.5 right-0.5 h-4 w-4 rounded-full bg-black/75 text-white flex items-center justify-center"
                                aria-label="Remove attachment"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    {reviewNotice && (
                      <p className="text-xs font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                        {reviewNotice}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={reviewSubmitting || reviewUploading}
                      className="w-full py-2.5 rounded-xl bg-black dark:bg-white text-white dark:text-black text-xs font-black uppercase hover:opacity-90 disabled:opacity-50"
                    >
                      {user ? (reviewSubmitting ? 'জমা হচ্ছে...' : 'রিভিউ জমা দিন') : 'রিভিউ দিতে লগইন করুন'}
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* সম্পর্কিত আইটেম — Exact HunterGadgets Related Items Grid */}
      {relatedItemsList.length > 0 && (
        <section className="mt-10 max-w-[1280px] mx-auto">
          <h2 className="text-center text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white">
            সম্পর্কিত আইটেম
          </h2>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 md:gap-4">
            {relatedItemsList.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                isWishlisted={wishlist.includes(p.id)}
                isCompared={compareIds.includes(p.id)}
                onToggleWishlist={onToggleWishlist}
                onToggleCompare={onToggleCompare}
                onSelectProduct={onSelectProduct}
                onQuickView={onQuickView}
                onAddToCart={(prod, v, q) => onAddToCart(prod, v, q)}
                onBuyNow={(prod, v) => onBuyNow(prod, v, 1)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Customer Review Media Preview Lightbox */}
      {previewReviewMedia && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewReviewMedia(null)}
        >
          <div
            className="relative max-w-2xl w-full bg-black rounded-2xl overflow-hidden border border-white/15"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewReviewMedia(null)}
              aria-label="Close review media"
              className="absolute top-3 right-3 z-10 p-2 rounded-full bg-black/60 text-white hover:bg-black"
            >
              <X className="h-5 w-5" />
            </button>
            {previewReviewMedia.media_type === 'video' ? (
              <video
                src={previewReviewMedia.file_url}
                poster={previewReviewMedia.thumbnail_url}
                controls
                playsInline
                className="w-full max-h-[75vh] object-contain"
              />
            ) : (
              <img
                src={previewReviewMedia.file_url}
                alt="Customer review photo"
                className="w-full max-h-[75vh] object-contain"
              />
            )}
          </div>
        </div>
      )}

      {/* Mobile Sticky 4-Zone Bottom Buy Dock (Flush at bottom-0 with zero overlap) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#111923]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 flex items-stretch h-14 no-print shadow-[0_-6px_24px_rgba(15,23,42,0.08)]">
        <button
          type="button"
          onClick={onBack}
          className="px-3.5 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300 border-r border-slate-100 dark:border-slate-800 hover:bg-slate-50"
        >
          <Store className="h-4 w-4 text-[#081149] dark:text-white" />
          <span>Store</span>
        </button>
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="px-3.5 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-[#098d20] border-r border-slate-100 dark:border-slate-800 hover:bg-emerald-50"
        >
          <MessageCircle className="h-4 w-4 text-[#098d20]" />
          <span>WhatsApp</span>
        </a>
        <button
          type="button"
          disabled={outOfStock}
          onClick={handleAddToCartFeedback}
          className="flex-1 bg-white dark:bg-slate-900 text-[#081149] dark:text-white text-xs font-black uppercase flex items-center justify-center border-r border-slate-100 dark:border-slate-800 disabled:opacity-40"
        >
          কার্ট
        </button>
        <button
          type="button"
          disabled={outOfStock}
          onClick={() => onBuyNow(product, effectiveVariant, qty)}
          className="flex-1 text-white text-xs font-black uppercase flex items-center justify-center disabled:opacity-40 transition hover:opacity-95"
          style={{ background: 'var(--ku-gradient-primary)' }}
        >
          Buy Now
        </button>
      </div>
    </div>
  );
};
