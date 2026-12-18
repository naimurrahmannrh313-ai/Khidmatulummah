import { isCouponVisibleToUser, type VoucherViewerContext } from './userRanks.ts';
import type { Coupon } from '../types.ts';

const COLLECTED_VOUCHERS_KEY = 'ku_collected_vouchers_v1';
const VOUCHER_EVENT = 'ku-collected-vouchers-change';

export function readCollectedVoucherCodes(): string[] {
  try {
    const raw = localStorage.getItem(COLLECTED_VOUCHERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => String(item || '').trim().toUpperCase())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function writeCollectedVoucherCodes(codes: string[]): void {
  const unique = Array.from(
    new Set(codes.map((c) => c.trim().toUpperCase()).filter(Boolean))
  );
  try {
    localStorage.setItem(COLLECTED_VOUCHERS_KEY, JSON.stringify(unique));
    window.dispatchEvent(new CustomEvent(VOUCHER_EVENT, { detail: unique }));
  } catch {
    // Ignore storage quota errors
  }
}

export function collectVoucherCode(code: string): string[] {
  const clean = code.trim().toUpperCase();
  if (!clean) return readCollectedVoucherCodes();
  const current = readCollectedVoucherCodes();
  if (!current.includes(clean)) {
    const next = [...current, clean];
    writeCollectedVoucherCodes(next);
    return next;
  }
  return current;
}

export function subscribeCollectedVouchers(cb: (codes: string[]) => void): () => void {
  const handler = () => cb(readCollectedVoucherCodes());
  window.addEventListener(VOUCHER_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(VOUCHER_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

export function formatVoucherDateDMY(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return trimmed;
}

export function formatVoucherDateRange(startsAt?: string, expiresAt?: string): string {
  const start = formatVoucherDateDMY(startsAt);
  const end = formatVoucherDateDMY(expiresAt);
  if (start && end) return `${start}–${end}`;
  if (end) return `Valid till ${end}`;
  if (start) return `From ${start}`;
  return 'Limited Time Offer';
}

export function computeCouponDiscountAmount(
  coupon: Coupon | null | undefined,
  subtotal: number,
  deliveryCharge = 0
): { productDiscount: number; deliveryDiscount: number; totalDiscount: number } {
  if (!coupon || !coupon.active) {
    return { productDiscount: 0, deliveryDiscount: 0, totalDiscount: 0 };
  }
  if (subtotal < (coupon.minOrder || 0)) {
    return { productDiscount: 0, deliveryDiscount: 0, totalDiscount: 0 };
  }

  const isDelivery = coupon.campaignType === 'free_delivery';
  if (isDelivery) {
    const rawDelDiscount =
      coupon.type === 'percentage'
        ? Math.round((deliveryCharge * coupon.value) / 100)
        : coupon.value;
    const cappedDelDiscount = Math.min(
      deliveryCharge > 0 ? deliveryCharge : rawDelDiscount,
      rawDelDiscount,
      coupon.maxDiscount && coupon.maxDiscount > 0 ? coupon.maxDiscount : Infinity
    );
    return {
      productDiscount: 0,
      deliveryDiscount: Math.max(0, cappedDelDiscount),
      totalDiscount: Math.max(0, cappedDelDiscount),
    };
  }

  const rawProdDiscount =
    coupon.type === 'percentage'
      ? Math.round((subtotal * coupon.value) / 100)
      : coupon.value;
  const cappedProdDiscount = Math.min(
    subtotal,
    rawProdDiscount,
    coupon.maxDiscount && coupon.maxDiscount > 0 ? coupon.maxDiscount : Infinity
  );
  return {
    productDiscount: Math.max(0, cappedProdDiscount),
    deliveryDiscount: 0,
    totalDiscount: Math.max(0, cappedProdDiscount),
  };
}

export function getBestProductPromoEstimate(
  coupons: Coupon[],
  unitPrice: number,
  viewer?: VoucherViewerContext | null
): { coupon: Coupon; savings: number } | null {
  if (!coupons.length || unitPrice <= 0) return null;
  let best: { coupon: Coupon; savings: number } | null = null;
  for (const c of coupons) {
    if (!isCouponVisibleToUser(c, viewer)) continue;
    if (c.campaignType === 'free_delivery') continue;
    if (unitPrice < (c.minOrder || 0)) continue;
    const { productDiscount } = computeCouponDiscountAmount(c, unitPrice, 0);
    if (productDiscount > 0 && (!best || productDiscount > best.savings)) {
      best = { coupon: c, savings: productDiscount };
    }
  }
  return best;
}
