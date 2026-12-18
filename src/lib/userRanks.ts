import type { Coupon, RankName, VoucherAudienceType } from '../types.ts';

export interface OfferRankTier {
  level: number;
  name: RankName;
  min: number;
  max: number;
  rangeLabel: string;
  gradient: string;
  badgeBg: string;
}

export const OFFER_RANK_TIERS: OfferRankTier[] = [
  {
    level: 1,
    name: 'Bronze',
    min: 0,
    max: 100,
    rangeLabel: '0 - 100 Tk',
    gradient: 'linear-gradient(145deg, #6E4427 0%, #8C562C 52%, #B57B45 100%)',
    badgeBg: 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]/40',
  },
  {
    level: 2,
    name: 'Silver',
    min: 101,
    max: 1000,
    rangeLabel: '101 - 1,000 Tk',
    gradient: 'linear-gradient(145deg, #334155 0%, #475569 52%, #94A3B8 100%)',
    badgeBg: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  {
    level: 3,
    name: 'Gold',
    min: 1001,
    max: 5000,
    rangeLabel: '1,001 - 5,000 Tk',
    gradient: 'linear-gradient(145deg, #854D0E 0%, #B45309 52%, #EAB308 100%)',
    badgeBg: 'bg-amber-100 text-amber-800 border-amber-300',
  },
  {
    level: 4,
    name: 'Platinum',
    min: 5001,
    max: 10000,
    rangeLabel: '5,001 - 10,000 Tk',
    gradient: 'linear-gradient(145deg, #0F172A 0%, #1D4ED8 52%, #38BDF8 100%)',
    badgeBg: 'bg-sky-100 text-sky-800 border-sky-300',
  },
  {
    level: 5,
    name: 'Diamond',
    min: 10001,
    max: 25000,
    rangeLabel: '10,001 - 25,000 Tk',
    gradient: 'linear-gradient(145deg, #3B0764 0%, #6D28D9 52%, #A855F7 100%)',
    badgeBg: 'bg-purple-100 text-purple-800 border-purple-300',
  },
  {
    level: 6,
    name: 'Heroic',
    min: 25001,
    max: 50000,
    rangeLabel: '25,001 - 50,000 Tk',
    gradient: 'linear-gradient(145deg, #7F1D1D 0%, #DC2626 55%, #F97316 100%)',
    badgeBg: 'bg-rose-100 text-rose-800 border-rose-300',
  },
  {
    level: 7,
    name: 'Master',
    min: 50001,
    max: 100000,
    rangeLabel: '50,001 - 100,000 Tk',
    gradient: 'linear-gradient(145deg, #7C2D12 0%, #EA580C 52%, #FACC15 100%)',
    badgeBg: 'bg-orange-100 text-orange-800 border-orange-300',
  },
  {
    level: 8,
    name: 'Grand Master',
    min: 100001,
    max: Infinity,
    rangeLabel: '100,000+ Tk',
    gradient: 'linear-gradient(145deg, #064E3B 0%, #16A34A 52%, #F59E0B 100%)',
    badgeBg: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  },
];

export const ALL_RANK_NAMES: RankName[] = OFFER_RANK_TIERS.map((t) => t.name);

export function computeCustomerRank(totalSpend: number, manualRank?: string): OfferRankTier {
  if (manualRank) {
    const matchedManual = OFFER_RANK_TIERS.find(
      (r) => r.name.toLowerCase() === manualRank.trim().toLowerCase()
    );
    if (matchedManual) return matchedManual;
  }
  const spend = Math.max(0, Number(totalSpend) || 0);
  return [...OFFER_RANK_TIERS].reverse().find((r) => spend >= r.min) || OFFER_RANK_TIERS[0];
}

export interface VoucherViewerContext {
  isSignedIn: boolean;
  orderCount: number;
  userRank?: string;
}

export function normalizeVoucherAudience(coupon: Pick<Coupon, 'audienceType'>): VoucherAudienceType {
  const mode = coupon.audienceType;
  if (mode === 'new_users' || mode === 'ranks' || mode === 'all' || mode === 'hidden') {
    return mode;
  }
  return 'hidden';
}

export function isCouponVisibleToUser(
  coupon: Coupon,
  viewer?: VoucherViewerContext | null
): boolean {
  if (!coupon.active) return false;
  const audience = normalizeVoucherAudience(coupon);

  if (audience === 'hidden') {
    return false;
  }
  if (audience === 'all') {
    return true;
  }
  if (!viewer?.isSignedIn) {
    return false;
  }
  if (audience === 'new_users') {
    return (viewer.orderCount ?? 0) === 0;
  }
  if (audience === 'ranks') {
    const allowedRanks = (coupon.targetRanks || []).map((r) => r.trim().toLowerCase());
    if (allowedRanks.length === 0) return false;
    const activeRank = (viewer.userRank || '').trim().toLowerCase();
    return Boolean(activeRank && allowedRanks.includes(activeRank));
  }
  return false;
}

export function filterVisibleCoupons(
  coupons: Coupon[],
  viewer?: VoucherViewerContext | null,
  collectibleOnly = true
): Coupon[] {
  return coupons.filter(
    (c) =>
      (!collectibleOnly || c.collectible !== false) &&
      isCouponVisibleToUser(c, viewer)
  );
}

export function getVoucherAudienceSummary(
  coupon: Pick<Coupon, 'audienceType' | 'targetRanks'>
): string {
  const audience = normalizeVoucherAudience(coupon);
  if (audience === 'hidden') return 'Hidden (হাইড - কাউকে শো করবে না)';
  if (audience === 'new_users') return 'New Users Only (শুধু নতুন ইউজার)';
  if (audience === 'ranks') {
    const list = coupon.targetRanks?.length ? coupon.targetRanks.join(', ') : 'None Selected';
    return `Ranks: ${list}`;
  }
  return 'All Shoppers (সবার জন্য)';
}
