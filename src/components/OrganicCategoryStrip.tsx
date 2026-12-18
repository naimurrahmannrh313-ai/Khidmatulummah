import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, Zap } from 'lucide-react';
import type { Category } from '../types.ts';
import { ResilientImage } from './ResilientImage.tsx';

interface OrganicCategoryStripProps {
  categories: Category[];
  categoryCounts: Record<string, number>;
  selectedCategoryId?: string;
  onSelectCategory: (categoryId: string) => void;
  onViewAll: () => void;
}

export const OrganicCategoryStrip: React.FC<OrganicCategoryStripProps> = ({
  categories,
  categoryCounts,
  selectedCategoryId,
  onSelectCategory,
  onViewAll,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const autoPausedUntilRef = useRef<number>(0);
  const isHoveringRef = useRef(false);
  const isPointerDownRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartScrollRef = useRef(0);
  const didDragRef = useRef(false);

  const [autoPlay, setAutoPlay] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  // Triple list enables seamless infinite swipe in BOTH left and right directions
  const loopedCategories = useMemo(() => {
    if (categories.length === 0) return [];
    return [...categories, ...categories, ...categories];
  }, [categories]);

  const pauseAutoBriefly = useCallback((ms = 3200) => {
    autoPausedUntilRef.current = Date.now() + ms;
  }, []);

  // Initialize scroll position to the middle copy so user can immediately swipe left OR right
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || categories.length === 0) return;
    const raf = requestAnimationFrame(() => {
      const singleSetWidth = el.scrollWidth / 3;
      if (singleSetWidth > 0 && el.scrollLeft < singleSetWidth * 0.25) {
        el.scrollLeft = singleSetWidth;
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [categories.length]);

  // Normalize infinite loop boundaries & update active dot index on scroll
  const handleScrollSync = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el || categories.length === 0) return;
    const singleSetWidth = el.scrollWidth / 3;
    if (singleSetWidth <= 0) return;

    if (el.scrollLeft < singleSetWidth * 0.35) {
      el.scrollLeft += singleSetWidth;
    } else if (el.scrollLeft >= singleSetWidth * 2.15) {
      el.scrollLeft -= singleSetWidth;
    }

    const relativePos = ((el.scrollLeft % singleSetWidth) + singleSetWidth) % singleSetWidth;
    const approxCardWidth = singleSetWidth / categories.length;
    if (approxCardWidth > 0) {
      const idx = Math.round(relativePos / approxCardWidth) % categories.length;
      setActiveIndex(idx);
    }
  }, [categories.length]);

  // Gentle auto-scroll loop (pauses cleanly on touch, hover, drag, or reduced motion)
  useEffect(() => {
    if (!autoPlay || categories.length === 0) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let frameId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(48, now - lastTime);
      lastTime = now;

      const el = scrollContainerRef.current;
      if (
        el &&
        !isHoveringRef.current &&
        !isPointerDownRef.current &&
        Date.now() > autoPausedUntilRef.current
      ) {
        // ~34px/sec smooth right-to-left drift
        el.scrollLeft += (dt / 1000) * 34;
        handleScrollSync();
      }
      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [autoPlay, categories.length, handleScrollSync]);

  // Desktop mouse drag-to-scroll (touch screens use native browser inertia)
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    isPointerDownRef.current = true;
    didDragRef.current = false;
    dragStartXRef.current = e.clientX;
    dragStartScrollRef.current = el.scrollLeft;
    setIsDragging(true);
    pauseAutoBriefly(3500);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPointerDownRef.current) return;
    const el = scrollContainerRef.current;
    if (!el) return;
    const delta = e.clientX - dragStartXRef.current;
    if (Math.abs(delta) > 6) {
      didDragRef.current = true;
    }
    el.scrollLeft = dragStartScrollRef.current - delta;
    handleScrollSync();
  };

  const endMouseDrag = () => {
    if (!isPointerDownRef.current) return;
    isPointerDownRef.current = false;
    setIsDragging(false);
    pauseAutoBriefly(2600);
    setTimeout(() => {
      didDragRef.current = false;
    }, 80);
  };

  const stepCarousel = (direction: -1 | 1) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    pauseAutoBriefly(3800);
    const step = Math.min(340, Math.max(250, el.clientWidth * 0.68));
    el.scrollBy({
      left: direction * step,
      behavior: 'smooth',
    });
  };

  const jumpToCategoryIndex = (idx: number) => {
    const el = scrollContainerRef.current;
    if (!el || categories.length === 0) return;
    pauseAutoBriefly(3800);
    const singleSetWidth = el.scrollWidth / 3;
    const approxCardWidth = singleSetWidth / categories.length;
    el.scrollTo({
      left: singleSetWidth + idx * approxCardWidth,
      behavior: 'smooth',
    });
    setActiveIndex(idx);
  };

  if (categories.length === 0) return null;

  return (
    <section aria-label="Organic Categories" className="mt-2.5 select-none">
      {/* Header Row with OfferTopUp Accent Bar, Fading Divider, Arrow Controls & Auto-Glide Toggle */}
      <div className="mb-3 flex items-center justify-between gap-2.5">
        <div className="ku-section-heading flex-1 min-w-0">
          <h2 className="text-sm sm:text-lg font-extrabold tracking-tight text-[#081149] dark:text-[#E8EDF8] truncate">
            অর্গানিক ক্যাটাগরি{' '}
            <span className="text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
              · Organic Categories
            </span>
          </h2>
          <span className="ku-section-divider hidden sm:block" aria-hidden="true" />
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => stepCarousel(-1)}
              aria-label="বামে স্ক্রল করুন"
              title="বামে দেখুন"
              className="grid h-7 w-7 sm:h-8 sm:w-8 place-items-center rounded-full border border-[var(--ku-border)] bg-white dark:bg-[#111923] text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] shadow-xs hover:border-[var(--ku-primary)]/45 hover:bg-[var(--ku-primary-soft)] dark:hover:bg-slate-800 active:scale-95 transition"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => stepCarousel(1)}
              aria-label="ডানে স্ক্রল করুন"
              title="ডানে দেখুন"
              className="grid h-7 w-7 sm:h-8 sm:w-8 place-items-center rounded-full border border-[var(--ku-border)] bg-white dark:bg-[#111923] text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] shadow-xs hover:border-[var(--ku-primary)]/45 hover:bg-[var(--ku-primary-soft)] dark:hover:bg-slate-800 active:scale-95 transition"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setAutoPlay((v) => !v)}
              aria-label={autoPlay ? 'Auto slide pause' : 'Auto slide play'}
              title={autoPlay ? 'অটো স্ক্রল থামান' : 'অটো স্ক্রল চালু করুন'}
              className="hidden sm:grid h-8 w-8 place-items-center rounded-full border border-[var(--ku-border)] bg-white dark:bg-[#111923] text-[#50607A] dark:text-[#8A9BB5] hover:text-[var(--ku-primary)] hover:border-[var(--ku-primary)]/40 transition"
            >
              {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
          </div>

          <button
            type="button"
            onClick={onViewAll}
            className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--ku-border)] bg-white dark:bg-[#111923] px-2.5 py-1 text-xs font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:border-[var(--ku-primary)]/45 transition whitespace-nowrap"
          >
            সব ক্যাটাগরি
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Hand-Swipeable + Mouse-Draggable Infinite Horizontal Track */}
      <div
        className="ku-category-scroll-shell relative"
        onMouseEnter={() => {
          isHoveringRef.current = true;
        }}
        onMouseLeave={() => {
          isHoveringRef.current = false;
          endMouseDrag();
        }}
      >
        <div
          ref={scrollContainerRef}
          onScroll={handleScrollSync}
          onTouchStart={() => pauseAutoBriefly(3800)}
          onTouchMove={() => pauseAutoBriefly(3800)}
          onTouchEnd={() => pauseAutoBriefly(2600)}
          onWheel={() => pauseAutoBriefly(2800)}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={endMouseDrag}
          className={`ku-category-scroll-track no-scrollbar ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {loopedCategories.map((cat, idx) => {
            const itemCount = categoryCounts[cat.id] || 0;
            const isSelected = selectedCategoryId === cat.id;
            return (
              <button
                key={`${cat.id}-${idx}`}
                type="button"
                onClick={() => {
                  if (didDragRef.current) return;
                  onSelectCategory(cat.id);
                }}
                aria-label={`${cat.bengaliName || cat.name} — ${cat.name}`}
                className={`ku-offer-cat-card group relative flex shrink-0 items-center gap-3.5 sm:gap-4 px-3.5 py-3 sm:px-4 sm:py-3.5 text-left min-w-[258px] sm:min-w-[296px] ${
                  isSelected
                    ? 'ring-2 ring-[var(--ku-primary)] border-[var(--ku-primary)]'
                    : ''
                }`}
              >
                <div className="ku-offer-cat-thumb-frame">
                  <div className="h-16 w-16 sm:h-[70px] sm:w-[70px] rounded-[13px] overflow-hidden bg-[var(--ku-primary-50)] dark:bg-slate-800">
                    <ResilientImage
                      src={cat.image}
                      alt={cat.name}
                      priority
                      className="h-full w-full object-cover object-center contrast-[1.03] saturate-[1.04] pointer-events-none select-none transition-transform duration-300 ease-out group-hover:scale-105"
                    />
                  </div>
                </div>

                <div className="min-w-0 flex-1 pr-5">
                  <p
                    className="text-sm sm:text-[15px] font-black tracking-tight text-[#081149] dark:text-[#E8EDF8] truncate group-hover:text-[var(--ku-primary)] dark:group-hover:text-[var(--ku-primary-light)]"
                    style={cat.textColor ? { color: cat.textColor } : undefined}
                  >
                    {cat.bengaliName || cat.name}
                  </p>
                  <p className="text-[11px] font-semibold text-[#50607A] dark:text-[#8A9BB5] truncate mt-0.5">
                    {cat.name}
                  </p>
                  <div className="mt-1.5 ku-offer-cat-pill">
                    <Zap className="h-3.5 w-3.5 fill-amber-400 text-amber-500 shrink-0" />
                    <span className="text-[11px] sm:text-xs font-extrabold tabular-nums">
                      {itemCount > 0 ? `${itemCount}+ খাঁটি পণ্য` : 'সরাসরি খামার থেকে'}
                    </span>
                  </div>
                </div>

                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 grid h-6 w-6 place-items-center rounded-full bg-white/80 dark:bg-slate-900/70 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Progress Dots & Swipe Hint */}
      <div className="mt-1 flex items-center justify-between gap-3 px-0.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {categories.map((cat, idx) => {
            const active = activeIndex === idx;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => jumpToCategoryIndex(idx)}
                aria-label={`${cat.bengaliName || cat.name} দেখুন`}
                className={`h-1.5 rounded-full transition-all ${
                  active
                    ? 'w-5 bg-[var(--ku-primary)]'
                    : 'w-1.5 bg-[rgb(var(--ku-primary-rgb)/0.22)] hover:bg-[rgb(var(--ku-primary-rgb)/0.5)]'
                }`}
              />
            );
          })}
        </div>
        <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 whitespace-nowrap">
          ডানে-বামে সোয়াইপ করে বাছাই করুন
        </span>
      </div>
    </section>
  );
};
