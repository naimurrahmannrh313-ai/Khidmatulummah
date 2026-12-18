import React, { useEffect, useState } from 'react';
import { Check, Clock, Copy, ShoppingBag, Ticket, Truck, X } from 'lucide-react';
import { filterVisibleCoupons, type VoucherViewerContext } from '../lib/userRanks.ts';
import {
  collectVoucherCode,
  formatVoucherDateRange,
  readCollectedVoucherCodes,
  subscribeCollectedVouchers,
} from '../lib/voucherStorage.ts';
import type { Coupon } from '../types.ts';

interface VoucherTicketCardProps {
  coupon: Coupon;
  collected: boolean;
  isApplied?: boolean;
  notchBgClass?: string;
  compact?: boolean;
  onCollect: (coupon: Coupon) => void;
  onShowTerms: (coupon: Coupon) => void;
}

export const VoucherTicketCard: React.FC<VoucherTicketCardProps> = ({
  coupon,
  collected,
  isApplied = false,
  notchBgClass = 'bg-[var(--ku-bg)] dark:bg-[#0B1117]',
  compact = false,
  onCollect,
  onShowTerms,
}) => {
  const isDelivery = coupon.campaignType === 'free_delivery';
  const headline =
    coupon.title?.trim() ||
    coupon.description?.trim() ||
    (isDelivery ? `${coupon.code} Shipping Offer` : `${coupon.code} Store Voucher`);
  const dateLabel = formatVoucherDateRange(coupon.startsAt, coupon.expiresAt);
  const showMaxDiscount =
    coupon.type === 'percentage' && Number(coupon.maxDiscount || 0) > 0;

  return (
    <article
      className={`relative shrink-0 overflow-hidden rounded-[16px] border-[1.5px] bg-white dark:bg-[#111923] shadow-[0_6px_22px_rgba(15,23,42,0.05)] transition-transform duration-200 hover:-translate-y-0.5 ${
        compact ? 'w-[295px] sm:w-[320px]' : 'w-[325px] sm:w-[358px]'
      }`}
      style={{
        borderColor: 'color-mix(in srgb, var(--ku-primary, #16a34a) 68%, transparent)',
      }}
    >
      {/* Top Info Area */}
      <div className="px-4 pt-3.5 pb-3 flex items-start gap-3">
        {/* Left Square Icon Tile */}
        {isDelivery ? (
          <div
            className="h-12 w-12 rounded-xl flex items-center justify-center shrink-0 border"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--ku-primary, #16a34a) 7%, #ffffff)',
              borderColor: 'color-mix(in srgb, var(--ku-primary, #16a34a) 16%, transparent)',
              color: 'var(--ku-primary, #16a34a)',
            }}
          >
            <Truck className="h-6 w-6 stroke-[2]" />
          </div>
        ) : (
          <div
            className="h-12 w-12 rounded-xl flex items-center justify-center shrink-0 text-white shadow-xs"
            style={{ background: 'var(--ku-primary, #16a34a)' }}
          >
            <ShoppingBag className="h-6 w-6 stroke-[2.2]" />
          </div>
        )}

        {/* Right Details */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] leading-snug truncate">
              {isDelivery ? (
                <>
                  <span
                    className="font-extrabold mr-1.5"
                    style={{ color: 'var(--ku-primary, #16a34a)' }}
                  >
                    Delivery Discount
                  </span>
                  <span className="font-semibold text-[#475569] dark:text-slate-300">
                    {headline}
                  </span>
                </>
              ) : (
                <span className="font-bold text-[#3b4d6b] dark:text-slate-100">
                  {headline}
                </span>
              )}
            </p>
            <button
              type="button"
              onClick={() => onShowTerms(coupon)}
              className="shrink-0 rounded px-2 py-0.5 text-[10px] font-bold tracking-wide transition hover:opacity-80"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--ku-primary, #16a34a) 10%, #ffffff)',
                color: 'var(--ku-primary, #16a34a)',
              }}
            >
              T&amp;C
            </button>
          </div>

          {/* Value Headline */}
          <div className="mt-1 flex items-baseline tabular-nums">
            <span
              className="text-[27px] leading-none font-extrabold tracking-tight"
              style={{ color: 'var(--ku-primary, #16a34a)' }}
            >
              {coupon.type === 'percentage' ? coupon.value : `৳${coupon.value}`}
            </span>
            <span
              className="text-sm font-semibold ml-1"
              style={{ color: 'var(--ku-primary, #16a34a)' }}
            >
              {coupon.type === 'percentage' ? '% off' : 'off'}
            </span>
          </div>

          {/* Min Spend + Max Discount */}
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-medium text-[#4f5f7a] dark:text-slate-400 tabular-nums">
            <span>Min. Spend ৳{Number(coupon.minOrder || 0).toLocaleString()}</span>
            {showMaxDiscount && (
              <span>Max. Discount ৳{Number(coupon.maxDiscount).toLocaleString()}</span>
            )}
          </div>
        </div>
      </div>

      {/* Perforated Divider with Left/Right Semicircular Ticket Cutouts */}
      <div className="relative flex items-center py-1">
        <span
          aria-hidden="true"
          className={`absolute -left-2.5 h-5 w-5 rounded-full border-[1.5px] z-10 ${notchBgClass}`}
          style={{
            borderColor: 'color-mix(in srgb, var(--ku-primary, #16a34a) 68%, transparent)',
          }}
        />
        <div
          className="w-full mx-3 border-t-[1.5px] border-dashed"
          style={{
            borderColor: 'color-mix(in srgb, var(--ku-primary, #16a34a) 55%, transparent)',
          }}
        />
        <span
          aria-hidden="true"
          className={`absolute -right-2.5 h-5 w-5 rounded-full border-[1.5px] z-10 ${notchBgClass}`}
          style={{
            borderColor: 'color-mix(in srgb, var(--ku-primary, #16a34a) 68%, transparent)',
          }}
        />
      </div>

      {/* Bottom Validity Date + Collect CTA */}
      <div className="px-4 pt-2 pb-3 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#4f5f7a] dark:text-slate-300 tabular-nums min-w-0 truncate">
          <Clock
            className="h-4 w-4 shrink-0"
            style={{ color: 'var(--ku-primary, #16a34a)' }}
          />
          <span className="truncate">{dateLabel}</span>
        </div>

        <button
          type="button"
          onClick={() => onCollect(coupon)}
          className={`shrink-0 rounded-lg px-4 py-1.5 text-xs sm:text-[13px] font-bold transition shadow-xs ${
            collected
              ? 'border bg-[var(--ku-primary-soft)] dark:bg-white/10 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]'
              : 'text-white hover:opacity-95 active:scale-[0.98]'
          }`}
          style={
            collected
              ? {
                  borderColor: 'color-mix(in srgb, var(--ku-primary, #16a34a) 45%, transparent)',
                }
              : {
                  backgroundColor: 'var(--ku-primary, #16a34a)',
                }
          }
        >
          {isApplied ? (
            <span className="inline-flex items-center gap-1">
              <Check className="h-3.5 w-3.5" /> Applied
            </span>
          ) : collected ? (
            <span className="inline-flex items-center gap-1">
              <Check className="h-3.5 w-3.5" /> Collected
            </span>
          ) : (
            'Collect'
          )}
        </button>
      </div>
    </article>
  );
};

interface VoucherStripProps {
  coupons: Coupon[];
  appliedCoupon?: Coupon | null;
  viewer?: VoucherViewerContext | null;
  title?: string;
  subtitle?: string;
  compact?: boolean;
  notchBgClass?: string;
  onApplyVoucher?: (coupon: Coupon) => void;
  onNavigateCheckout?: () => void;
}

export const VoucherStrip: React.FC<VoucherStripProps> = ({
  coupons,
  appliedCoupon = null,
  viewer = null,
  title = 'স্টোর ভাউচার ও ডেলিভারি ডিসকাউন্ট',
  subtitle = 'এক ক্লিকে Collect করে চেকআউটে অটো ডিসকাউন্ট পান',
  compact = false,
  notchBgClass = 'bg-[var(--ku-bg)] dark:bg-[#0B1117]',
  onApplyVoucher,
  onNavigateCheckout,
}) => {
  const [collectedCodes, setCollectedCodes] = useState<string[]>(() =>
    readCollectedVoucherCodes()
  );
  const [termsCoupon, setTermsCoupon] = useState<Coupon | null>(null);
  const [copiedCode, setCopiedCode] = useState('');

  useEffect(() => {
    return subscribeCollectedVouchers(setCollectedCodes);
  }, []);

  const visibleVouchers = filterVisibleCoupons(coupons, viewer, true);

  if (visibleVouchers.length === 0) return null;

  const handleCollectClick = (coupon: Coupon) => {
    const next = collectVoucherCode(coupon.code);
    setCollectedCodes(next);
    onApplyVoucher?.(coupon);
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(''), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <>
      <section className={compact ? 'space-y-2.5' : 'mt-8 space-y-3'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2
              className={`font-black tracking-tight text-[#081149] dark:text-[#E8EDF8] flex items-center gap-2 ${
                compact ? 'text-sm sm:text-base' : 'ku-section-heading text-lg sm:text-xl'
              }`}
            >
              {compact && (
                <Ticket
                  className="h-4 w-4 shrink-0"
                  style={{ color: 'var(--ku-primary, #16a34a)' }}
                />
              )}
              <span className="truncate">{title}</span>
            </h2>
            {!compact && subtitle && (
              <p className="text-xs text-[var(--ku-muted)] mt-0.5">{subtitle}</p>
            )}
          </div>
          {collectedCodes.length > 0 && onNavigateCheckout && (
            <button
              type="button"
              onClick={onNavigateCheckout}
              className="text-xs font-bold hover:underline whitespace-nowrap"
              style={{ color: 'var(--ku-primary, #16a34a)' }}
            >
              {collectedCodes.length} Collected · Use at Checkout →
            </button>
          )}
        </div>

        <div className="flex gap-3 overflow-x-auto pb-2 pt-0.5 no-scrollbar snap-x">
          {visibleVouchers.map((coupon) => {
            const codeUpper = coupon.code.toUpperCase();
            const isCollected = collectedCodes.includes(codeUpper);
            const isApplied = appliedCoupon?.code.toUpperCase() === codeUpper;
            return (
              <div key={coupon.id} className="snap-start">
                <VoucherTicketCard
                  coupon={coupon}
                  collected={isCollected}
                  isApplied={isApplied}
                  notchBgClass={notchBgClass}
                  compact={compact}
                  onCollect={handleCollectClick}
                  onShowTerms={setTermsCoupon}
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* Voucher Terms & Conditions Modal */}
      {termsCoupon && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setTermsCoupon(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111923] border border-slate-200 dark:border-slate-700 p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <span
                  className="inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase mb-1"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--ku-primary, #16a34a) 12%, #ffffff)',
                    color: 'var(--ku-primary, #16a34a)',
                  }}
                >
                  {termsCoupon.campaignType === 'free_delivery'
                    ? 'Delivery Discount'
                    : 'Store Voucher'}
                </span>
                <h3 className="text-base font-black text-[#081149] dark:text-white">
                  {termsCoupon.title || termsCoupon.code}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTermsCoupon(null)}
                aria-label="Close Terms & Conditions"
                className="h-8 w-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3 flex items-center justify-between gap-2">
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                  Voucher Code
                </span>
                <span className="font-mono text-sm font-black text-[#081149] dark:text-white">
                  {termsCoupon.code}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCode(termsCoupon.code)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100"
              >
                {copiedCode === termsCoupon.code ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>

            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <p className="font-semibold text-[#081149] dark:text-white">
                {termsCoupon.type === 'percentage'
                  ? `${termsCoupon.value}% Off`
                  : `৳${termsCoupon.value} Off`}{' '}
                · Min. Spend ৳{Number(termsCoupon.minOrder || 0).toLocaleString()}
                {termsCoupon.type === 'percentage' && Number(termsCoupon.maxDiscount || 0) > 0
                  ? ` · Max. Discount ৳${Number(termsCoupon.maxDiscount).toLocaleString()}`
                  : ''}
              </p>
              <p>
                {termsCoupon.terms ||
                  termsCoupon.description ||
                  'Applicable on eligible organic products across 64 districts during the validity window.'}
              </p>
              <p className="text-[11px] text-slate-400 font-mono">
                Validity: {formatVoucherDateRange(termsCoupon.startsAt, termsCoupon.expiresAt)}
              </p>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  handleCollectClick(termsCoupon);
                  setTermsCoupon(null);
                }}
                className="flex-1 py-2.5 rounded-xl text-white text-xs font-bold hover:opacity-95"
                style={{ backgroundColor: 'var(--ku-primary, #16a34a)' }}
              >
                {collectedCodes.includes(termsCoupon.code.toUpperCase())
                  ? 'Collected & Applied'
                  : 'Collect Voucher'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
