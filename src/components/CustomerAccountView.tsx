import React, { useEffect, useState } from 'react';
import {
  Award,
  Calendar,
  CalendarClock,
  Check,
  ChevronRight,
  ClipboardList,
  DollarSign,
  Download,
  FileText,
  Globe,
  Headphones,
  Heart,
  HelpCircle,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Moon,
  Package,
  Phone,
  QrCode,
  RefreshCcw,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  Sun,
  Tag,
  Truck,
  User as UserIcon,
  UserPlus,
  Wallet,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  type DocumentSnapshot,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { BANGLADESH_DISTRICTS } from '../data/bangladeshLocations.ts';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { db } from '../lib/firebase.ts';
import {
  createRefundRequest,
  fetchCustomerOrdersPage,
  updateCustomerProfileFields,
  updateSubscriptionStatus,
} from '../lib/firestoreStore.ts';
import {
  getOrderStatusLabelBn,
  getStatusPillClasses,
  resolveOrderStatusTone,
} from '../lib/statusTokens.ts';
import type {
  Coupon,
  CustomerAddress,
  CustomerProfile,
  Order,
  Product,
  ProductVariant,
  RefundRequest,
  Subscription,
} from '../types.ts';
import { OrderLiveRouteMapSvg } from './OrganicAnalyticsWidgets.tsx';
import { ProductCard } from './ProductCard.tsx';
import { ResilientImage } from './ResilientImage.tsx';

interface CustomerAccountViewProps {
  user: User | null;
  profile: CustomerProfile | null;
  isAdmin: boolean;
  canAccessMerchant?: boolean;
  isDarkMode?: boolean;
  products: Product[];
  coupons: Coupon[];
  wishlist: string[];
  cartCount?: number;
  whatsappNumber?: string;
  onSignIn: () => void;
  onRegister?: () => void;
  onSignOut: () => void;
  onToggleDarkMode?: () => void;
  onOpenAdmin: () => void;
  onOpenMerchant?: () => void;
  onOpenCart?: () => void;
  onOpenTrace?: () => void;
  onOpenTrack?: () => void;
  onOpenHelp?: () => void;
  onToggleWishlist: (id: string) => void;
  onSelectProduct: (p: Product) => void;
  onAddToCart: (p: Product, v: ProductVariant, q: number) => void;
  onBuyNow: (p: Product, v: ProductVariant) => void;
  onTrackOrder: (orderCode: string) => void;
  onRefreshProfile: () => void;
}

const OFFER_RANK_TIERS = [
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
    gradient: 'linear-gradient(145deg, #422006 0%, #A16207 48%, #FDE047 100%)',
    badgeBg: 'bg-yellow-100 text-yellow-900 border-yellow-400',
  },
];

function computeSupportPin(uid: string): string {
  let hash = 2166136;
  for (let i = 0; i < uid.length; i += 1) {
    hash = Math.abs((hash * 33) ^ uid.charCodeAt(i)) % 9000000;
  }
  return String(1000000 + hash).slice(0, 7);
}

const ProfileAvatarIllustration: React.FC<{
  sizeClass?: string;
  showVerifiedDot?: boolean;
}> = ({ sizeClass = 'h-16 w-16 sm:h-20 sm:w-20', showVerifiedDot = false }) => (
  <div
    className={`${sizeClass} relative rounded-full p-1 border-2 border-[rgb(var(--ku-primary-rgb)/0.28)] bg-white dark:bg-slate-900 shadow-sm shrink-0`}
  >
    <div
      className="w-full h-full rounded-full overflow-hidden flex items-center justify-center"
      style={{
        background:
          'linear-gradient(145deg, var(--ku-primary-soft, #f4f1fb) 0%, rgb(var(--ku-primary-rgb) / 0.18) 100%)',
      }}
    >
      <svg
        viewBox="0 0 80 80"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
        aria-hidden="true"
      >
        <circle cx="40" cy="40" r="38" fill="currentColor" className="text-[rgb(var(--ku-primary-rgb)/0.08)]" />
        {/* Hair / Hijab / Friendly Rounded Silhouette */}
        <path
          d="M21 38C21 25.5 29.5 17 40 17C50.5 17 59 25.5 59 38V50C59 53 56.5 55 53.5 55H26.5C23.5 55 21 53 21 50V38Z"
          style={{ fill: 'var(--ku-primary, #663cbc)' }}
          opacity="0.92"
        />
        {/* Shoulders / Outfit */}
        <path
          d="M14 75C16.8 61.5 27.2 54 40 54C52.8 54 63.2 61.5 66 75H14Z"
          style={{ fill: 'var(--ku-primary-dark, #4b2c8b)' }}
        />
        {/* Scarf / Collar Highlight */}
        <path
          d="M28 54.5C31.5 59 35.6 61.5 40 61.5C44.4 61.5 48.5 59 52 54.5C48.4 53.3 44.3 52.8 40 52.8C35.7 52.8 31.6 53.3 28 54.5Z"
          fill="#FFFFFF"
          opacity="0.92"
        />
        {/* Face */}
        <circle cx="40" cy="36.5" r="13.5" fill="#FDE2CC" />
        {/* Rosy Cheeks */}
        <circle cx="32.5" cy="39.5" r="2.2" fill="#F59E9E" opacity="0.55" />
        <circle cx="47.5" cy="39.5" r="2.2" fill="#F59E9E" opacity="0.55" />
        {/* Eyes */}
        <circle cx="35.3" cy="35.5" r="1.7" fill="#1E293B" />
        <circle cx="44.7" cy="35.5" r="1.7" fill="#1E293B" />
        <circle cx="35.8" cy="34.9" r="0.55" fill="#FFFFFF" />
        <circle cx="45.2" cy="34.9" r="0.55" fill="#FFFFFF" />
        {/* Warm Smile */}
        <path
          d="M36 41.2C37.1 42.8 38.5 43.5 40 43.5C41.5 43.5 42.9 42.8 44 41.2"
          stroke="#9A3412"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        {/* Top Organic Leaf / Accent Pin */}
        <path
          d="M27 25.5C32 22 48 22 53 25.5"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.55"
        />
      </svg>
    </div>
    {showVerifiedDot ? (
      <span
        aria-hidden="true"
        className="absolute bottom-0 right-0 h-4 w-4 rounded-full bg-[#10B981] border-2 border-white dark:border-slate-900 shadow-xs"
      />
    ) : (
      <span
        className="absolute -bottom-0.5 -right-0.5 grid h-6 w-6 place-items-center rounded-full border-2 border-white dark:border-slate-900 text-white shadow-xs"
        style={{ background: 'var(--ku-gradient-primary)' }}
      >
        <ShieldCheck className="h-3.5 w-3.5" />
      </span>
    )}
  </div>
);

export const CustomerAccountView: React.FC<CustomerAccountViewProps> = ({
  user,
  profile,
  isAdmin,
  canAccessMerchant = false,
  isDarkMode = false,
  products,
  coupons,
  wishlist,
  cartCount = 0,
  whatsappNumber = '8801918335661',
  onSignIn,
  onRegister,
  onSignOut,
  onToggleDarkMode,
  onOpenAdmin,
  onOpenMerchant,
  onOpenCart,
  onOpenTrace,
  onOpenTrack,
  onOpenHelp,
  onToggleWishlist,
  onSelectProduct,
  onAddToCart,
  onBuyNow,
  onTrackOrder,
  onRefreshProfile,
}) => {
  const [tab, setTab] = useState<'orders' | 'profile' | 'subscriptions' | 'wishlist' | 'rewards'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersCursor, setOrdersCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMoreOrders, setHasMoreOrders] = useState(false);
  const [loadingMoreOrders, setLoadingMoreOrders] = useState(false);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [refunds, setRefunds] = useState<RefundRequest[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const { isInstallable, isInstalled, install } = usePWAInstall();

  // Profile form state
  const [name, setName] = useState(profile?.name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [altPhone, setAltPhone] = useState(profile?.altPhone || '');
  const [saveMsg, setSaveMsg] = useState('');

  // New Address state
  const [newDist, setNewDist] = useState('Dhaka');
  const [newUpazila, setNewUpazila] = useState('');
  const [newAddress, setNewAddress] = useState('');

  // Refund modal state
  const [refundOrder, setRefundOrder] = useState<Order | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [refundMsg, setRefundMsg] = useState('');

  useEffect(() => {
    setName(profile?.name || user?.displayName || '');
    setPhone(profile?.phone || '');
    setAltPhone(profile?.altPhone || '');
  }, [profile, user]);

  const loadAccountData = async () => {
    if (!user) return;
    setLoadingOrders(true);
    try {
      const [ordPage, subSnap, refSnap] = await Promise.all([
        fetchCustomerOrdersPage(user.uid, 25),
        getDocs(
          query(
            collection(db, 'subscriptions'),
            where('userId', '==', user.uid),
            orderBy('createdAt', 'desc'),
            limit(25)
          )
        ),
        getDocs(
          query(
            collection(db, 'refund_requests'),
            where('userId', '==', user.uid),
            orderBy('createdAt', 'desc'),
            limit(25)
          )
        ),
      ]);
      setOrders(ordPage.items);
      setOrdersCursor(ordPage.lastDoc);
      setHasMoreOrders(ordPage.hasMore);
      setSubscriptions(subSnap.docs.map((d) => d.data() as Subscription));
      setRefunds(refSnap.docs.map((d) => d.data() as RefundRequest));
    } catch (err) {
      console.error('Error loading account records:', err);
    } finally {
      setLoadingOrders(false);
    }
  };

  const loadMoreCustomerOrders = async () => {
    if (!user || !ordersCursor || loadingMoreOrders) return;
    setLoadingMoreOrders(true);
    try {
      const nextPage = await fetchCustomerOrdersPage(user.uid, 25, ordersCursor);
      setOrders((prev) => {
        const seen = new Set(prev.map((o) => o.id));
        return [...prev, ...nextPage.items.filter((o) => !seen.has(o.id))];
      });
      setOrdersCursor(nextPage.lastDoc);
      setHasMoreOrders(nextPage.hasMore);
    } catch (err) {
      console.warn('Load more customer orders failed:', err);
    } finally {
      setLoadingMoreOrders(false);
    }
  };

  useEffect(() => {
    void loadAccountData();
  }, [user]);

  const wishlistedProducts = products.filter((p) => wishlist.includes(p.id));
  const activeCouponsCount = coupons.filter((c) => c.active).length;

  const handleMenuAction = (action: () => void) => {
    action();
  };

  // Structured Account Navigation Menu (works in both Pre-Login Guest & Post-Login Dashboard modes)
  const renderGroupedMenu = () => (
    <div className="space-y-4">
      {/* Top Profile Header Card */}
      <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {user?.photoURL ? (
            <div className="h-12 w-12 rounded-full border-2 border-[rgb(var(--ku-primary-rgb)/0.25)] shrink-0 overflow-hidden bg-[var(--ku-primary-soft)]">
              <img
                src={user.photoURL}
                alt={user.displayName || 'Customer'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <ProfileAvatarIllustration sizeClass="h-12 w-12" />
          )}
          <div className="min-w-0">
            {user ? (
              <>
                <h2 className="text-sm font-display font-bold text-[var(--ku-text)] truncate">
                  {profile?.name || user.displayName || 'Verified Member'}
                </h2>
                <p className="text-[11px] text-[var(--ku-muted)] truncate">{user.email}</p>
                <p className="text-[11px] font-mono font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] mt-0.5">
                  {profile?.group || 'Regular'} · {profile?.loyaltyPoints || 0} pts
                </p>
              </>
            ) : (
              <div>
                <p className="text-xs font-extrabold text-[var(--ku-text)]">গেস্ট প্রোফাইল (Guest)</p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="mt-1 px-3.5 py-1.5 rounded-full text-white text-xs font-bold shadow-xs hover:opacity-95 transition"
                  style={{ background: 'var(--ku-gradient-primary)' }}
                >
                  লগইন / সাইন ইন
                </button>
              </div>
            )}
          </div>
        </div>

        {user && (
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            className="p-2 rounded-xl border border-[var(--ku-border)] text-[var(--ku-muted)] hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50/60 dark:hover:bg-rose-950/30 shrink-0 transition"
            title="Sign Out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Grouped Profile Feature Menu (Matches OfferTopUp /profile structure) */}
      <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl overflow-hidden divide-y divide-[var(--ku-border)]">
        {[
          {
            label: 'আমার অর্ডার ও রি-অর্ডার',
            sub: 'Orders & Status',
            badge: user && orders.length > 0 ? `${orders.length}` : undefined,
            requiresAuth: true,
            icon: Package,
            active: Boolean(user && tab === 'orders'),
            onClick: () => (user ? setTab('orders') : onSignIn()),
          },
          {
            label: 'সাবস্ক্রিপশন বক্স',
            sub: 'Auto Monthly Refill',
            badge: user && subscriptions.length > 0 ? `${subscriptions.length}` : undefined,
            requiresAuth: true,
            icon: CalendarClock,
            active: Boolean(user && tab === 'subscriptions'),
            onClick: () => (user ? setTab('subscriptions') : onSignIn()),
          },
          {
            label: 'অর্ডার ট্র্যাক করুন',
            sub: 'Live Courier Tracking',
            requiresAuth: false,
            icon: Truck,
            onClick: () => (onOpenTrack ? onOpenTrack() : onTrackOrder('')),
          },
          {
            label: 'ব্যাচ QR যাচাই',
            sub: 'Farm Lab Traceability',
            requiresAuth: false,
            icon: QrCode,
            onClick: () => onOpenTrace?.(),
          },
          {
            label: 'ওয়ালেট, কুপন ও পয়েন্ট',
            sub: user ? `৳${(profile?.walletBalance || 0).toLocaleString()} Wallet` : 'Rewards & Promo Codes',
            badge: activeCouponsCount > 0 ? `${activeCouponsCount}` : undefined,
            requiresAuth: true,
            icon: Tag,
            active: Boolean(user && tab === 'rewards'),
            onClick: () => (user ? setTab('rewards') : onSignIn()),
          },
          {
            label: 'পছন্দের পণ্য (Wishlist)',
            sub: 'Saved Organic Favorites',
            badge: wishlistedProducts.length > 0 ? `${wishlistedProducts.length}` : undefined,
            requiresAuth: true,
            icon: Heart,
            active: Boolean(user && tab === 'wishlist'),
            onClick: () => (user ? setTab('wishlist') : onSignIn()),
          },
          {
            label: 'ঠিকানা ও প্রোফাইল সেটিংস',
            sub: 'Delivery Addresses',
            requiresAuth: true,
            icon: Settings,
            active: Boolean(user && tab === 'profile'),
            onClick: () => (user ? setTab('profile') : onSignIn()),
          },
          {
            label: 'শপিং কার্ট',
            sub: 'View Basket',
            badge: cartCount > 0 ? `${cartCount}` : undefined,
            requiresAuth: false,
            icon: ShoppingCart,
            onClick: () => onOpenCart?.(),
          },
          {
            label: 'হেল্প সেন্টার ও নীতিমালা',
            sub: 'Policies & FAQ',
            requiresAuth: false,
            icon: HelpCircle,
            onClick: () => onOpenHelp?.(),
          },
        ].map((item) => {
          const Icon = item.icon;
          const locked = item.requiresAuth && !user;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => handleMenuAction(item.onClick)}
              className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors ${
                item.active ? 'bg-[rgb(var(--ku-primary-rgb)/0.1)]' : 'hover:bg-[var(--ku-surface-alt)]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span
                  className={`grid h-8 w-8 rounded-xl place-items-center shrink-0 ${
                    item.active
                      ? 'bg-[var(--ku-primary)] text-white'
                      : 'bg-[var(--ku-primary-soft)] dark:bg-slate-800 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span
                    className={`block text-xs sm:text-[13px] truncate ${
                      item.active
                        ? 'font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]'
                        : 'font-semibold text-[var(--ku-text)]'
                    }`}
                  >
                    {item.label}
                  </span>
                  <span className="block text-[10px] text-[var(--ku-muted)] truncate">
                    {item.sub}
                  </span>
                </span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                {item.badge && (
                  <span className="rounded-full bg-[var(--ku-primary-soft)] dark:bg-slate-800 px-2 py-0.5 text-[10px] font-mono font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] tabular-nums">
                    {item.badge}
                  </span>
                )}
                {locked ? (
                  <span className="ku-status-pill ku-status-pending !py-0.5 !px-2 !text-[10px]">
                    <Lock className="h-2.5 w-2.5" />
                    লগইন
                  </span>
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--ku-muted)]" />
                )}
              </span>
            </button>
          );
        })}

        <a
          href={`https://wa.me/${whatsappNumber.replace(/[^0-9]/g, '')}`}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--ku-surface-alt)] transition-colors"
        >
          <span className="flex items-center gap-3 min-w-0">
            <span className="grid h-8 w-8 rounded-xl place-items-center shrink-0 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
              <Headphones className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs sm:text-[13px] font-semibold truncate text-[var(--ku-text)]">
                WhatsApp সরাসরি সাপোর্ট
              </span>
              <span className="block text-[10px] text-[var(--ku-muted)] truncate">
                24/7 Order &amp; Customer Help
              </span>
            </span>
          </span>
          <ChevronRight className="h-3.5 w-3.5 text-[var(--ku-muted)] shrink-0" />
        </a>

        {!isInstalled && isInstallable && (
          <button
            type="button"
            onClick={() => void install()}
            className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--ku-surface-alt)] transition-colors"
          >
            <span className="flex items-center gap-3">
              <span className="grid h-8 w-8 rounded-xl place-items-center shrink-0 bg-[var(--ku-primary-soft)] dark:bg-slate-800 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                <Download className="h-4 w-4" />
              </span>
              <span className="text-xs sm:text-[13px] font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                Install Mobile App
              </span>
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-[var(--ku-muted)] shrink-0" />
          </button>
        )}

        {canAccessMerchant && onOpenMerchant && (
          <button
            type="button"
            onClick={onOpenMerchant}
            className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left bg-[rgb(var(--ku-primary-rgb)/0.06)] hover:bg-[rgb(var(--ku-primary-rgb)/0.12)] transition-colors"
          >
            <span className="flex items-center gap-3">
              <Store className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                Merchant Seller Console
              </span>
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] shrink-0" />
          </button>
        )}

        {isAdmin && (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left bg-[rgb(var(--ku-primary-rgb)/0.1)] hover:bg-[rgb(var(--ku-primary-rgb)/0.16)] transition-colors"
          >
            <span className="flex items-center gap-3">
              <Shield className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                Super Admin Console
              </span>
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] shrink-0" />
          </button>
        )}
      </div>

      <div className="ku-surface-alt border border-[var(--ku-border)] rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs text-[var(--ku-muted)]">
        <Globe className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] shrink-0" />
        <span>Bangladesh · BDT (৳) · Pure Organic Store</span>
      </div>
    </div>
  );

  // PRE-LOGIN (/profile Guest View — OfferTopUp-style hero, rank/wallet preview, guest quick actions + unlock prompt)
  if (!user) {
    const activeCouponsList = coupons.filter((c) => c.active);
    const rankTiers = OFFER_RANK_TIERS.slice(0, 4);
    return (
      <div className="max-w-[1280px] w-full mx-auto px-3.5 sm:px-6 py-6 sm:py-9 space-y-6">
        {/* Top OfferTopUp Guest Profile Hero Card with Friendly SVG Character Illustration */}
        <section
          className="relative overflow-hidden rounded-[24px] border p-5 sm:p-7 shadow-sm"
          style={{
            borderColor: 'color-mix(in srgb, var(--ku-primary) 24%, var(--ku-border))',
            background:
              'linear-gradient(135deg, var(--ku-card) 0%, var(--ku-card) 52%, color-mix(in srgb, var(--ku-primary) 11%, var(--ku-card)) 100%)',
          }}
        >
          {/* Ambient radial glow orb (OfferTopUp profile-hero) */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-14 -top-14 h-48 w-48 rounded-full opacity-25 blur-2xl"
            style={{ background: 'var(--ku-primary)' }}
          />
          <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              <ProfileAvatarIllustration sizeClass="h-18 w-18 sm:h-20 sm:w-20" />
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="ku-status-pill ku-status-pending !text-[10px]">
                    <Sparkles className="h-3 w-3" />
                    গেস্ট প্রোফাইল · লগইন প্রয়োজন
                  </span>
                  {onToggleDarkMode && (
                    <button
                      type="button"
                      onClick={onToggleDarkMode}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--ku-body)] hover:border-[var(--ku-primary)]/45 transition"
                      aria-label={isDarkMode ? 'Switch to light theme' : 'Switch to dark theme'}
                    >
                      {isDarkMode ? <Sun className="h-3 w-3 text-amber-400" /> : <Moon className="h-3 w-3" />}
                      {isDarkMode ? 'Light' : 'Dark'}
                    </button>
                  )}
                </div>
                <h1 className="text-xl sm:text-2xl font-display font-black tracking-tight text-[#081149] dark:text-[#E8EDF8]">
                  স্বাগতম! লগইন করে সব সুবিধা আনলক করুন
                </h1>
                <p className="text-xs sm:text-sm text-[var(--ku-muted)] max-w-xl">
                  লগইন ছাড়াই অর্ডার ট্র্যাক, ব্যাচ QR যাচাই এবং শপিং কার্ট ব্যবহার করুন। লগইন করলে ওয়ালেট ব্যালেন্স, লয়্যালটি র‍্যাংক, অর্ডার হিস্ট্রি ও সেভড ঠিকানা চালু হবে।
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs sm:text-sm font-extrabold text-white shadow-md hover:opacity-95 transition whitespace-nowrap"
                style={{ background: 'var(--ku-gradient-primary)' }}
              >
                <LogIn className="h-4 w-4" />
                লগইন করুন
              </button>
              <button
                type="button"
                onClick={() => (onRegister ? onRegister() : onSignIn())}
                className="inline-flex items-center gap-2 rounded-xl border border-[color-mix(in_srgb,var(--ku-primary)_28%,var(--ku-border))] bg-[var(--ku-card)] px-4 py-3 text-xs sm:text-sm font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:bg-[var(--ku-primary-soft)] dark:hover:bg-slate-800 transition whitespace-nowrap"
              >
                <UserPlus className="h-4 w-4" />
                নতুন অ্যাকাউন্ট
              </button>
            </div>
          </div>

          {/* OfferTopUp Wallet Balance + Loyalty Rank Ladder Preview (Pre-Login State) */}
          <div className="relative mt-5 pt-4 border-t border-[color-mix(in_srgb,var(--ku-primary)_16%,var(--ku-border))] grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-5 flex items-center justify-between gap-3 rounded-2xl border border-[var(--ku-border)] bg-[var(--ku-surface-alt)]/80 px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="grid h-10 w-10 rounded-xl place-items-center text-white shrink-0"
                  style={{ background: 'var(--ku-gradient-primary)' }}
                >
                  <Wallet className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[var(--ku-muted)]">ওয়ালেট ব্যালেন্স</p>
                  <p className="text-lg font-mono font-black text-[#081149] dark:text-[#E8EDF8] tabular-nums">
                    ৳0.00
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                className="ku-status-pill ku-status-neutral shrink-0 hover:border-[var(--ku-primary)]/40 transition"
              >
                <Lock className="h-3 w-3" />
                আনলক করুন
              </button>
            </div>

            <div className="md:col-span-7 rounded-2xl border border-[var(--ku-border)] bg-[var(--ku-surface-alt)]/80 px-4 py-3 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[#081149] dark:text-[#E8EDF8] flex items-center gap-1.5">
                  <Award className="h-3.5 w-3.5 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]" />
                  র‍্যাংক জার্নি (১/৮ লেভেল)
                </span>
                <span className="font-mono font-semibold text-[var(--ku-muted)] tabular-nums">Bronze · 0 - 100 Tk</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {rankTiers.map((tier, idx) => (
                  <div
                    key={tier.name}
                    className={`rounded-lg px-2 py-1 text-center border text-[10px] font-bold ${
                      idx === 0
                        ? 'border-[var(--ku-primary)] bg-[var(--ku-primary-soft)] dark:bg-slate-800 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]'
                        : 'border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-muted)]'
                    }`}
                  >
                    <p className="truncate">{tier.name}</p>
                    <p className="text-[9px] font-mono opacity-80">{tier.rangeLabel}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Guest Quick-Access Feature Cards (Usable Before Login) */}
        <section aria-label="Guest Profile Quick Actions" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            {
              title: 'অর্ডার ট্র্যাক করুন',
              sub: 'অর্ডার কোড দিয়ে লাইভ অবস্থান দেখুন',
              badge: 'চালু আছে',
              pillClass: 'ku-status-complete',
              icon: Truck,
              onClick: () => (onOpenTrack ? onOpenTrack() : onTrackOrder('')),
            },
            {
              title: 'ব্যাচ QR যাচাই',
              sub: 'মধু, ঘি ও গুড়ের ল্যাব রিপোর্ট দেখুন',
              badge: 'ভেরিফায়েড',
              pillClass: 'ku-status-pending',
              icon: QrCode,
              onClick: () => onOpenTrace?.(),
            },
            {
              title: 'আমার শপিং কার্ট',
              sub: `${cartCount}টি পণ্য কার্টে জমা আছে`,
              badge: cartCount > 0 ? `${cartCount} আইটেম` : 'কার্ট দেখুন',
              pillClass: cartCount > 0 ? 'ku-status-progress' : 'ku-status-neutral',
              icon: ShoppingCart,
              onClick: () => onOpenCart?.(),
            },
            {
              title: 'সরাসরি WhatsApp',
              sub: 'অর্ডার বা তথ্যের জন্য মেসেজ করুন',
              badge: '২৪/৭ সাপোর্ট',
              pillClass: 'ku-status-complete',
              icon: Headphones,
              onClick: () =>
                window.open(
                  `https://wa.me/${whatsappNumber.replace(/[^0-9]/g, '')}`,
                  '_blank',
                  'noopener,noreferrer'
                ),
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.title}
                type="button"
                onClick={card.onClick}
                className="ku-regular-card group flex flex-col justify-between gap-3 p-4 text-left"
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className="grid h-10 w-10 rounded-2xl place-items-center text-white shadow-xs shrink-0"
                    style={{ background: 'var(--ku-gradient-primary)' }}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className={`ku-status-pill ${card.pillClass} !text-[10px] !py-0.5 !px-2`}>
                    {card.badge}
                  </span>
                </div>
                <div>
                  <p className="text-sm font-black text-[#081149] dark:text-[#E8EDF8] group-hover:text-[var(--ku-primary)] dark:group-hover:text-[var(--ku-primary-light)]">
                    {card.title}
                  </p>
                  <p className="text-[11px] text-[var(--ku-muted)] mt-0.5 leading-snug">
                    {card.sub}
                  </p>
                </div>
              </button>
            );
          })}
        </section>

        {/* Two-Column Pre-Login Body: Left OfferTopUp Profile Menu + Right Unlockable Benefits & Active Coupons */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5">{renderGroupedMenu()}</div>

          <div className="lg:col-span-7 space-y-5">
            {/* Features Unlocked After Login */}
            <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--ku-border)] pb-3">
                <div>
                  <h2 className="ku-section-heading text-base sm:text-lg font-display font-black text-[#081149] dark:text-[#E8EDF8]">
                    <span>লগইন করার পর যা যা পাবেন</span>
                  </h2>
                  <p className="text-xs text-[var(--ku-muted)] mt-1">
                    সাইন-ইন করলেই আপনার ব্যক্তিগত অর্গানিক ড্যাশবোর্ড চালু হয়ে যাবে
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="shrink-0 rounded-lg px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap"
                  style={{ background: 'var(--ku-gradient-primary)' }}
                >
                  এখনই লগইন
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    icon: Package,
                    title: 'অর্ডার হিস্ট্রি ও ১-ক্লিক রি-অর্ডার',
                    desc: 'পূর্বের সব অর্ডার, ইনভয়েস এবং কুরিয়ার আপডেট এক ক্লিকে দেখুন।',
                  },
                  {
                    icon: Wallet,
                    title: 'ওয়ালেট ব্যালেন্স ও লয়ালটি পয়েন্ট',
                    desc: 'প্রতিটি অর্ডারে পয়েন্ট জমিয়ে পরবর্তী কেনাকাটায় ডিসকাউন্ট নিন।',
                  },
                  {
                    icon: MapPin,
                    title: 'সেভড ডেলিভারি ঠিকানা',
                    desc: 'বারবার ঠিকানা না লিখে ৬৪ জেলায় দ্রুত চেকআউট সম্পন্ন করুন।',
                  },
                  {
                    icon: Heart,
                    title: `পছন্দের তালিকা (${wishlistedProducts.length}টি সেভড)`,
                    desc: 'আপনার পছন্দের খাঁটি মধু, গুড় ও তেল যেকোনো ডিভাইস থেকে দেখুন।',
                  },
                ].map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <button
                      key={feat.title}
                      type="button"
                      onClick={onSignIn}
                      className="flex items-start gap-3 rounded-xl border border-[var(--ku-border)] bg-[var(--ku-surface-alt)]/75 p-3.5 text-left hover:border-[var(--ku-primary)]/45 transition"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--ku-primary-soft)] dark:bg-slate-800 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#081149] dark:text-[#E8EDF8]">{feat.title}</p>
                        <p className="text-[11px] text-[var(--ku-muted)] mt-0.5 leading-relaxed">
                          {feat.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Promo Coupons Visible Before Login */}
            {activeCouponsList.length > 0 && (
              <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-5 sm:p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm sm:text-base font-display font-bold text-[#081149] dark:text-[#E8EDF8] flex items-center gap-2">
                    <Tag className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]" />
                    চলমান ডিসকাউন্ট কুপনসমূহ
                  </h2>
                  <span className="ku-status-pill ku-status-complete !text-[10px]">
                    {activeCouponsList.length}টি অফার
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {activeCouponsList.slice(0, 4).map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-[color-mix(in_srgb,var(--ku-primary)_22%,var(--ku-border))] bg-[var(--ku-primary-soft)]/70 dark:bg-slate-800/80 px-3.5 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-black text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                          {c.code}
                        </p>
                        <p className="text-[11px] text-[var(--ku-muted)] truncate">{c.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void navigator.clipboard?.writeText(c.code)}
                        className="shrink-0 rounded-lg border border-[color-mix(in_srgb,var(--ku-primary)_24%,var(--ku-border))] bg-[var(--ku-card)] px-2.5 py-1 text-[10px] font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:bg-[var(--ku-primary)] hover:text-white transition"
                      >
                        কপি
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMsg('');
    try {
      await updateCustomerProfileFields(user.uid, {
        name: name.trim(),
        phone: phone.trim(),
        altPhone: altPhone.trim(),
      });
      setSaveMsg('Profile updated.');
      onRefreshProfile();
    } catch (err) {
      setSaveMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddress.trim()) return;
    const nextAddr: CustomerAddress = {
      id: `addr-${Date.now()}`,
      label: `${newDist} Address`,
      district: newDist,
      upazila: newUpazila.trim(),
      union: '',
      village: '',
      address: newAddress.trim(),
    };
    const nextList = [...(profile?.addresses || []), nextAddr].slice(0, 10);
    await updateCustomerProfileFields(user.uid, { addresses: nextList });
    setNewAddress('');
    setNewUpazila('');
    onRefreshProfile();
  };

  const handleCancelPendingOrder = async (order: Order) => {
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'Cancelled',
        statusHistory: [
          ...order.statusHistory,
          {
            status: 'Cancelled',
            note: 'Cancelled by customer prior to processing',
            timestamp: new Date().toISOString(),
            actor: user.email || 'Customer',
          },
        ],
        updatedAt: serverTimestamp(),
      });
      await loadAccountData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundOrder || refundReason.trim().length < 4) return;
    try {
      await createRefundRequest({
        orderId: refundOrder.id,
        orderCode: refundOrder.orderCode,
        userId: user.uid,
        reason: refundReason.trim(),
        amount: refundOrder.total,
      });
      setRefundMsg('Refund request submitted to support.');
      setRefundOrder(null);
      setRefundReason('');
      await loadAccountData();
    } catch (err) {
      setRefundMsg(err instanceof Error ? err.message : 'Unable to submit refund request.');
    }
  };

  return (
    <div className="max-w-[1360px] w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left Navigation Menu (Panel 05 Sidebar) */}
        <div className="lg:col-span-3 min-w-0">{renderGroupedMenu()}</div>

        {/* Right Active Dashboard Workspace */}
        <div className="lg:col-span-9 space-y-6 min-w-0">
          {(() => {
            const activeOrder = orders.find(
              (o) => !['Delivered', 'Cancelled', 'Returned', 'Refunded', 'Payment Failed'].includes(o.status)
            );
            const validOrders = orders.filter(
              (o) => !['Cancelled', 'Returned', 'Refunded', 'Payment Failed'].includes(o.status)
            );
            const totalSpend = validOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
            const weekAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
            const weeklySpend = validOrders.reduce((sum, o) => {
              const raw = o.createdAt as { toMillis?: () => number } | string | number | undefined;
              const ms =
                raw && typeof raw === 'object' && typeof raw.toMillis === 'function'
                  ? raw.toMillis()
                  : typeof raw === 'string' || typeof raw === 'number'
                    ? new Date(raw).getTime()
                    : 0;
              return ms >= weekAgoMs ? sum + (Number(o.total) || 0) : sum;
            }, 0);

            const currentRank =
              [...OFFER_RANK_TIERS].reverse().find((r) => totalSpend >= r.min) || OFFER_RANK_TIERS[0];
            const nextRank = OFFER_RANK_TIERS.find((r) => r.level === currentRank.level + 1) || null;
            const progressPct = nextRank
              ? Math.max(
                  1,
                  Math.min(
                    100,
                    Math.round(((totalSpend - currentRank.min) / Math.max(1, currentRank.max - currentRank.min)) * 100)
                  )
                )
              : 100;
            const amountToNext = nextRank ? Math.max(1, nextRank.min - totalSpend) : 0;
            const supportPin = computeSupportPin(user.uid);
            const displayName = profile?.name || user.displayName || user.email?.split('@')[0] || 'Verified Member';

            return (
              <div className="space-y-5">
                {/* 1. OfferTopUp Centered Profile Hero Card + Wallet Balance Box (Matches Screenshot 4) */}
                <section
                  className="relative overflow-hidden rounded-[24px] border p-5 sm:p-7 shadow-sm"
                  style={{
                    borderColor: 'color-mix(in srgb, var(--ku-primary) 20%, var(--ku-border))',
                    background:
                      'linear-gradient(180deg, var(--ku-card) 0%, color-mix(in srgb, var(--ku-primary) 4%, var(--ku-card)) 100%)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ku-muted)]">
                      My Profile
                    </span>
                    <div className="flex items-center gap-2">
                      {onToggleDarkMode && (
                        <button
                          type="button"
                          onClick={onToggleDarkMode}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[11px] font-bold text-[var(--ku-text)] hover:border-[var(--ku-primary)]/45 transition"
                          aria-label={isDarkMode ? 'Switch to light theme' : 'Switch to dark theme'}
                        >
                          {isDarkMode ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
                          {isDarkMode ? 'Light' : 'Dark'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenTrace?.()}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] px-2.5 py-1 text-[11px] font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:border-[var(--ku-primary)]/45 transition"
                      >
                        <QrCode className="h-3 w-3" />
                        Batch QR
                      </button>
                    </div>
                  </div>

                  {/* Centered Avatar + Verified Dot + Display Name + Support PIN + Current Rank Pill */}
                  <div className="flex flex-col items-center text-center space-y-2.5">
                    {user.photoURL ? (
                      <div className="relative h-22 w-22 rounded-full p-1 border-2 border-[color-mix(in_srgb,var(--ku-primary)_26%,white)] bg-[var(--ku-card)] shadow-md">
                        <img
                          src={user.photoURL}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          className="h-full w-full rounded-full object-cover"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0.5 right-0.5 h-4 w-4 rounded-full bg-[#10B981] border-2 border-white dark:border-slate-900 shadow-xs"
                        />
                      </div>
                    ) : (
                      <ProfileAvatarIllustration sizeClass="h-22 w-22" showVerifiedDot={true} />
                    )}

                    <h1 className="text-2xl sm:text-[28px] font-display font-black tracking-tight text-[#081149] dark:text-[#E8EDF8]">
                      {displayName}
                    </h1>

                    <span className="ku-status-pill ku-status-complete">
                      <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                      {user.emailVerified ? 'Verified' : 'Verified Member'}
                    </span>

                    <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-medium text-[var(--ku-muted)] pt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Shield className="h-3.5 w-3.5 text-[var(--ku-muted)]" />
                        Support PIN: <strong className="font-mono text-[#081149] dark:text-[#E8EDF8]">{supportPin}</strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Star className="h-3.5 w-3.5 text-[var(--ku-muted)] fill-current opacity-65" />
                        Verified Account
                      </span>
                    </div>

                    {/* Current Rank Strip Inside Hero */}
                    <div className="w-full max-w-md rounded-2xl border border-[var(--ku-border)] bg-[var(--ku-surface-alt)]/75 px-4 py-2.5 flex items-center justify-center gap-3 mt-1">
                      <span
                        className="grid h-8 w-8 rounded-xl place-items-center text-white shadow-xs shrink-0"
                        style={{ background: currentRank.gradient }}
                      >
                        <Award className="h-4 w-4" />
                      </span>
                      <div className="text-left">
                        <p className="text-xs font-black text-[#081149] dark:text-[#E8EDF8] leading-tight">
                          {currentRank.name} Member
                        </p>
                        <p className="text-[11px] font-medium text-[var(--ku-muted)]">
                          Level {currentRank.level} / Current Rank
                        </p>
                      </div>
                    </div>

                    {/* Nested Wallet Balance Box (Matches Screenshot 4 Bottom) */}
                    <div className="w-full max-w-md rounded-2xl border border-[var(--ku-border)] bg-[var(--ku-surface-alt)]/70 p-4 sm:p-5 text-left space-y-3 mt-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[var(--ku-muted)]">Wallet Balance</span>
                        <button
                          type="button"
                          onClick={onRefreshProfile}
                          aria-label="Refresh wallet balance"
                          className="grid h-8 w-8 place-items-center rounded-full border border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-muted)] hover:text-[var(--ku-primary)] transition"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="text-2xl sm:text-3xl font-black tracking-tight text-[#081149] dark:text-[#E8EDF8] tabular-nums">
                        Tk {(profile?.walletBalance || 0).toLocaleString()}
                      </p>
                      <button
                        type="button"
                        onClick={() => setTab('rewards')}
                        className="w-full rounded-xl py-3 px-4 text-xs sm:text-sm font-extrabold text-white shadow-md hover:opacity-95 transition"
                        style={{ background: 'var(--ku-gradient-primary)' }}
                      >
                        Wallet Rewards &amp; Coupons
                      </button>
                    </div>
                  </div>
                </section>

                {/* 2. OfferTopUp Current Rank Gradient Card + 2x2 KPI Cards (Matches Screenshot 7) */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  <div className="xl:col-span-6 space-y-4">
                    <div
                      className="relative overflow-hidden rounded-[22px] p-5 sm:p-6 text-white shadow-md"
                      style={{ background: currentRank.gradient }}
                    >
                      <span
                        aria-hidden="true"
                        className="ku-rank-sheen pointer-events-none absolute inset-y-0 w-24 bg-white/15 blur-sm"
                      />
                      <div className="relative flex flex-col items-center text-center space-y-2.5">
                        <div className="flex items-center gap-3">
                          <div className="grid h-16 w-16 place-items-center rounded-full border-2 border-white/25 bg-black/25 shadow-inner">
                            <Award className="h-8 w-8 text-amber-200" />
                          </div>
                          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white/95">
                            Level {currentRank.level}
                          </span>
                        </div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/80 pt-1">
                          CURRENT RANK
                        </p>
                        <h2 className="text-3xl font-display font-black tracking-tight">{currentRank.name}</h2>
                        <p className="text-xs text-white/85">
                          Start your journey from {currentRank.name}.
                        </p>

                        <div className="w-full space-y-1.5 pt-2">
                          <div className="flex items-center justify-between text-xs font-bold">
                            <span className="tabular-nums">{currentRank.rangeLabel}</span>
                            <span className="tabular-nums">{progressPct}%</span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-black/25 overflow-hidden p-0.5">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-amber-300 to-white transition-all duration-500"
                              style={{ width: `${Math.max(4, progressPct)}%` }}
                            />
                          </div>
                          <p className="text-[11px] text-white/90 pt-0.5">
                            {nextRank ? (
                              <>
                                Need only <strong className="text-white">{amountToNext.toLocaleString()} Tk</strong> to unlock{' '}
                                <strong className="text-white">{nextRank.name}</strong>
                              </>
                            ) : (
                              'You have reached the highest Grand Master Organic Tier!'
                            )}
                          </p>
                        </div>

                        <div className="w-full mt-2 rounded-2xl border border-white/20 bg-white/10 backdrop-blur-xs p-4 text-left flex items-start gap-3">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/15 text-amber-200">
                            <Sparkles className="h-4.5 w-4.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-black text-white leading-snug">
                              Unlock More Premium Organic Perks
                            </p>
                            <p className="text-[11px] text-white/85 mt-1 leading-relaxed">
                              Order pure honey, gur, ghee &amp; dates to grow your Total Spend and Rank — unlocking wholesale deals, VIP coupons, and priority dispatch.
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* 2x2 OfferTopUp KPI Grid (Matches Screenshot 7 Bottom) */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-4 flex items-center gap-3">
                        <span className="grid h-10 w-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-300 place-items-center shrink-0">
                          <ClipboardList className="h-4.5 w-4.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ku-muted)]">ORDERS</p>
                          <p className="text-base sm:text-lg font-black text-[#081149] dark:text-[#E8EDF8] tabular-nums">
                            {orders.length}
                          </p>
                        </div>
                      </div>

                      <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-4 flex items-center gap-3">
                        <span className="grid h-10 w-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-300 place-items-center shrink-0">
                          <DollarSign className="h-4.5 w-4.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ku-muted)]">TOTAL SPEND</p>
                          <p className="text-base sm:text-lg font-black text-[#081149] dark:text-[#E8EDF8] tabular-nums">
                            {totalSpend.toLocaleString()} Tk
                          </p>
                        </div>
                      </div>

                      <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-4 flex items-center gap-3">
                        <span className="grid h-10 w-10 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-300 place-items-center shrink-0">
                          <Calendar className="h-4.5 w-4.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ku-muted)]">WEEKLY SPEND</p>
                          <p className="text-base sm:text-lg font-black text-[#081149] dark:text-[#E8EDF8] tabular-nums">
                            {weeklySpend.toLocaleString()} Tk
                          </p>
                        </div>
                      </div>

                      <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-4 flex items-center gap-3">
                        <span className="grid h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-300 place-items-center shrink-0">
                          <Star className="h-4.5 w-4.5 fill-current" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ku-muted)]">RANK</p>
                          <p className="text-base sm:text-lg font-black text-[#081149] dark:text-[#E8EDF8] truncate">
                            {currentRank.name}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 3 & 4. Right Column: Rank Journey (Your Path 1/8) + User Information Card (Matches Screenshots 3 & 6) */}
                  <div className="xl:col-span-6 space-y-4">
                    {/* Rank Journey · Your Path */}
                    <div className="ku-surface-card border border-[var(--ku-border)] rounded-[22px] p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                            RANK JOURNEY
                          </p>
                          <h3 className="text-lg font-display font-black text-[#081149] dark:text-[#E8EDF8]">
                            Your Path
                          </h3>
                        </div>
                        <span className="rounded-lg bg-[var(--ku-primary-soft)] dark:bg-slate-800 px-2.5 py-1 text-xs font-mono font-extrabold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] tabular-nums">
                          {currentRank.level}/{OFFER_RANK_TIERS.length}
                        </span>
                      </div>

                      <div className="relative space-y-2.5">
                        {OFFER_RANK_TIERS.map((tier, idx) => {
                          const isCurrent = tier.level === currentRank.level;
                          const isUnlocked = totalSpend >= tier.min || tier.level < currentRank.level;
                          return (
                            <div
                              key={tier.name}
                              className={`relative flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 transition ${
                                isCurrent
                                  ? 'border-l-4 border-l-blue-600 border-blue-200 dark:border-blue-800 bg-blue-50/75 dark:bg-blue-950/30 shadow-xs'
                                  : 'border-transparent hover:border-[var(--ku-border)] hover:bg-[var(--ku-surface-alt)]/60'
                              }`}
                            >
                              {idx < OFFER_RANK_TIERS.length - 1 && (
                                <span
                                  aria-hidden="true"
                                  className="absolute left-[31px] top-[46px] h-4 w-0.5 bg-[var(--ku-border)]"
                                />
                              )}
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className="relative z-10 grid h-9 w-9 shrink-0 place-items-center rounded-full text-white shadow-xs"
                                  style={{ background: tier.gradient }}
                                >
                                  <Award className="h-4 w-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="text-sm font-black text-[#081149] dark:text-[#E8EDF8] truncate">
                                    {tier.name}
                                  </p>
                                  <p className="text-[11px] font-medium text-[var(--ku-muted)] tabular-nums">
                                    {tier.rangeLabel}
                                  </p>
                                </div>
                              </div>

                              {isCurrent ? (
                                <span className="ku-status-pill ku-status-pending !text-[11px]">
                                  <Check className="h-3 w-3" />
                                  Current
                                </span>
                              ) : isUnlocked ? (
                                <span className="ku-status-pill ku-status-complete !text-[11px]">
                                  <Check className="h-3 w-3" />
                                  Unlocked
                                </span>
                              ) : (
                                <span className="ku-status-pill ku-status-neutral !text-[11px]">
                                  <Lock className="h-3 w-3" />
                                  Locked
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Account · User Information Card (Matches Screenshot 6) */}
                    <div className="ku-surface-card border border-[var(--ku-border)] rounded-[22px] p-5 space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                            ACCOUNT
                          </p>
                          <h3 className="text-lg font-display font-black text-[#081149] dark:text-[#E8EDF8]">
                            User Information
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTab('profile')}
                          className="text-xs font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:underline"
                        >
                          Edit Info
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        {[
                          { label: 'NAME', value: displayName, icon: UserIcon },
                          { label: 'PHONE', value: profile?.phone || 'Not added yet', icon: Phone },
                          { label: 'EMAIL', value: user.email || profile?.email || '—', icon: Mail },
                          { label: 'USER ID', value: supportPin, icon: FileText, mono: true },
                        ].map((row) => {
                          const Icon = row.icon;
                          return (
                            <div
                              key={row.label}
                              className="flex items-center gap-3.5 rounded-2xl border border-[var(--ku-border)] bg-[var(--ku-surface-alt)]/55 px-3.5 py-3"
                            >
                              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-300">
                                <Icon className="h-4.5 w-4.5" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--ku-muted)]">
                                  {row.label}
                                </p>
                                <p
                                  className={`text-sm font-bold text-[#081149] dark:text-[#E8EDF8] truncate ${
                                    row.mono ? 'font-mono' : ''
                                  }`}
                                >
                                  {row.value}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Active Order Live Route Card + Order Details Panel */}
                {activeOrder && tab === 'orders' && (
                  <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ku-border)] pb-3">
                      <h2 className="text-sm sm:text-base font-display font-semibold text-[var(--ku-text)]">
                        Active Order <span className="font-mono">#{activeOrder.orderCode}</span> —{' '}
                        <span className="text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">{activeOrder.status}</span>
                      </h2>
                      <button
                        type="button"
                        onClick={() => onTrackOrder(activeOrder.orderCode)}
                        className="text-xs font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:underline"
                      >
                        Full Courier View →
                      </button>
                    </div>

                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                      <div className="xl:col-span-8">
                        <OrderLiveRouteMapSvg
                          tracking={{
                            orderCode: activeOrder.orderCode,
                            status: activeOrder.status,
                            district: activeOrder.district,
                            courierName: activeOrder.courierName,
                            consignmentId: activeOrder.consignmentId,
                          }}
                        />
                      </div>

                      <div className="xl:col-span-4 rounded-xl ku-surface-alt border border-[var(--ku-border)] p-4 space-y-3 text-xs">
                        <p className="font-semibold text-[var(--ku-text)]">Order Details</p>
                        <div className="space-y-1.5 text-[var(--ku-muted)]">
                          {activeOrder.items.map((item, i) => (
                            <div key={i} className="flex justify-between gap-2">
                              <span className="truncate text-[var(--ku-text)]">
                                {item.productName} ({item.weight}) × {item.quantity}
                              </span>
                              <span className="font-mono shrink-0">
                                ৳{(item.price * item.quantity).toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="border-t border-[var(--ku-border)] pt-2.5 space-y-1">
                          <div className="flex justify-between">
                            <span className="text-[var(--ku-muted)]">Destination</span>
                            <span className="font-medium text-[var(--ku-text)]">{activeOrder.district}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[var(--ku-muted)]">Payment</span>
                            <span className="uppercase font-medium text-[var(--ku-text)]">
                              {activeOrder.paymentMethod}
                            </span>
                          </div>
                          <div className="flex justify-between pt-1 font-bold text-sm text-[var(--ku-text)]">
                            <span>Total</span>
                            <span className="font-mono text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                              ৳{activeOrder.total.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Quick Segmented Pills */}
          <div className="flex flex-wrap gap-1 p-1 ku-surface-alt border border-[var(--ku-border)] rounded-xl w-full sm:w-fit overflow-x-auto">
            {[
              { id: 'orders', label: 'Orders & Re-order', icon: Package },
              { id: 'subscriptions', label: 'Subscriptions', icon: CalendarClock },
              { id: 'wishlist', label: `Favorites (${wishlistedProducts.length})`, icon: Heart },
              { id: 'profile', label: 'Addresses & Profile', icon: MapPin },
              { id: 'rewards', label: 'Coupons & Points', icon: Award },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id as typeof tab)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    tab === t.id
                      ? 'bg-[var(--ku-card)] text-[var(--ku-text)] shadow-sm'
                      : 'text-[var(--ku-muted)] hover:text-[var(--ku-text)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {tab === 'orders' && (
            <div className="space-y-4">
              {refundMsg && (
                <div className="p-3 rounded-lg bg-[var(--ku-primary)]/10 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] text-xs font-medium">
                  {refundMsg}
                </div>
              )}
              {loadingOrders ? (
                <p className="text-sm text-[var(--ku-muted)]">Loading your orders...</p>
              ) : orders.length === 0 ? (
                <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-10 text-center space-y-2">
                  <p className="text-sm font-medium text-[var(--ku-text)]">No orders placed yet</p>
                  <p className="text-xs text-[var(--ku-muted)]">
                    Your organic harvests and courier tracking will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Blueprint Panel 7: Visual My Orders Highlight Cards */}
                  <div className="space-y-3">
                    {orders.slice(0, 3).map((ord) => (
                      <div
                        key={`card-${ord.id}`}
                        className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-2.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-mono font-bold text-sm text-[var(--ku-text)]">
                              #{ord.orderCode}
                            </span>
                            <span className={getStatusPillClasses(resolveOrderStatusTone(ord.status))}>
                              {getOrderStatusLabelBn(ord.status)}
                            </span>
                            <span className="text-xs text-[var(--ku-muted)]">
                              {ord.district} · <strong className="font-mono text-[var(--ku-text)]">৳{ord.total.toLocaleString()}</strong>
                            </span>
                          </div>
                          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                            {ord.items.slice(0, 4).map((item, idx) => {
                              const prod = products.find((p) => p.id === item.productId);
                              return (
                                <div
                                  key={idx}
                                  className="h-12 w-12 rounded-lg overflow-hidden border border-[var(--ku-border)] ku-surface-alt shrink-0"
                                  title={`${item.productName} × ${item.quantity}`}
                                >
                                  <ResilientImage
                                    src={prod?.images?.[0]}
                                    alt={item.productName}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onTrackOrder(ord.orderCode)}
                            className="px-4 py-2 ku-btn-radius text-white text-xs font-semibold transition-opacity hover:opacity-95"
                            style={{ background: 'var(--ku-gradient-primary)' }}
                          >
                            Track Order
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              ord.items.forEach((item) => {
                                const prod = products.find((p) => p.id === item.productId);
                                if (!prod) return;
                                const variant =
                                  prod.variants?.find((v) => v.id === item.variantId) ||
                                  prod.variants?.[0] || {
                                    id: item.variantId,
                                    weight: item.weight,
                                    sku: item.sku,
                                    regularPrice: item.price,
                                    salePrice: item.price,
                                    stock: prod.stock,
                                  };
                                if (variant.stock > 0 && prod.stock > 0) {
                                  onAddToCart(prod, variant, item.quantity);
                                }
                              });
                              onOpenCart?.();
                            }}
                            className="px-3.5 py-2 ku-btn-radius border border-[var(--ku-border)] bg-[var(--ku-card)] text-xs font-semibold text-[var(--ku-text)] hover:border-[var(--ku-primary)]"
                          >
                            Reorder
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-[var(--ku-border)] flex items-center justify-between">
                    <h2 className="text-base font-display font-semibold text-[var(--ku-text)]">
                      Past Orders &amp; Re-order
                    </h2>
                    <span className="text-xs font-mono text-[var(--ku-muted)]">{orders.length} records</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="ku-surface-alt border-b border-[var(--ku-border)] text-[var(--ku-muted)] uppercase tracking-wider text-[10px]">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Order ID</th>
                          <th className="px-4 py-3 font-semibold">Products</th>
                          <th className="px-4 py-3 font-semibold">Destination</th>
                          <th className="px-4 py-3 font-semibold">Total</th>
                          <th className="px-4 py-3 font-semibold">Status</th>
                          <th className="px-4 py-3 font-semibold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--ku-border)]">
                        {orders.map((ord) => (
                          <tr key={ord.id} className="hover:bg-[var(--ku-surface-alt)]/60">
                            <td className="px-4 py-3.5 font-mono font-semibold text-[var(--ku-text)] whitespace-nowrap">
                              {ord.orderCode}
                            </td>
                            <td className="px-4 py-3.5 text-[var(--ku-text)] max-w-[240px]">
                              {ord.items.map((i, idx) => (
                                <div key={idx} className="truncate">
                                  {i.productName} ({i.weight}) × {i.quantity}
                                </div>
                              ))}
                            </td>
                            <td className="px-4 py-3.5 text-[var(--ku-muted)] whitespace-nowrap">
                              {ord.district} · {ord.paymentMethod.toUpperCase()}
                            </td>
                            <td className="px-4 py-3.5 font-mono font-bold text-[var(--ku-text)] whitespace-nowrap">
                              ৳{ord.total.toLocaleString()}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <span className={getStatusPillClasses(resolveOrderStatusTone(ord.status))}>
                                {getOrderStatusLabelBn(ord.status)}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-right whitespace-nowrap space-x-2">
                              <button
                                type="button"
                                onClick={() => onTrackOrder(ord.orderCode)}
                                className="text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-semibold hover:underline"
                              >
                                Track
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  ord.items.forEach((item) => {
                                    const prod = products.find((p) => p.id === item.productId);
                                    if (!prod) return;
                                    const variant =
                                      prod.variants?.find((v) => v.id === item.variantId) ||
                                      prod.variants?.[0] || {
                                        id: item.variantId,
                                        weight: item.weight,
                                        sku: item.sku,
                                        regularPrice: item.price,
                                        salePrice: item.price,
                                        stock: prod.stock,
                                      };
                                    if (variant.stock > 0 && prod.stock > 0) {
                                      onAddToCart(prod, variant, item.quantity);
                                    }
                                  });
                                  onOpenCart?.();
                                }}
                                className="px-2.5 py-1 rounded border border-[var(--ku-border)] bg-[var(--ku-card)] text-[var(--ku-text)] font-semibold hover:border-[var(--ku-primary)]"
                              >
                                Reorder
                              </button>
                              {['Order Placed', 'Pending Confirmation'].includes(ord.status) && (
                                <button
                                  type="button"
                                  onClick={() => void handleCancelPendingOrder(ord)}
                                  className="text-rose-700 dark:text-rose-400 font-semibold hover:underline"
                                >
                                  Cancel
                                </button>
                              )}
                              {ord.status === 'Delivered' && (
                                <button
                                  type="button"
                                  onClick={() => setRefundOrder(ord)}
                                  className="inline-flex items-center gap-1 text-[var(--ku-muted)] hover:text-[var(--ku-text)]"
                                >
                                  <RefreshCcw className="h-3 w-3" />
                                  Refund
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {hasMoreOrders && (
                    <div className="p-4 border-t border-[var(--ku-border)] flex justify-center">
                      <button
                        type="button"
                        disabled={loadingMoreOrders}
                        onClick={() => void loadMoreCustomerOrders()}
                        className="px-4 py-2 rounded-lg border border-[var(--ku-border)] bg-[var(--ku-card)] text-xs font-semibold text-[var(--ku-text)] hover:border-[var(--ku-primary)] disabled:opacity-50"
                      >
                        {loadingMoreOrders ? 'Loading older orders...' : 'Load More Orders'}
                      </button>
                    </div>
                  )}
                </div>
                </div>
              )}

              {refundOrder && (
                <form onSubmit={handleRefundSubmit} className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[var(--ku-text)]">
                    Request Refund for Order <span className="font-mono">{refundOrder.orderCode}</span>
                  </h3>
                  <textarea
                    rows={2}
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder="Describe the issue (e.g., damaged jar in transit)..."
                    className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] p-3 text-sm"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg text-white text-xs font-semibold"
                      style={{ background: 'var(--ku-gradient-primary)' }}
                    >
                      Submit Refund Request
                    </button>
                    <button
                      type="button"
                      onClick={() => setRefundOrder(null)}
                      className="px-4 py-2 rounded-lg border border-[var(--ku-border)] text-[var(--ku-text)] text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {refunds.length > 0 && (
                <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-5 space-y-2">
                  <h3 className="text-sm font-semibold text-[var(--ku-text)]">My Refund Requests</h3>
                  {refunds.map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-2 text-xs text-[var(--ku-muted)] py-1.5 border-t border-[var(--ku-border)]">
                      <span>
                        <strong className="font-mono text-[var(--ku-text)]">{r.orderCode}</strong> — {r.reason}
                      </span>
                      <span className={getStatusPillClasses(resolveOrderStatusTone(r.status))}>
                        {r.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'subscriptions' && (
            <div className="space-y-4">
              {subscriptions.length === 0 ? (
                <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-10 text-center space-y-2">
                  <p className="text-sm font-medium text-[var(--ku-text)]">No active subscriptions</p>
                  <p className="text-xs text-[var(--ku-muted)]">
                    Open any product page and choose &quot;Subscribe &amp; Auto-Deliver&quot; for weekly or monthly refills.
                  </p>
                </div>
              ) : (
                subscriptions.map((sub) => (
                  <div key={sub.id} className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-[var(--ku-text)]">
                        {sub.productName} ({sub.variantLabel}) × {sub.quantity}
                      </p>
                      <p className="text-xs text-[var(--ku-muted)] mt-1 flex flex-wrap items-center gap-2 capitalize">
                        <span>{sub.frequency} delivery · ৳{sub.price.toLocaleString()}</span>
                        <span className={getStatusPillClasses(resolveOrderStatusTone(sub.status))}>
                          {sub.status}
                        </span>
                        {sub.nextDeliveryDate ? <span>· Next: {sub.nextDeliveryDate}</span> : null}
                      </p>
                    </div>
                    {sub.status !== 'cancelled' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await updateSubscriptionStatus(sub.id, sub.status === 'active' ? 'paused' : 'active');
                            await loadAccountData();
                          }}
                          className="px-3 py-1.5 rounded-lg border border-[var(--ku-border)] text-xs font-semibold text-[var(--ku-text)] hover:bg-[var(--ku-surface-alt)]"
                        >
                          {sub.status === 'active' ? 'Pause' : 'Resume'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await updateSubscriptionStatus(sub.id, 'cancelled');
                            await loadAccountData();
                          }}
                          className="px-3 py-1.5 rounded-lg border border-rose-200 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'wishlist' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-display font-bold text-[var(--ku-text)]">My Wishlist</h2>
                <span className="text-xs font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                  {wishlistedProducts.length} saved items
                </span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-5">
                {wishlistedProducts.length === 0 ? (
                  <div className="col-span-full ku-surface-card border border-[var(--ku-border)] rounded-2xl p-10 text-center text-sm text-[var(--ku-muted)]">
                    Your favorites list is empty. Tap the heart icon on any product to save it for later.
                  </div>
                ) : (
                  wishlistedProducts.map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      isWishlisted={true}
                      onToggleWishlist={onToggleWishlist}
                      onSelectProduct={onSelectProduct}
                      onAddToCart={onAddToCart}
                      onBuyNow={onBuyNow}
                    />
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'profile' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <form onSubmit={handleSaveProfile} className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-6 space-y-4">
                <h2 className="text-lg font-display font-semibold text-[var(--ku-text)]">Account Details</h2>
                <div>
                  <label className="block text-xs font-semibold text-[var(--ku-muted)] mb-1">Full Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--ku-muted)] mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--ku-muted)] mb-1">Alternative Number</label>
                  <input
                    type="tel"
                    value={altPhone}
                    onChange={(e) => setAltPhone(e.target.value)}
                    className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3.5 py-2.5 text-sm font-mono"
                  />
                </div>
                {saveMsg && <p className="text-xs font-medium text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">{saveMsg}</p>}
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg text-white text-sm font-semibold hover:opacity-95"
                  style={{ background: 'var(--ku-gradient-primary)' }}
                >
                  Save Profile
                </button>
              </form>

              <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-6 space-y-5">
                <h2 className="text-lg font-display font-semibold text-[var(--ku-text)]">Saved Delivery Addresses</h2>
                <div className="space-y-2.5">
                  {(profile?.addresses || []).map((addr) => (
                    <div key={addr.id} className="p-3 rounded-lg ku-surface-alt border border-[var(--ku-border)] text-xs">
                      <p className="font-semibold text-[var(--ku-text)]">{addr.label}</p>
                      <p className="text-[var(--ku-muted)] mt-0.5">
                        {addr.address}, {addr.upazila ? `${addr.upazila}, ` : ''}{addr.district}
                      </p>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddAddress} className="space-y-3 border-t border-[var(--ku-border)] pt-4">
                  <p className="text-xs font-semibold text-[var(--ku-text)]">Add New Address</p>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newDist}
                      onChange={(e) => setNewDist(e.target.value)}
                      className="rounded-lg border border-[var(--ku-border)] px-3 py-2 text-xs bg-[var(--ku-surface-alt)] text-[var(--ku-text)]"
                    >
                      {BANGLADESH_DISTRICTS.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newUpazila}
                      onChange={(e) => setNewUpazila(e.target.value)}
                      placeholder="Upazila / Thana"
                      className="rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3 py-2 text-xs"
                    />
                  </div>
                  <input
                    type="text"
                    value={newAddress}
                    onChange={(e) => setNewAddress(e.target.value)}
                    placeholder="House, Road, Block..."
                    className="w-full rounded-lg border border-[var(--ku-border)] bg-[var(--ku-surface-alt)] text-[var(--ku-text)] px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg border border-[var(--ku-primary)] text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] text-xs font-semibold hover:bg-[var(--ku-primary-soft)] dark:hover:bg-slate-800"
                  >
                    Save Address
                  </button>
                </form>
              </div>
            </div>
          )}

          {tab === 'rewards' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-muted)]">Loyalty Points</h2>
                    <p className="text-2xl font-mono font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] tabular-nums mt-1">
                      {profile?.loyaltyPoints || 0} pts
                    </p>
                  </div>
                  <div>
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ku-muted)]">Store Wallet</h2>
                    <p className="text-2xl font-mono font-bold text-[var(--ku-text)] tabular-nums mt-1">
                      ৳{(profile?.walletBalance || 0).toLocaleString()}
                    </p>
                  </div>
                </div>
                {user && (
                  <div className="p-3 rounded-xl ku-surface-alt border border-[var(--ku-border)] flex items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="text-[var(--ku-muted)] block">Your Referral Code</span>
                      <span className="font-mono font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                        {profile?.referralCode || `KU-${user.uid.slice(0, 6).toUpperCase()}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void navigator.clipboard.writeText(
                          profile?.referralCode || `KU-${user.uid.slice(0, 6).toUpperCase()}`
                        )
                      }
                      className="px-3 py-1.5 rounded-lg border border-[var(--ku-border)] bg-[var(--ku-card)] font-semibold text-[var(--ku-text)] hover:border-[var(--ku-primary)]"
                    >
                      Copy Code
                    </button>
                  </div>
                )}
                <p className="text-xs text-[var(--ku-muted)] leading-relaxed">
                  Earn loyalty points and wallet credits on completed organic orders, referrals, and customer group upgrades.
                </p>
              </div>
              <div className="ku-surface-card border border-[var(--ku-border)] rounded-2xl p-6 space-y-3">
                <h2 className="text-lg font-display font-semibold text-[var(--ku-text)]">Available Coupon Wallet</h2>
                <div className="space-y-2.5">
                  {coupons.filter((c) => c.active).map((c) => (
                    <div key={c.id} className="p-3 rounded-lg ku-surface-alt border border-[var(--ku-border)] flex items-center justify-between">
                      <div>
                        <p className="text-sm font-mono font-bold text-[var(--ku-text)] flex items-center gap-1.5">
                          <Tag className="h-3.5 w-3.5 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]" />
                          {c.code}
                        </p>
                        <p className="text-xs text-[var(--ku-muted)] mt-0.5">{c.description}</p>
                      </div>
                      <span className="text-xs font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                        {c.type === 'percentage' ? `${c.value}% OFF` : `৳${c.value} OFF`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
