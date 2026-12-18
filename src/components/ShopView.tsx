import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { IMG_DATES, IMG_HONEY } from '../data/seedCatalog.ts';
import type { Category, Merchant, Product, ProductVariant } from '../types.ts';
import { computeProductLabProfile } from './OrganicAnalyticsWidgets.tsx';
import { ProductCard } from './ProductCard.tsx';
import { ResilientImage } from './ResilientImage.tsx';

interface ShopViewProps {
  products: Product[];
  categories: Category[];
  merchants?: Merchant[];
  initialCategory: string;
  initialSearch: string;
  initialMerchantId?: string;
  initialReadyToShip?: boolean;
  aiEnabled: boolean;
  wishlist: string[];
  compareIds?: string[];
  defaultGridCols?: 2 | 3 | 4;
  onNavigateHome?: () => void;
  onToggleWishlist: (id: string) => void;
  onToggleCompare?: (p: Product) => void;
  onSelectProduct: (p: Product) => void;
  onQuickView?: (p: Product) => void;
  onAddToCart: (p: Product, v: ProductVariant, q: number) => void;
  onBuyNow: (p: Product, v: ProductVariant) => void;
}

const WEIGHT_FILTERS = ['all', '250g', '500g', '750g', '1kg', '2kg'] as const;
const PRICE_TIERS = [
  { id: 'all', label: 'All Prices' },
  { id: 'under-500', label: 'Under ৳500' },
  { id: '500-1000', label: '৳500 – ৳1,000' },
  { id: 'over-1000', label: 'Over ৳1,000' },
] as const;
const RATING_TIERS = [
  { value: 0, label: 'All Ratings' },
  { value: 4.5, label: '4.5★ & Above' },
  { value: 4.0, label: '4.0★ & Above' },
] as const;

const CERTIFICATION_FILTERS = [
  { id: 'lab_tested', label: 'Lab Tested & Pesticide-Free' },
  { id: 'raw_unheated', label: 'Raw & Cold-Strained' },
  { id: 'zero_sugar', label: 'Zero Added Sugar / Soda' },
  { id: 'single_origin', label: 'Single-Origin Verified' },
] as const;

const NUTRITIONAL_FILTERS = [
  'Antioxidant Rich',
  'Mineral & Enzyme Dense',
  'Low-GI Sweetener',
] as const;

const ORIGIN_REGIONS = [
  'all',
  'Sundarbans',
  'Chuadanga',
  'Madinah',
  'Sirajganj',
  'Faridpur',
  'Rajshahi',
] as const;

const PAGE_SIZE = 12;

export const ShopView: React.FC<ShopViewProps> = ({
  products,
  categories,
  merchants = [],
  initialCategory,
  initialSearch,
  initialMerchantId = 'all',
  initialReadyToShip = false,
  aiEnabled,
  wishlist,
  compareIds = [],
  defaultGridCols = 3,
  onNavigateHome,
  onToggleWishlist,
  onToggleCompare,
  onSelectProduct,
  onQuickView,
  onAddToCart,
  onBuyNow,
}) => {
  const [selectedCategory, setSelectedCategory] = useState(initialCategory || 'all');
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [selectedMerchantId, setSelectedMerchantId] = useState(initialMerchantId || 'all');
  const [onlyReadyToShip, setOnlyReadyToShip] = useState(initialReadyToShip);
  const [onlyBulkDeals, setOnlyBulkDeals] = useState(false);
  const [minRating, setMinRating] = useState<number>(0);
  const [searchTerm, setSearchTerm] = useState(initialSearch || '');
  const [sortBy, setSortBy] = useState<
    'featured' | 'bestseller' | 'newest' | 'price-asc' | 'price-desc' | 'rating'
  >('featured');
  const [weightFilter, setWeightFilter] = useState<(typeof WEIGHT_FILTERS)[number]>('all');
  const [priceTier, setPriceTier] = useState<(typeof PRICE_TIERS)[number]['id']>('all');
  const [maxPrice, setMaxPrice] = useState<number>(4000);
  const [selectedCerts, setSelectedCerts] = useState<string[]>([]);
  const [selectedNutrition, setSelectedNutrition] = useState<string[]>([]);
  const [selectedOrigin, setSelectedOrigin] = useState<string>('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [onlyCombos, setOnlyCombos] = useState(false);
  const [onlyFeatured, setOnlyFeatured] = useState(false);
  const [gridCols, setGridCols] = useState<2 | 3 | 4>(defaultGridCols);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);

  const [aiMatchedIds, setAiMatchedIds] = useState<string[] | null>(null);
  const [aiSummary, setAiSummary] = useState('');
  const [aiSearching, setAiSearching] = useState(false);

  useEffect(() => {
    setSelectedCategory(initialCategory || 'all');
    setPage(1);
  }, [initialCategory]);

  useEffect(() => {
    setSearchTerm(initialSearch || '');
    setAiMatchedIds(null);
    setAiSummary('');
    setPage(1);
  }, [initialSearch]);

  useEffect(() => {
    setSelectedMerchantId(initialMerchantId || 'all');
    setPage(1);
  }, [initialMerchantId]);

  useEffect(() => {
    setOnlyReadyToShip(initialReadyToShip);
    setPage(1);
  }, [initialReadyToShip]);

  useEffect(() => {
    setGridCols(defaultGridCols);
  }, [defaultGridCols]);

  const hiddenMerchantIds = useMemo(
    () =>
      new Set(
        merchants
          .filter((m) => m.status !== 'approved' || Boolean(m.productsHidden))
          .map((m) => m.id)
      ),
    [merchants]
  );

  const publishedProducts = useMemo(
    () =>
      products.filter(
        (p) => p.published && (!p.merchantId || !hiddenMerchantIds.has(p.merchantId))
      ),
    [products, hiddenMerchantIds]
  );

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of publishedProducts) {
      map[p.categoryId] = (map[p.categoryId] || 0) + 1;
    }
    return map;
  }, [publishedProducts]);

  const availableBrands = useMemo(() => {
    const set = new Set<string>();
    for (const p of publishedProducts) {
      if (p.brand && p.brand.trim()) set.add(p.brand.trim());
    }
    return Array.from(set).sort();
  }, [publishedProducts]);

  const availableSuppliers = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of merchants) {
      if (m.status === 'approved' && !m.productsHidden) {
        map.set(m.id, m.shopName);
      }
    }
    for (const p of publishedProducts) {
      if (p.merchantId && p.merchantName && !hiddenMerchantIds.has(p.merchantId)) {
        map.set(p.merchantId, p.merchantName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [merchants, publishedProducts, hiddenMerchantIds]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedCategory !== 'all') count++;
    if (selectedBrand !== 'all') count++;
    if (selectedMerchantId !== 'all') count++;
    if (onlyReadyToShip) count++;
    if (onlyBulkDeals) count++;
    if (minRating > 0) count++;
    if (weightFilter !== 'all') count++;
    if (priceTier !== 'all') count++;
    if (maxPrice < 4000) count++;
    if (selectedCerts.length > 0) count += selectedCerts.length;
    if (selectedNutrition.length > 0) count += selectedNutrition.length;
    if (selectedOrigin !== 'all') count++;
    if (inStockOnly) count++;
    if (onlyCombos) count++;
    if (onlyFeatured) count++;
    if (searchTerm.trim()) count++;
    return count;
  }, [
    selectedCategory,
    selectedBrand,
    selectedMerchantId,
    onlyReadyToShip,
    onlyBulkDeals,
    minRating,
    weightFilter,
    priceTier,
    maxPrice,
    selectedCerts,
    selectedNutrition,
    selectedOrigin,
    inStockOnly,
    onlyCombos,
    onlyFeatured,
    searchTerm,
  ]);

  const resetAllFilters = () => {
    setSelectedCategory('all');
    setSelectedBrand('all');
    setSelectedMerchantId('all');
    setOnlyReadyToShip(false);
    setOnlyBulkDeals(false);
    setMinRating(0);
    setWeightFilter('all');
    setPriceTier('all');
    setMaxPrice(4000);
    setSelectedCerts([]);
    setSelectedNutrition([]);
    setSelectedOrigin('all');
    setInStockOnly(false);
    setOnlyCombos(false);
    setOnlyFeatured(false);
    setSearchTerm('');
    setAiMatchedIds(null);
    setAiSummary('');
    setPage(1);
  };

  const filteredProducts = useMemo(() => {
    let list = publishedProducts.filter((p) => {
      if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) return false;
      if (selectedBrand !== 'all' && (p.brand || '').trim() !== selectedBrand) return false;
      if (selectedMerchantId !== 'all' && p.merchantId !== selectedMerchantId) return false;
      if (onlyReadyToShip && p.readyToShip === false) return false;
      if (onlyBulkDeals && (!p.bulkTiers || p.bulkTiers.length === 0)) return false;
      if (minRating > 0 && p.rating < minRating) return false;
      if (inStockOnly && p.stock <= 0) return false;
      if (onlyCombos && !p.isCombo) return false;
      if (onlyFeatured && !p.featured) return false;

      if (weightFilter !== 'all') {
        const hasWeight = (p.variants || []).some((v) =>
          v.weight.toLowerCase().includes(weightFilter.toLowerCase())
        );
        if (!hasWeight) return false;
      }

      const minPrice =
        p.variants && p.variants.length > 0
          ? Math.min(...p.variants.map((v) => v.salePrice))
          : p.salePrice;

      if (minPrice > maxPrice) return false;

      if (priceTier !== 'all') {
        if (priceTier === 'under-500' && minPrice >= 500) return false;
        if (priceTier === '500-1000' && (minPrice < 500 || minPrice > 1000)) return false;
        if (priceTier === 'over-1000' && minPrice <= 1000) return false;
      }

      if (selectedCerts.length > 0 || selectedNutrition.length > 0 || selectedOrigin !== 'all') {
        const profile = computeProductLabProfile(p);
        if (
          selectedOrigin !== 'all' &&
          profile.originRegion.toLowerCase() !== selectedOrigin.toLowerCase()
        ) {
          return false;
        }
        if (
          selectedCerts.length > 0 &&
          !selectedCerts.every((c) =>
            profile.certificationKeys.includes(c as 'lab_tested' | 'raw_unheated' | 'zero_sugar' | 'single_origin')
          )
        ) {
          return false;
        }
        if (
          selectedNutrition.length > 0 &&
          !selectedNutrition.every((n) =>
            profile.nutritionalTags.includes(
              n as 'Antioxidant Rich' | 'Mineral & Enzyme Dense' | 'Low-GI Sweetener' | 'Zero Added Sugar'
            )
          )
        ) {
          return false;
        }
      }

      if (aiMatchedIds && aiMatchedIds.length > 0) {
        return aiMatchedIds.includes(p.id);
      }
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const hay = `${p.name} ${p.bengaliName || ''} ${p.brand || ''} ${p.categoryName || ''} ${p.shortDescription || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });

    if (sortBy === 'price-asc') {
      list = [...list].sort((a, b) => a.salePrice - b.salePrice);
    } else if (sortBy === 'price-desc') {
      list = [...list].sort((a, b) => b.salePrice - a.salePrice);
    } else if (sortBy === 'rating') {
      list = [...list].sort((a, b) => b.rating - a.rating);
    } else if (sortBy === 'bestseller') {
      list = [...list].sort((a, b) => Number(b.bestSeller) - Number(a.bestSeller));
    } else if (sortBy === 'newest') {
      list = [...list].sort((a, b) => Number(b.newArrival) - Number(a.newArrival));
    } else {
      list = [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
    }
    return list;
  }, [
    publishedProducts,
    selectedCategory,
    selectedBrand,
    selectedMerchantId,
    onlyReadyToShip,
    onlyBulkDeals,
    minRating,
    inStockOnly,
    onlyCombos,
    onlyFeatured,
    weightFilter,
    priceTier,
    maxPrice,
    selectedCerts,
    selectedNutrition,
    selectedOrigin,
    aiMatchedIds,
    searchTerm,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [filteredProducts, currentPage]);

  const handleSmartSearch = async () => {
    if (!searchTerm.trim() || !aiEnabled) return;
    setAiSearching(true);
    setAiSummary('');
    try {
      const resp = await fetch('/api/ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: searchTerm.trim(),
          products: publishedProducts.map((p) => ({
            id: p.id,
            name: p.name,
            bengaliName: p.bengaliName,
            categoryName: p.categoryName,
            tags: p.tags,
          })),
        }),
      });
      const data = (await resp.json()) as { matchedIds?: string[]; summary?: string; error?: string };
      if (resp.ok && data.matchedIds) {
        setAiMatchedIds(data.matchedIds);
        setAiSummary(data.summary || '');
        setPage(1);
      }
    } catch {
      setAiMatchedIds(null);
    } finally {
      setAiSearching(false);
    }
  };

  const activeCategoryObj = categories.find((c) => c.id === selectedCategory);

  const FilterPanel = (
    <div className="space-y-6">
      {/* Categories */}
      <div className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-muted)]">
          Categories
        </h2>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setPage(1);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-colors ${
              selectedCategory === 'all'
                ? 'bg-[var(--ku-primary)] text-white font-semibold'
                : 'text-[var(--ku-text)] hover:bg-[var(--ku-surface-alt)]'
            }`}
          >
            <span>All Organic Harvests</span>
            <span className={`font-mono ${selectedCategory === 'all' ? 'text-white/80' : 'text-[var(--ku-muted)]'}`}>
              {publishedProducts.length}
            </span>
          </button>
          {categories
            .filter((c) => c.active)
            .sort((a, b) => a.displayOrder - b.displayOrder)
            .map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setPage(1);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-colors ${
                  selectedCategory === cat.id
                    ? 'bg-[var(--ku-primary)] text-white font-semibold'
                    : 'text-[var(--ku-text)] hover:bg-[var(--ku-surface-alt)]'
                }`}
              >
                <span className="truncate pr-2">{cat.name}</span>
                <span
                  className={`font-mono shrink-0 ${
                    selectedCategory === cat.id ? 'text-white/80' : 'text-[var(--ku-muted)]'
                  }`}
                >
                  {categoryCounts[cat.id] || 0}
                </span>
              </button>
            ))}
        </div>
      </div>

      {/* Price Range Slider + Tiers */}
      <div className="border-t border-[var(--ku-border)] pt-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-muted)]">
            Price Range
          </h2>
          <span className="text-xs font-mono tabular-nums font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
            Up to ৳{maxPrice.toLocaleString()}
          </span>
        </div>
        <input
          type="range"
          min={250}
          max={4000}
          step={50}
          value={maxPrice}
          aria-label="Maximum price"
          onChange={(e) => {
            setMaxPrice(Number(e.target.value));
            setPage(1);
          }}
          className="w-full accent-[var(--ku-primary)] cursor-pointer"
        />
        <div className="flex justify-between text-[10px] font-mono tabular-nums text-[var(--ku-muted)]">
          <span>৳250</span>
          <span>৳4,000+</span>
        </div>
        <div className="space-y-1 pt-1">
          {PRICE_TIERS.map((tier) => (
            <button
              key={tier.id}
              type="button"
              onClick={() => {
                setPriceTier(tier.id);
                setPage(1);
              }}
              className={`w-full text-left px-3 py-1.5 rounded-lg text-xs transition-colors ${
                priceTier === tier.id
                  ? 'bg-[var(--ku-primary)]/12 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-semibold'
                  : 'text-[var(--ku-text)] hover:bg-[var(--ku-surface-alt)]'
              }`}
            >
              {tier.label}
            </button>
          ))}
        </div>
      </div>

      {/* Certification & Lab Verification Filters */}
      <div className="border-t border-[var(--ku-border)] pt-5 space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-muted)]">
          Lab &amp; Purity Verification
        </h2>
        <div className="space-y-1.5">
          {CERTIFICATION_FILTERS.map((cert) => {
            const checked = selectedCerts.includes(cert.id);
            return (
              <label
                key={cert.id}
                className="flex items-center justify-between gap-2 text-xs text-[var(--ku-text)] cursor-pointer py-0.5"
              >
                <span className="truncate">{cert.label}</span>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    setSelectedCerts((prev) =>
                      checked ? prev.filter((x) => x !== cert.id) : [...prev, cert.id]
                    );
                    setPage(1);
                  }}
                  className="h-4 w-4 rounded border-stone-300 accent-[var(--ku-primary)] shrink-0"
                />
              </label>
            );
          })}
        </div>
      </div>

      {/* Nutritional Density Profile */}
      <div className="border-t border-[var(--ku-border)] pt-5 space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-muted)]">
          Nutritional Profile
        </h2>
        <div className="space-y-1.5">
          {NUTRITIONAL_FILTERS.map((tag) => {
            const checked = selectedNutrition.includes(tag);
            return (
              <label
                key={tag}
                className="flex items-center justify-between gap-2 text-xs text-[var(--ku-text)] cursor-pointer py-0.5"
              >
                <span className="truncate">{tag}</span>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    setSelectedNutrition((prev) =>
                      checked ? prev.filter((x) => x !== tag) : [...prev, tag]
                    );
                    setPage(1);
                  }}
                  className="h-4 w-4 rounded border-stone-300 accent-[var(--ku-primary)] shrink-0"
                />
              </label>
            );
          })}
        </div>
      </div>

      {/* Harvest Origin Region */}
      <div className="border-t border-[var(--ku-border)] pt-5 space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-muted)]">
          Harvest Origin Region
        </h2>
        <select
          aria-label="Filter by harvest origin"
          value={selectedOrigin}
          onChange={(e) => {
            setSelectedOrigin(e.target.value);
            setPage(1);
          }}
          className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-text)] px-3 py-2 text-xs font-medium"
        >
          {ORIGIN_REGIONS.map((region) => (
            <option key={region} value={region}>
              {region === 'all' ? 'All Verified Regions' : region}
            </option>
          ))}
        </select>
      </div>

      {/* Verified Organic Supplier Filter */}
      {availableSuppliers.length > 0 && (
        <div className="border-t border-[var(--ku-border)] pt-5 space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-muted)]">
            Verified Organic Suppliers
          </h2>
          <select
            aria-label="Filter by verified organic supplier"
            value={selectedMerchantId}
            onChange={(e) => {
              setSelectedMerchantId(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-text)] px-3 py-2 text-xs font-medium"
          >
            <option value="all">All Verified Suppliers ({availableSuppliers.length})</option>
            {availableSuppliers.map((sup) => (
              <option key={sup.id} value={sup.id}>
                {sup.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Brand Filter */}
      {availableBrands.length > 0 && (
        <div className="border-t border-[var(--ku-border)] pt-5 space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-muted)]">
            Brand &amp; Harvest Origin
          </h2>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setSelectedBrand('all');
                setPage(1);
              }}
              className={`w-full text-left px-3 py-1.5 rounded-lg text-xs transition-colors ${
                selectedBrand === 'all'
                  ? 'bg-[var(--ku-primary)]/12 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-semibold'
                  : 'text-[var(--ku-text)] hover:bg-[var(--ku-surface-alt)]'
              }`}
            >
              All Producers
            </button>
            {availableBrands.map((brand) => (
              <button
                key={brand}
                type="button"
                onClick={() => {
                  setSelectedBrand(brand);
                  setPage(1);
                }}
                className={`w-full text-left px-3 py-1.5 rounded-lg text-xs transition-colors ${
                  selectedBrand === brand
                    ? 'bg-[var(--ku-primary)]/12 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-semibold'
                    : 'text-[var(--ku-text)] hover:bg-[var(--ku-surface-alt)]'
                }`}
              >
                {brand}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Pack Size / Weight */}
      <div className="border-t border-[var(--ku-border)] pt-5 space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-muted)]">
          Pack Size
        </h2>
        <div className="grid grid-cols-3 gap-1.5">
          {WEIGHT_FILTERS.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => {
                setWeightFilter(w);
                setPage(1);
              }}
              className={`px-2.5 py-1.5 rounded-lg text-xs border transition-colors ${
                weightFilter === w
                  ? 'border-[var(--ku-primary)] bg-[var(--ku-primary)] text-white font-semibold'
                  : 'border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-text)] hover:border-[var(--ku-primary)]/40'
              }`}
            >
              {w === 'all' ? 'All' : w}
            </button>
          ))}
        </div>
      </div>

      {/* Rating Filter */}
      <div className="border-t border-[var(--ku-border)] pt-5 space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-muted)]">
          Customer Rating
        </h2>
        <div className="space-y-1">
          {RATING_TIERS.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => {
                setMinRating(r.value);
                setPage(1);
              }}
              className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-colors ${
                minRating === r.value
                  ? 'bg-[var(--ku-primary)]/12 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-semibold'
                  : 'text-[var(--ku-text)] hover:bg-[var(--ku-surface-alt)]'
              }`}
            >
              {r.value > 0 && <Star className="h-3.5 w-3.5 fill-[var(--ku-accent)] text-[var(--ku-accent)]" />}
              <span>{r.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Availability & Wholesale Highlights */}
      <div className="border-t border-[var(--ku-border)] pt-5 space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-muted)]">
          Sourcing &amp; Wholesale
        </h2>
        <label className="flex items-center justify-between gap-2 text-xs text-[var(--ku-text)] cursor-pointer py-1">
          <span>Ready to Ship</span>
          <input
            type="checkbox"
            checked={onlyReadyToShip}
            onChange={(e) => {
              setOnlyReadyToShip(e.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 rounded border-stone-300 accent-[var(--ku-primary)]"
          />
        </label>
        <label className="flex items-center justify-between gap-2 text-xs text-[var(--ku-text)] cursor-pointer py-1">
          <span>Bulk Tier Wholesale</span>
          <input
            type="checkbox"
            checked={onlyBulkDeals}
            onChange={(e) => {
              setOnlyBulkDeals(e.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 rounded border-stone-300 accent-[var(--ku-primary)]"
          />
        </label>
        <label className="flex items-center justify-between gap-2 text-xs text-[var(--ku-text)] cursor-pointer py-1">
          <span>In Stock Only</span>
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => {
              setInStockOnly(e.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 rounded border-stone-300 accent-[var(--ku-primary)]"
          />
        </label>
        <label className="flex items-center justify-between gap-2 text-xs text-[var(--ku-text)] cursor-pointer py-1">
          <span>Combo &amp; Gift Packs</span>
          <input
            type="checkbox"
            checked={onlyCombos}
            onChange={(e) => {
              setOnlyCombos(e.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 rounded border-stone-300 accent-[var(--ku-primary)]"
          />
        </label>
        <label className="flex items-center justify-between gap-2 text-xs text-[var(--ku-text)] cursor-pointer py-1">
          <span>Featured Harvests</span>
          <input
            type="checkbox"
            checked={onlyFeatured}
            onChange={(e) => {
              setOnlyFeatured(e.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 rounded border-stone-300 accent-[var(--ku-primary)]"
          />
        </label>
      </div>

      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={resetAllFilters}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 ku-btn-radius border border-[var(--ku-border)] bg-[var(--ku-card)] text-xs font-semibold text-[var(--ku-text)] hover:bg-[var(--ku-surface-alt)]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset All Filters
        </button>
      )}
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="max-w-[1360px] w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6"
    >
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[var(--ku-muted)]">
        <button
          type="button"
          onClick={() => (onNavigateHome ? onNavigateHome() : resetAllFilters())}
          className="hover:text-[var(--ku-primary)] transition-colors"
        >
          Home
        </button>
        <span aria-hidden="true">/</span>
        <button
          type="button"
          onClick={() => {
            setSelectedCategory('all');
            setPage(1);
          }}
          className={`hover:text-[var(--ku-primary)] transition-colors ${
            !activeCategoryObj ? 'font-semibold text-[var(--ku-text)]' : ''
          }`}
        >
          Shop
        </button>
        {activeCategoryObj && (
          <>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-[var(--ku-text)]">{activeCategoryObj.name}</span>
          </>
        )}
      </nav>

      {/* Page Heading & Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 border-b border-[var(--ku-border)] pb-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
            Pure Pantry Catalog
          </p>
          <h1 className="ku-section-heading text-2xl sm:text-3xl font-display font-black tracking-tight text-[#081149] dark:text-[#E8EDF8] mt-1">
            <span>{activeCategoryObj ? activeCategoryObj.name : 'Shop All Organic Foods'}</span>
          </h1>
          <p className="text-xs text-[var(--ku-muted)] mt-1.5">
            Showing <span className="font-mono font-semibold text-[var(--ku-text)] tabular-nums">{paginatedProducts.length}</span> of{' '}
            <span className="font-mono tabular-nums">{filteredProducts.length}</span> matching harvests
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="relative flex-1 min-w-0 sm:min-w-[210px] sm:w-72">
            <Search className="h-4 w-4 text-[var(--ku-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setAiMatchedIds(null);
                setAiSummary('');
                setPage(1);
              }}
              placeholder="Search honey, gur, ajwa, ghee..."
              className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-text)] focus:outline-none focus:border-[var(--ku-primary)]"
            />
          </div>

          {aiEnabled && searchTerm.trim().length > 2 && (
            <button
              type="button"
              disabled={aiSearching}
              onClick={handleSmartSearch}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 ku-btn-radius bg-[var(--ku-primary)] text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {aiSearching ? 'Searching...' : 'Smart Search'}
            </button>
          )}

          <select
            aria-label="Sort products"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as typeof sortBy);
              setPage(1);
            }}
            className="rounded-lg border border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-text)] px-3 py-2.5 text-xs font-medium"
          >
            <option value="featured">Sort by: Popular</option>
            <option value="bestseller">Sort by: Best Sellers</option>
            <option value="newest">Sort by: Newest Harvests</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="rating">Highest Rated</option>
          </select>

          {/* Grid density toggle (desktop: 3-col / 4-col matching Panel 2) */}
          <div className="hidden xl:inline-flex items-center rounded-lg border border-[var(--ku-border)] bg-[var(--ku-card)] p-0.5">
            <button
              type="button"
              onClick={() => setGridCols(4)}
              aria-label="4-column grid"
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold ${
                gridCols === 4 ? 'bg-[var(--ku-primary)] text-white' : 'text-[var(--ku-muted)] hover:text-[var(--ku-text)]'
              }`}
            >
              4 Col
            </button>
            <button
              type="button"
              onClick={() => setGridCols(3)}
              aria-label="3-column grid"
              className={`p-2 rounded-md ${
                gridCols === 3 ? 'bg-[var(--ku-primary)] text-white' : 'text-[var(--ku-muted)] hover:text-[var(--ku-text)]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setGridCols(2)}
              aria-label="2-column grid"
              className={`p-2 rounded-md ${
                gridCols === 2 ? 'bg-[var(--ku-primary)] text-white' : 'text-[var(--ku-muted)] hover:text-[var(--ku-text)]'
              }`}
            >
              <Square className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Mobile Filters Toggle */}
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((o) => !o)}
            className="lg:hidden inline-flex items-center gap-1.5 rounded-lg border border-[var(--ku-border)] bg-[var(--ku-card)] px-3.5 py-2.5 text-xs font-semibold text-[var(--ku-text)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </button>
        </div>
      </div>

      {/* Hand-Swipeable Horizontal Category Switcher (Quick Left/Right Swipe Selection) */}
      <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1.5 touch-pan-x">
        <button
          type="button"
          onClick={() => {
            setSelectedCategory('all');
            setPage(1);
          }}
          className={`flex shrink-0 items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-extrabold transition ${
            selectedCategory === 'all'
              ? 'border-[var(--ku-primary)] bg-[var(--ku-primary)] text-white shadow-sm'
              : 'border-[color-mix(in_srgb,var(--ku-primary)_22%,var(--ku-border))] bg-[var(--ku-card)] text-[#081149] dark:text-[#E8EDF8] hover:border-[var(--ku-primary)]/50'
          }`}
        >
          <span className="whitespace-nowrap">সব পণ্য</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
              selectedCategory === 'all'
                ? 'bg-white/20 text-white'
                : 'bg-[var(--ku-primary-soft)] text-[var(--ku-primary)] dark:bg-slate-800 dark:text-[var(--ku-primary-light)]'
            }`}
          >
            {publishedProducts.length}
          </span>
        </button>

        {categories
          .filter((c) => c.active)
          .sort((a, b) => a.displayOrder - b.displayOrder)
          .map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setPage(1);
                }}
                className={`flex shrink-0 items-center gap-2.5 rounded-2xl border px-2.5 py-1.5 text-left transition ${
                  active
                    ? 'border-[var(--ku-primary)] bg-[var(--ku-primary-soft)] dark:bg-slate-800 ring-1 ring-[var(--ku-primary)] shadow-xs'
                    : 'border-[color-mix(in_srgb,var(--ku-primary)_20%,var(--ku-border))] bg-[var(--ku-card)] hover:border-[var(--ku-primary)]/50'
                }`}
              >
                <div className="h-9 w-9 rounded-xl border border-[color-mix(in_srgb,var(--ku-primary)_22%,var(--ku-border))] bg-[var(--ku-card)] p-0.5 shrink-0">
                  <div
                    className="h-full w-full rounded-[9px] overflow-hidden"
                    style={{
                      background:
                        'linear-gradient(155deg, color-mix(in srgb, var(--ku-primary) 8%, #f8fbf9) 0%, color-mix(in srgb, var(--ku-primary) 4%, #eef4f7) 100%)',
                    }}
                  >
                    <ResilientImage
                      src={cat.image}
                      alt={cat.name}
                      priority
                      className="h-full w-full object-cover object-center contrast-[1.03] saturate-[1.04]"
                    />
                  </div>
                </div>
                <div className="min-w-0 pr-1">
                  <p
                    className={`text-xs font-extrabold whitespace-nowrap ${
                      active
                        ? 'text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]'
                        : 'text-[#081149] dark:text-[#E8EDF8]'
                    }`}
                    style={!active && cat.textColor ? { color: cat.textColor } : undefined}
                  >
                    {cat.bengaliName || cat.name}
                  </p>
                  <p className="text-[10px] font-semibold text-[var(--ku-muted)] tabular-nums">
                    {categoryCounts[cat.id] || 0} টি পণ্য
                  </p>
                </div>
              </button>
            );
          })}
      </div>

      {/* Mobile Collapsible Filter Drawer */}
      {mobileFiltersOpen && (
        <div className="lg:hidden ku-surface-card border p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--ku-border)] pb-3">
            <span className="text-sm font-semibold text-[var(--ku-text)]">Refine Catalog</span>
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className="p-1 text-[var(--ku-muted)] hover:text-[var(--ku-text)]"
              aria-label="Close filters"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {FilterPanel}
        </div>
      )}

      {/* Active Filter Summary Bar */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[var(--ku-muted)] font-medium">Active refinements:</span>
          {selectedCategory !== 'all' && activeCategoryObj && (
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--ku-card)] border border-[var(--ku-border)] text-[var(--ku-text)]"
            >
              {activeCategoryObj.name}
              <X className="h-3 w-3" />
            </button>
          )}
          {selectedBrand !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedBrand('all')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--ku-card)] border border-[var(--ku-border)] text-[var(--ku-text)]"
            >
              Brand: {selectedBrand}
              <X className="h-3 w-3" />
            </button>
          )}
          {minRating > 0 && (
            <button
              type="button"
              onClick={() => setMinRating(0)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--ku-card)] border border-[var(--ku-border)] text-[var(--ku-text)]"
            >
              {minRating}★ &amp; up
              <X className="h-3 w-3" />
            </button>
          )}
          {weightFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setWeightFilter('all')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--ku-card)] border border-[var(--ku-border)] text-[var(--ku-text)]"
            >
              Size: {weightFilter}
              <X className="h-3 w-3" />
            </button>
          )}
          {priceTier !== 'all' && (
            <button
              type="button"
              onClick={() => setPriceTier('all')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--ku-card)] border border-[var(--ku-border)] text-[var(--ku-text)]"
            >
              {PRICE_TIERS.find((t) => t.id === priceTier)?.label}
              <X className="h-3 w-3" />
            </button>
          )}
          {inStockOnly && (
            <button
              type="button"
              onClick={() => setInStockOnly(false)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--ku-card)] border border-[var(--ku-border)] text-[var(--ku-text)]"
            >
              In Stock
              <X className="h-3 w-3" />
            </button>
          )}
          {onlyCombos && (
            <button
              type="button"
              onClick={() => setOnlyCombos(false)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--ku-card)] border border-[var(--ku-border)] text-[var(--ku-text)]"
            >
              Combos
              <X className="h-3 w-3" />
            </button>
          )}
          {onlyFeatured && (
            <button
              type="button"
              onClick={() => setOnlyFeatured(false)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--ku-card)] border border-[var(--ku-border)] text-[var(--ku-text)]"
            >
              Featured
              <X className="h-3 w-3" />
            </button>
          )}
          {maxPrice < 4000 && (
            <button
              type="button"
              onClick={() => setMaxPrice(4000)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--ku-card)] border border-[var(--ku-border)] text-[var(--ku-text)]"
            >
              Max ৳{maxPrice.toLocaleString()}
              <X className="h-3 w-3" />
            </button>
          )}
          {selectedOrigin !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedOrigin('all')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--ku-card)] border border-[var(--ku-border)] text-[var(--ku-text)]"
            >
              Origin: {selectedOrigin}
              <X className="h-3 w-3" />
            </button>
          )}
          {selectedCerts.map((certId) => (
            <button
              key={certId}
              type="button"
              onClick={() => setSelectedCerts((prev) => prev.filter((x) => x !== certId))}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--ku-card)] border border-[var(--ku-border)] text-[var(--ku-text)]"
            >
              {CERTIFICATION_FILTERS.find((c) => c.id === certId)?.label || certId}
              <X className="h-3 w-3" />
            </button>
          ))}
          {selectedNutrition.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedNutrition((prev) => prev.filter((x) => x !== tag))}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--ku-card)] border border-[var(--ku-border)] text-[var(--ku-text)]"
            >
              {tag}
              <X className="h-3 w-3" />
            </button>
          ))}
          <button
            type="button"
            onClick={resetAllFilters}
            className="text-[var(--ku-primary)] font-semibold hover:underline ml-1"
          >
            Clear all
          </button>
        </div>
      )}

      {aiSummary && (
        <div className="p-3.5 rounded-xl ku-surface-alt border border-[var(--ku-primary)]/25 text-xs text-[var(--ku-text)] flex items-center justify-between">
          <span>{aiSummary}</span>
          <button
            type="button"
            onClick={() => {
              setAiMatchedIds(null);
              setAiSummary('');
            }}
            className="text-[var(--ku-primary)] font-semibold underline ml-4 whitespace-nowrap"
          >
            Clear Smart Filter
          </button>
        </div>
      )}

      {/* Main Catalog Split: Left Sidebar + Product Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-28 ku-surface-card border p-5 min-w-0">
          {FilterPanel}
        </aside>

        <div className="lg:col-span-9 space-y-6 min-w-0">
          {/* OfferTopUp Dynamic Brand Hero Promo Banner */}
          <div
            className="relative rounded-2xl overflow-hidden border border-white/15 px-5 sm:px-8 py-5 sm:py-6 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm"
            style={{ background: 'var(--ku-gradient-primary)' }}
          >
            <div className="space-y-2.5 max-w-md z-10 text-white">
              <h2 className="text-xl sm:text-2xl font-display font-bold leading-tight text-white">
                Natural Goodness in Every Bite
              </h2>
              <p className="text-xs text-white/85 font-medium">
                Fresh seasonal Sundarban raw honey, Chuadanga date palm jaggery &amp; Madinah Ajwa dates.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setOnlyFeatured(true);
                  setPage(1);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white text-[var(--ku-primary)] text-xs font-bold hover:bg-white/95 transition-colors shadow-xs"
              >
                Shop Now
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-2.5 shrink-0 z-10">
              <div className="h-20 w-24 sm:h-24 sm:w-28 rounded-xl overflow-hidden border-2 border-white shadow-sm">
                <ResilientImage src={IMG_DATES} alt="Madinah Ajwa Dates" className="w-full h-full object-cover" />
              </div>
              <div className="h-20 w-24 sm:h-24 sm:w-28 rounded-xl overflow-hidden border-2 border-white shadow-sm">
                <ResilientImage src={IMG_HONEY} alt="Natural Raw Honey" className="w-full h-full object-cover" />
              </div>
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="ku-surface-card border p-12 text-center space-y-3">
              <p className="text-base font-semibold text-[var(--ku-text)]">
                No harvests match your selected filters
              </p>
              <p className="text-xs text-[var(--ku-muted)] max-w-md mx-auto">
                Try broadening your pack size, clearing price or brand filters, or browsing all categories.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1.5 px-4 py-2 ku-btn-radius bg-[var(--ku-primary)] text-white text-xs font-semibold"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Filters
              </button>
            </div>
          ) : (
            <>
              <div
                className={`grid grid-cols-2 ${
                  gridCols === 4
                    ? 'xl:grid-cols-4'
                    : gridCols === 3
                    ? 'xl:grid-cols-3'
                    : 'xl:grid-cols-2'
                } gap-3 sm:gap-5 lg:gap-6`}
              >
                {paginatedProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    isWishlisted={wishlist.includes(product.id)}
                    isCompared={compareIds.includes(product.id)}
                    onToggleWishlist={onToggleWishlist}
                    onToggleCompare={onToggleCompare}
                    onSelectProduct={onSelectProduct}
                    onQuickView={onQuickView}
                    onAddToCart={onAddToCart}
                    onBuyNow={onBuyNow}
                    onSelectSupplier={(merchantId) => {
                      setSelectedMerchantId(merchantId);
                      setPage(1);
                    }}
                  />
                ))}
              </div>

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-[var(--ku-border)] pt-6 text-xs">
                  <span className="text-[var(--ku-muted)]">
                    Page <strong className="font-mono text-[var(--ku-text)]">{currentPage}</strong> of{' '}
                    <span className="font-mono">{totalPages}</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-text)] disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Prev
                    </button>
                    {Array.from({ length: totalPages }).map((_, i) => {
                      const num = i + 1;
                      return (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setPage(num)}
                          className={`h-8 w-8 rounded-lg font-mono font-semibold border transition-colors ${
                            currentPage === num
                              ? 'bg-[var(--ku-primary)] border-[var(--ku-primary)] text-white'
                              : 'bg-[var(--ku-card)] border-[var(--ku-border)] text-[var(--ku-text)] hover:border-[var(--ku-primary)]/40'
                          }`}
                        >
                          {num}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-text)] disabled:opacity-40"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
};
