import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Headphones,
  Heart,
  Home,
  Leaf,
  Menu,
  MessageCircle,
  Moon,
  Phone,
  QrCode,
  Scale,
  Search,
  Shield,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Store,
  Sun,
  Truck,
  User as UserIcon,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { BANGLADESH_DISTRICTS } from './data/bangladeshLocations.ts';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { AIChatWidget } from './components/AIChatWidget.tsx';
import { BlogAndPagesView } from './components/BlogAndPagesView.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CheckoutView } from './components/CheckoutView.tsx';
import { CustomerAccountView } from './components/CustomerAccountView.tsx';
import { LoginView } from './components/LoginView.tsx';
import { MerchantDashboard } from './components/MerchantDashboard.tsx';
import { OrderTrackingView } from './components/OrderTrackingView.tsx';
import { OrganicCategoryStrip } from './components/OrganicCategoryStrip.tsx';
import { ProductCard } from './components/ProductCard.tsx';
import { ProductCompareModal } from './components/ProductCompareModal.tsx';
import { ProductDetailView } from './components/ProductDetailView.tsx';
import { ProductQuickViewModal } from './components/ProductQuickViewModal.tsx';
import { OfflineIndicator, PWAInstallButton } from './components/PWAComponents.tsx';
import { ResilientImage, resolveAppAssetUrl } from './components/ResilientImage.tsx';
import { ShopView } from './components/ShopView.tsx';
import { TraceabilityView } from './components/TraceabilityView.tsx';
import { VoucherStrip } from './components/VoucherStrip.tsx';
import {
  DEFAULT_THEME_SETTINGS,
  IMG_BANNER_PANTRY,
  IMG_CHUADANGA_CRAFT,
  IMG_HERO,
  IMG_HUNTER_GUR,
  IMG_HUNTER_HONEY,
  IMG_HUNTER_PANTRY,
  SEED_BANNERS,
  SEED_BATCHES,
  SEED_BLOGS,
  SEED_CATEGORIES,
  SEED_COUPONS,
  SEED_MERCHANTS,
  SEED_PRODUCTS,
  SEED_REVIEWS,
  SEED_SETTINGS,
} from './data/seedCatalog.ts';
import { usePWAInstall } from './hooks/usePWAInstall.ts';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
} from './lib/firebase.ts';
import {
  deleteDocAdmin,
  ensureUserProfile,
  fetchCustomerOrdersPage,
  isVideoMediaType,
  seedStorefrontData,
  submitRfqRequest,
  updateCustomerProfileFields,
} from './lib/firestoreStore.ts';
import {
  applyOfferTopUpPaletteToRoot,
  readCachedThemeSnapshot,
  writeCachedThemeSnapshot,
} from './lib/themePalette.ts';
import {
  computeCustomerRank,
  isCouponVisibleToUser,
  type VoucherViewerContext,
} from './lib/userRanks.ts';
import type {
  AdminUser,
  Banner,
  BlogPost,
  CartItem,
  Category,
  Coupon,
  CustomerProfile,
  CustomerReviewMedia,
  Merchant,
  Product,
  ProductBatch,
  ProductMedia,
  ProductReview,
  ProductVariant,
  StoreSettings,
} from './types.ts';

type ActiveView =
  | 'home'
  | 'shop'
  | 'product'
  | 'checkout'
  | 'trace'
  | 'track'
  | 'login'
  | 'register'
  | 'account'
  | 'blog'
  | 'about'
  | 'contact'
  | 'policies'
  | 'merchant'
  | 'admin';

const VIEW_TO_PATH: Record<ActiveView, string> = {
  home: '/',
  shop: '/shop',
  product: '/shop',
  checkout: '/checkout',
  trace: '/trace',
  track: '/track',
  login: '/login',
  register: '/register',
  account: '/profile',
  blog: '/blog',
  about: '/about',
  contact: '/contact',
  policies: '/policies',
  merchant: '/merchant',
  admin: '/admin',
};

function resolveInitialRoute(): {
  view: ActiveView;
  traceCode: string;
  trackCode: string;
} {
  const params = new URLSearchParams(window.location.search);
  const traceParam = params.get('trace') || '';
  const trackParam = params.get('track') || '';
  if (traceParam) return { view: 'trace', traceCode: traceParam, trackCode: '' };
  if (trackParam) return { view: 'track', traceCode: '', trackCode: trackParam };

  const path = window.location.pathname.toLowerCase();
  if (path.startsWith('/admin')) return { view: 'admin', traceCode: '', trackCode: '' };
  if (path.startsWith('/merchant')) return { view: 'merchant', traceCode: '', trackCode: '' };
  if (path.startsWith('/login')) return { view: 'login', traceCode: '', trackCode: '' };
  if (path.startsWith('/register')) return { view: 'register', traceCode: '', trackCode: '' };
  if (path.startsWith('/shop')) return { view: 'shop', traceCode: '', trackCode: '' };
  if (path.startsWith('/trace')) return { view: 'trace', traceCode: '', trackCode: '' };
  if (path.startsWith('/track')) return { view: 'track', traceCode: '', trackCode: '' };
  if (path.startsWith('/blog')) return { view: 'blog', traceCode: '', trackCode: '' };
  if (path.startsWith('/about')) return { view: 'about', traceCode: '', trackCode: '' };
  if (path.startsWith('/contact')) return { view: 'contact', traceCode: '', trackCode: '' };
  if (path.startsWith('/policies')) return { view: 'policies', traceCode: '', trackCode: '' };
  if (path.startsWith('/account') || path.startsWith('/profile')) return { view: 'account', traceCode: '', trackCode: '' };
  if (path.startsWith('/checkout')) return { view: 'checkout', traceCode: '', trackCode: '' };
  return { view: 'home', traceCode: '', trackCode: '' };
}

export default function App() {
  const initialRoute = useMemo(() => resolveInitialRoute(), []);
  const [view, setView] = useState<ActiveView>(initialRoute.view);
  const [shopCategory, setShopCategory] = useState<string>('all');
  const [shopSearch, setShopSearch] = useState<string>('');
  const [shopMerchantId, setShopMerchantId] = useState<string>('all');
  const [shopReadyToShip, setShopReadyToShip] = useState<boolean>(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [adminInitialEditProduct, setAdminInitialEditProduct] = useState<Product | null>(null);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [selectedBlogId, setSelectedBlogId] = useState<string | undefined>(undefined);
  const [traceCode, setTraceCode] = useState<string>(initialRoute.traceCode);
  const [trackCode, setTrackCode] = useState<string>(initialRoute.trackCode);

  // RFQ Modal state
  const [rfqModalOpen, setRfqModalOpen] = useState(false);
  const [rfqBuyerName, setRfqBuyerName] = useState('');
  const [rfqBuyerPhone, setRfqBuyerPhone] = useState('');
  const [rfqDistrict, setRfqDistrict] = useState('Dhaka');
  const [rfqProductName, setRfqProductName] = useState('');
  const [rfqCategoryId, setRfqCategoryId] = useState('');
  const [rfqQty, setRfqQty] = useState(10);
  const [rfqUnit, setRfqUnit] = useState('kg');
  const [rfqTargetPrice, setRfqTargetPrice] = useState('');
  const [rfqNotes, setRfqNotes] = useState('');
  const [rfqBusy, setRfqBusy] = useState(false);
  const [rfqNotice, setRfqNotice] = useState('');

  // Auth & Profile state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isApprovedMerchantUser, setIsApprovedMerchantUser] = useState(false);
  const [currentAdminUser, setCurrentAdminUser] = useState<AdminUser | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [authError, setAuthError] = useState('');
  const canAccessMerchantBoard = isAdmin || isApprovedMerchantUser;

  // Storefront Data (Firestore with seed fallbacks prior to initial admin seed)
  const [dbCategories, setDbCategories] = useState<Category[]>([]);
  const [dbProducts, setDbProducts] = useState<Product[]>([]);
  const [dbMerchants, setDbMerchants] = useState<Merchant[]>([]);
  const [dbBatches, setDbBatches] = useState<ProductBatch[]>([]);
  const [dbBanners, setDbBanners] = useState<Banner[]>([]);
  const [dbCoupons, setDbCoupons] = useState<Coupon[]>([]);
  const [dbBlogs, setDbBlogs] = useState<BlogPost[]>([]);
  const [dbReviews, setDbReviews] = useState<ProductReview[]>([]);
  const [dbProductMedia, setDbProductMedia] = useState<ProductMedia[]>([]);
  const [dbReviewMedia, setDbReviewMedia] = useState<CustomerReviewMedia[]>([]);
  const [dbSettings, setDbSettings] = useState<StoreSettings | null>(null);

  // Cart, Coupon, Wishlist, Recently Viewed
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem('ku_cart_v1');
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [userOrderStats, setUserOrderStats] = useState<{ count: number; totalSpend: number }>({
    count: 0,
    totalSpend: 0,
  });
  const [wishlist, setWishlist] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('ku_wishlist_v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('ku_recent_v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  // Storefront Navigation & UI State
  const [menuDrawerOpen, setMenuDrawerOpen] = useState(false);
  const [headerSearch, setHeaderSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [checkoutInitialStep, setCheckoutInitialStep] = useState<'cart' | 'checkout'>('cart');
  const [userDarkOverride, setUserDarkOverride] = useState<boolean | null>(() => {
    try {
      const v = localStorage.getItem('ku_dark_mode');
      return v === null ? null : v === 'true';
    } catch {
      return null;
    }
  });
  const [cachedTheme] = useState(() => readCachedThemeSnapshot());
  const [topBannerDismissed, setTopBannerDismissed] = useState(false);
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [openerVisible, setOpenerVisible] = useState(() => initialRoute.view === 'home');
  const [openerFading, setOpenerFading] = useState(false);
  const { isInstallable, isInstalled, install } = usePWAInstall();

  useEffect(() => {
    if (!openerVisible) return;
    const fadeTimer = window.setTimeout(() => setOpenerFading(true), 680);
    const doneTimer = window.setTimeout(() => setOpenerVisible(false), 960);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [openerVisible]);

  useEffect(() => {
    try {
      localStorage.setItem('ku_cart_v1', JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem('ku_wishlist_v1', JSON.stringify(wishlist));
    } catch {
      // Ignore
    }
  }, [wishlist]);

  useEffect(() => {
    try {
      localStorage.setItem('ku_recent_v1', JSON.stringify(recentlyViewedIds));
    } catch {
      // Ignore
    }
  }, [recentlyViewedIds]);

  const openDirectWhatsAppApp = () => {
    window.dispatchEvent(new Event('ku-open-whatsapp-app'));
  };

  useEffect(() => {
    const onPopState = () => {
      const resolved = resolveInitialRoute();
      setView(resolved.view);
      setTraceCode(resolved.traceCode);
      setTrackCode(resolved.trackCode);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback(
    (
      nextView: ActiveView,
      opts?: {
        categoryId?: string;
        search?: string;
        merchantId?: string;
        readyToShip?: boolean;
        product?: Product;
        blogId?: string;
        traceCode?: string;
        trackCode?: string;
      }
    ) => {
      if (opts?.categoryId !== undefined) setShopCategory(opts.categoryId);
      if (opts?.search !== undefined) setShopSearch(opts.search);
      if (opts?.merchantId !== undefined) setShopMerchantId(opts.merchantId);
      else if (nextView === 'shop' && opts?.categoryId !== undefined) setShopMerchantId('all');
      if (opts?.readyToShip !== undefined) setShopReadyToShip(opts.readyToShip);
      else if (nextView === 'shop' && opts?.categoryId !== undefined) setShopReadyToShip(false);
      if (opts?.product !== undefined) {
        setSelectedProduct(opts.product);
        setRecentlyViewedIds((prev) =>
          [opts.product!.id, ...prev.filter((id) => id !== opts.product!.id)].slice(0, 6)
        );
      }
      if (opts?.blogId !== undefined) setSelectedBlogId(opts.blogId);
      if (opts?.traceCode !== undefined) setTraceCode(opts.traceCode);
      if (opts?.trackCode !== undefined) setTrackCode(opts.trackCode);

      setView(nextView);

      const targetPath = VIEW_TO_PATH[nextView] || '/';
      const queryParams = new URLSearchParams();
      if (nextView === 'trace' && opts?.traceCode) queryParams.set('trace', opts.traceCode);
      if (nextView === 'track' && opts?.trackCode) queryParams.set('track', opts.trackCode);
      const nextUrl = queryParams.toString() ? `${targetPath}?${queryParams.toString()}` : targetPath;
      if (window.location.pathname + window.location.search !== nextUrl) {
        window.history.pushState({}, '', nextUrl);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const refreshProfile = useCallback(async (currentUser?: User | null) => {
    const u = currentUser ?? auth.currentUser;
    if (!u) return;
    try {
      const prof = await ensureUserProfile(u.uid, u.displayName || 'Customer', u.email || '');
      setProfile(prof);
      if (prof.wishlist && prof.wishlist.length > 0) {
        setWishlist(prof.wishlist);
      }
    } catch {
      // Profile sync is non-blocking
    }
  }, []);

  const refreshUserOrderStats = useCallback(async (uid: string) => {
    try {
      const page = await fetchCustomerOrdersPage(uid, 50);
      const validOrders = page.items.filter(
        (o) => o.status !== 'Cancelled' && o.status !== 'Refunded'
      );
      setUserOrderStats({
        count: validOrders.length,
        totalSpend: validOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0),
      });
    } catch {
      // Non-blocking fallback
    }
  }, []);

  const voucherViewer: VoucherViewerContext = useMemo(
    () => ({
      isSignedIn: Boolean(user),
      orderCount: userOrderStats.count,
      userRank: computeCustomerRank(userOrderStats.totalSpend, profile?.rank).name,
    }),
    [user, userOrderStats.count, userOrderStats.totalSpend, profile?.rank]
  );

  useEffect(() => {
    if (appliedCoupon && !isCouponVisibleToUser(appliedCoupon, voucherViewer)) {
      setAppliedCoupon(null);
    }
  }, [appliedCoupon, voucherViewer]);

  // Auth listener & Admin bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthError('');
      if (!u) {
        setIsAdmin(false);
        setIsApprovedMerchantUser(false);
        setCurrentAdminUser(null);
        setProfile(null);
        setUserOrderStats({ count: 0, totalSpend: 0 });
        setAuthReady(true);
        return;
      }

      const isRootAdmin = Boolean(u.emailVerified && u.email === BOOTSTRAPPED_ADMIN_EMAIL);
      let adminFlag = isRootAdmin;
      let merchantFlag = false;
      let staffRecord: AdminUser | null = isRootAdmin
        ? {
            uid: u.uid,
            email: u.email || BOOTSTRAPPED_ADMIN_EMAIL,
            name: u.displayName || 'Super Admin',
            role: 'Super Admin',
            permissions: ['View', 'Create', 'Edit', 'Delete', 'Approve', 'Export'],
            active: true,
          }
        : null;
      if (!adminFlag && u.emailVerified) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', u.uid));
          if (adminSnap.exists() && adminSnap.data().active === true) {
            adminFlag = true;
            staffRecord = adminSnap.data() as AdminUser;
          }
        } catch {
          // Not an admin
        }
      }
      if (u.emailVerified) {
        try {
          const merchantSnap = await getDoc(doc(db, 'merchants', u.uid));
          if (merchantSnap.exists() && merchantSnap.data().status === 'approved') {
            merchantFlag = true;
          }
        } catch {
          // Not a merchant
        }
      }
      setIsAdmin(adminFlag);
      setIsApprovedMerchantUser(merchantFlag);
      setCurrentAdminUser(staffRecord);
      setAuthReady(true);

      await Promise.all([refreshProfile(u), refreshUserOrderStats(u.uid)]);

      if (adminFlag) {
        try {
          await seedStorefrontData(false);
        } catch {
          // Safe if already seeded or transient offline
        }
      }
    });
    return () => unsub();
  }, [refreshProfile, refreshUserOrderStats]);

  // Bounded & On-Demand Firestore Storefront Loading (eliminates unbounded full-collection reads)
  useEffect(() => {
    const catQ = isAdmin
      ? query(collection(db, 'categories'), limit(40))
      : query(collection(db, 'categories'), where('active', '==', true), limit(40));
    const prodQ = isAdmin
      ? query(collection(db, 'products'), orderBy('createdAt', 'desc'), limit(90))
      : query(
          collection(db, 'products'),
          where('published', '==', true),
          orderBy('createdAt', 'desc'),
          limit(80)
        );
    const bannerQ = isAdmin
      ? query(collection(db, 'banners'), limit(20))
      : query(collection(db, 'banners'), where('active', '==', true), limit(20));
    const couponQ = isAdmin
      ? query(collection(db, 'coupons'), limit(30))
      : query(collection(db, 'coupons'), where('active', '==', true), limit(30));
    const blogQ = isAdmin
      ? query(collection(db, 'blogs'), limit(30))
      : query(collection(db, 'blogs'), where('published', '==', true), limit(30));
    const merchantQ = isAdmin
      ? query(collection(db, 'merchants'), limit(50))
      : query(collection(db, 'merchants'), where('status', '==', 'approved'), limit(50));

    let active = true;
    const loadSemiStaticCollections = async () => {
      try {
        const [catSnap, merchantSnap, bannerSnap, couponSnap, blogSnap] = await Promise.all([
          getDocs(catQ),
          getDocs(merchantQ),
          getDocs(bannerQ),
          getDocs(couponQ),
          getDocs(blogQ),
        ]);
        if (!active) return;
        setDbCategories(catSnap.docs.map((d) => d.data() as Category));
        setDbMerchants(merchantSnap.docs.map((d) => d.data() as Merchant));
        setDbBanners(bannerSnap.docs.map((d) => d.data() as Banner));
        setDbCoupons(couponSnap.docs.map((d) => d.data() as Coupon));
        setDbBlogs(blogSnap.docs.map((d) => d.data() as BlogPost));
      } catch (err) {
        console.warn('Bounded storefront read warning:', err);
      }
    };
    void loadSemiStaticCollections();

    const unsubs = [
      onSnapshot(
        prodQ,
        (s) => setDbProducts(s.docs.map((d) => d.data() as Product)),
        (err) => console.warn('Products listener warning:', err)
      ),
      onSnapshot(
        doc(db, 'settings', 'storefront'),
        (s) => {
          if (s.exists()) setDbSettings(s.data() as StoreSettings);
        },
        (err) => console.warn('Settings listener warning:', err)
      ),
    ];

    if (isAdmin && view === 'admin') {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'batches'), limit(60)),
          (s) => setDbBatches(s.docs.map((d) => d.data() as ProductBatch)),
          (err) => console.warn('Admin batches listener warning:', err)
        ),
        onSnapshot(
          query(collection(db, 'product_media'), limit(120)),
          (s) => setDbProductMedia(s.docs.map((d) => d.data() as ProductMedia)),
          (err) => console.warn('Admin product_media listener warning:', err)
        ),
        onSnapshot(
          query(collection(db, 'reviews'), orderBy('createdAt', 'desc'), limit(60)),
          (s) => setDbReviews(s.docs.map((d) => d.data() as ProductReview)),
          (err) => console.warn('Admin reviews listener warning:', err)
        ),
        onSnapshot(
          query(collection(db, 'customer_review_media'), limit(60)),
          (s) => setDbReviewMedia(s.docs.map((d) => d.data() as CustomerReviewMedia)),
          (err) => console.warn('Admin review_media listener warning:', err)
        )
      );
    }

    return () => {
      active = false;
      unsubs.forEach((u) => u());
    };
  }, [isAdmin, view]);

  // On-demand product media, reviews & batch loader when viewing a product or quick-view modal
  const activeInspectProductId =
    view === 'product' && selectedProduct
      ? selectedProduct.id
      : quickViewProduct?.id || null;

  useEffect(() => {
    if (!activeInspectProductId) return;
    let active = true;
    const loadOnDemandProductExtras = async () => {
      try {
        const [mediaSnap, revSnap, revMediaSnap, batchSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, 'product_media'),
              where('product_id', '==', activeInspectProductId),
              orderBy('display_order', 'asc'),
              limit(25)
            )
          ),
          getDocs(
            query(
              collection(db, 'reviews'),
              where('productId', '==', activeInspectProductId),
              where('approved', '==', true),
              orderBy('createdAt', 'desc'),
              limit(20)
            )
          ),
          getDocs(
            query(
              collection(db, 'customer_review_media'),
              where('product_id', '==', activeInspectProductId),
              where('approval_status', '==', 'approved'),
              limit(20)
            )
          ),
          getDocs(
            query(
              collection(db, 'batches'),
              where('productId', '==', activeInspectProductId),
              limit(5)
            )
          ),
        ]);
        if (!active) return;
        setDbProductMedia(mediaSnap.docs.map((d) => d.data() as ProductMedia));
        setDbReviews(revSnap.docs.map((d) => d.data() as ProductReview));
        setDbReviewMedia(revMediaSnap.docs.map((d) => d.data() as CustomerReviewMedia));
        if (!batchSnap.empty) {
          setDbBatches(batchSnap.docs.map((d) => d.data() as ProductBatch));
        }
      } catch (err) {
        console.warn('On-demand product detail load warning:', err);
      }
    };
    void loadOnDemandProductExtras();
    return () => {
      active = false;
    };
  }, [activeInspectProductId]);

  // On-demand traceability batch list when opening /trace
  useEffect(() => {
    if (view !== 'trace') return;
    let active = true;
    getDocs(query(collection(db, 'batches'), limit(30)))
      .then((snap) => {
        if (active && !snap.empty) {
          setDbBatches(snap.docs.map((d) => d.data() as ProductBatch));
        }
      })
      .catch((err) => console.warn('Traceability batch load warning:', err));
    return () => {
      active = false;
    };
  }, [view]);

  // Effective Storefront Collections (surface 60+ organic catalog cleanly & ensure crisp studio category photos)
  const categories = useMemo(() => {
    const seedById = new Map(SEED_CATEGORIES.map((c) => [c.id, c]));
    const normalizeCategoryImage = (cat: Category): Category => {
      const seedImg = seedById.get(cat.id)?.image || SEED_CATEGORIES[0].image;
      const img = (cat.image || '').trim();
      const isWeakOrLegacy =
        !img ||
        img.startsWith('data:image/svg') ||
        /unsplash\.com|picsum\.photos|placeholder\.com|via\.placeholder/i.test(img);
      return isWeakOrLegacy ? { ...cat, image: seedImg } : cat;
    };

    const byOrder = (list: Category[]) =>
      [...list].sort((a, b) => (Number(a.displayOrder) || 999) - (Number(b.displayOrder) || 999));

    if (dbCategories.length === 0) return byOrder(SEED_CATEGORIES);
    if (dbSettings?.catalogSeedVersion === 'v2-54') {
      return byOrder(dbCategories.map(normalizeCategoryImage));
    }
    const byId = new Map(SEED_CATEGORIES.map((c) => [c.id, c]));
    dbCategories.forEach((c) => byId.set(c.id, normalizeCategoryImage(c)));
    return byOrder(Array.from(byId.values()));
  }, [dbCategories, dbSettings?.catalogSeedVersion]);

  const baseProducts = useMemo(() => {
    if (dbProducts.length === 0) return SEED_PRODUCTS;
    if (dbSettings?.catalogSeedVersion === 'v2-54') return dbProducts;
    const byId = new Map(SEED_PRODUCTS.map((p) => [p.id, p]));
    dbProducts.forEach((p) => byId.set(p.id, p));
    return Array.from(byId.values());
  }, [dbProducts, dbSettings?.catalogSeedVersion]);

  const effectiveMerchants = useMemo(() => {
    const byId = new Map<string, Merchant>(
      SEED_MERCHANTS.map((m) => [m.id, m as unknown as Merchant])
    );
    dbMerchants.forEach((m) => {
      if (m.status === 'approved') byId.set(m.id, m);
    });
    return Array.from(byId.values());
  }, [dbMerchants]);
  const products = useMemo(() => {
    if (dbProductMedia.length === 0) return baseProducts;
    return baseProducts.map((prod) => {
      const items = dbProductMedia
        .filter((m) => m.product_id === prod.id)
        .sort((a, b) => a.display_order - b.display_order);
      if (items.length === 0) return prod;
      const imgs = items.filter((m) => !isVideoMediaType(m.media_type));
      const vids = items.filter((m) => isVideoMediaType(m.media_type));
      const orderedUrls = [
        ...imgs.filter((m) => m.is_main),
        ...imgs.filter((m) => !m.is_main),
      ].map((m) => m.variants?.detail || m.file_url);
      const featuredVid = vids.find((v) => v.is_featured) || vids[0];
      return {
        ...prod,
        ...(orderedUrls.length > 0 ? { images: orderedUrls } : {}),
        videoCount: vids.length || prod.videoCount,
        ...(featuredVid ? { videoUrl: featuredVid.file_url } : {}),
      };
    });
  }, [baseProducts, dbProductMedia]);
  const batches = dbBatches.length > 0 ? dbBatches : SEED_BATCHES;
  const banners = useMemo(() => {
    if (dbBanners.length === 0) return SEED_BANNERS;
    return dbBanners.map((b) => {
      if (b.id === 'banner-hero-1' && (b.image === IMG_BANNER_PANTRY || b.image === IMG_HERO)) {
        return { ...b, image: IMG_HUNTER_HONEY };
      }
      if (b.id === 'banner-hero-2' && !b.image) {
        return { ...b, image: IMG_HUNTER_GUR };
      }
      if (b.id === 'banner-hero-3' && b.image === IMG_CHUADANGA_CRAFT) {
        return { ...b, image: IMG_HUNTER_GUR };
      }
      if (b.id === 'banner-hero-4' && b.image === IMG_HERO) {
        return { ...b, image: IMG_HUNTER_PANTRY };
      }
      return b;
    });
  }, [dbBanners]);
  const coupons = dbCoupons.length > 0 ? dbCoupons : SEED_COUPONS;
  const blogs = dbBlogs.length > 0 ? dbBlogs : SEED_BLOGS;
  const reviews = dbReviews.length > 0 ? dbReviews : SEED_REVIEWS;
  const rawSettings = dbSettings || SEED_SETTINGS;
  const legacyWa = rawSettings.whatsappNumber;
  const effectiveWaNumber =
    !rawSettings.whatsappAutomation?.businessNumber &&
    (!legacyWa || legacyWa === '8801711000313' || legacyWa === '8801770241803')
      ? '8801918335661'
      : legacyWa || '8801918335661';
  const settings: StoreSettings =
    rawSettings.whatsappNumber === effectiveWaNumber
      ? rawSettings
      : { ...rawSettings, whatsappNumber: effectiveWaNumber };
  const activeTheme = useMemo(() => {
    if (dbSettings?.theme) {
      return { ...DEFAULT_THEME_SETTINGS, ...dbSettings.theme };
    }
    if (cachedTheme) {
      return { ...DEFAULT_THEME_SETTINGS, ...cachedTheme };
    }
    return { ...DEFAULT_THEME_SETTINGS, ...(settings.theme || {}) };
  }, [dbSettings, cachedTheme, settings.theme]);
  const isDarkMode = userDarkOverride !== null ? userDarkOverride : activeTheme.darkMode;

  useEffect(() => {
    const root = document.documentElement;
    applyOfferTopUpPaletteToRoot(activeTheme.primaryColor || '#16A34A', {
      secondaryColor: activeTheme.secondaryColor || '#15803D',
      accentColor: activeTheme.accentColor || '#F59E0B',
      canvasColor: activeTheme.canvasColor,
      surfaceColor: activeTheme.surfaceColor,
      isDarkMode,
      buttonStyle: activeTheme.buttonStyle,
    });

    const radiusMap = {
      rounded: '0.5rem',
      pill: '9999px',
      sharp: '0.25rem',
    };
    root.style.setProperty('--ku-btn-radius', radiusMap[activeTheme.buttonStyle] || '0.5rem');

    const fontPairs = {
      'poppins-inter': {
        display: '"Poppins", "Hind Siliguri", system-ui, sans-serif',
        body: '"Plus Jakarta Sans", "Noto Sans Bengali", system-ui, sans-serif',
      },
      'dm-sans-inter': {
        display: '"DM Sans", "Hind Siliguri", system-ui, sans-serif',
        body: '"DM Sans", "Noto Sans Bengali", system-ui, sans-serif',
      },
      editorial: {
        display: '"Fraunces", "Hind Siliguri", Georgia, serif',
        body: '"Plus Jakarta Sans", "DM Sans", "Noto Sans Bengali", system-ui, sans-serif',
      },
    };
    const chosenFonts = fontPairs[activeTheme.typography] || fontPairs.editorial;
    root.style.setProperty('--ku-font-display', chosenFonts.display);
    root.style.setProperty('--ku-font-body', chosenFonts.body);

    if (isDarkMode) {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
    } else {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
    }

    const fav = document.getElementById('ku-dynamic-favicon') as HTMLLinkElement | null;
    if (fav && activeTheme.faviconUrl) {
      fav.href = resolveAppAssetUrl(activeTheme.faviconUrl) || activeTheme.faviconUrl;
    }

    const themeMeta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    if (themeMeta) {
      themeMeta.content = activeTheme.primaryColor || '#16A34A';
    }

    if (dbSettings) {
      writeCachedThemeSnapshot(activeTheme, isDarkMode);
    }
  }, [activeTheme, isDarkMode, dbSettings]);

  const toggleDarkMode = () => {
    const next = !isDarkMode;
    setUserDarkOverride(next);
    try {
      localStorage.setItem('ku_dark_mode', String(next));
    } catch {
      // Ignore storage error
    }
  };

  // Cart & Wishlist Actions
  const addToCart = (product: Product, variant: ProductVariant, qty = 1) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id && i.variant.id === variant.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], variant, quantity: Math.min(999, next[idx].quantity + qty) };
        return next;
      }
      return [...prev, { product, variant, quantity: qty }];
    });
    setCartOpen(true);
  };

  const buyNow = (product: Product, variant: ProductVariant, qty = 1) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id && i.variant.id === variant.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], variant, quantity: Math.min(999, next[idx].quantity + qty) };
        return next;
      }
      return [...prev, { product, variant, quantity: qty }];
    });
    setCartOpen(false);
    setCheckoutInitialStep('checkout');
    navigate('checkout');
  };

  const updateCartQty = (productId: string, variantId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId && item.variant.id === variantId
            ? { ...item, quantity: Math.max(0, Math.min(999, item.quantity + delta)) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const changeCartVariant = (productId: string, oldVariantId: string, newVariant: ProductVariant) => {
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId && item.variant.id === oldVariantId
          ? { ...item, variant: newVariant }
          : item
      )
    );
  };

  const removeCartItem = (productId: string, variantId: string) => {
    setCart((prev) =>
      prev.filter((item) => !(item.product.id === productId && item.variant.id === variantId))
    );
  };

  const toggleCompare = (product: Product) => {
    setCompareIds((prev) => {
      if (prev.includes(product.id)) {
        return prev.filter((id) => id !== product.id);
      }
      const next = prev.length >= 2 ? [prev[1], product.id] : [...prev, product.id];
      if (next.length === 2) {
        setCompareModalOpen(true);
      }
      return next;
    });
  };

  const toggleWishlist = async (productId: string) => {
    const next = wishlist.includes(productId)
      ? wishlist.filter((id) => id !== productId)
      : [...wishlist, productId];
    setWishlist(next);
    if (user) {
      try {
        await updateCustomerProfileFields(user.uid, { wishlist: next });
      } catch {
        // Local wishlist already updated
      }
    }
  };

  const formatAuthError = (err: unknown, fallback: string): string => {
    const raw = err instanceof Error ? err.message : String(err || '');
    if (raw.includes('auth/operation-not-allowed')) {
      return 'Email/Password sign-in is not enabled yet in Firebase Console (Authentication -> Sign-in method). Please enable Email/Password there or click "Continue with Google" above.';
    }
    if (
      raw.includes('auth/invalid-credential') ||
      raw.includes('auth/wrong-password') ||
      raw.includes('auth/user-not-found')
    ) {
      return 'Invalid email or password. Please check your credentials and try again.';
    }
    if (raw.includes('auth/email-already-in-use')) {
      return 'An account with this email already exists. Please sign in instead.';
    }
    if (raw.includes('auth/weak-password')) {
      return 'Password should be at least 6 characters.';
    }
    if (raw.includes('auth/too-many-requests')) {
      return 'Too many attempts. Please wait a moment and try again.';
    }
    if (raw.includes('auth/popup-closed-by-user')) {
      return 'Google sign-in popup was closed before finishing.';
    }
    return raw || fallback;
  };

  const handleGoogleSignIn = async (): Promise<boolean> => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (err) {
      setAuthError(formatAuthError(err, 'Google sign-in was cancelled or blocked.'));
      return false;
    }
  };

  const handleSignIn = () => {
    void handleGoogleSignIn();
  };

  const handleEmailSignIn = async (
    email: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    setAuthError('');
    try {
      await signInWithEmailAndPassword(auth, email, password);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatAuthError(err, 'Unable to sign in.') };
    }
  };

  const handleEmailRegister = async (
    fullName: string,
    email: string,
    password: string
  ): Promise<{ ok: boolean; error?: string; message?: string }> => {
    setAuthError('');
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (cred.user && fullName) {
        await updateProfile(cred.user, { displayName: fullName });
      }
      if (cred.user && !cred.user.emailVerified) {
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Non-blocking verification email
        }
      }
      return {
        ok: true,
        message: 'Account created successfully! Redirecting to your account...',
      };
    } catch (err) {
      return { ok: false, error: formatAuthError(err, 'Unable to create account.') };
    }
  };

  const handlePasswordReset = async (
    email: string
  ): Promise<{ ok: boolean; error?: string; message?: string }> => {
    setAuthError('');
    try {
      await sendPasswordResetEmail(auth, email);
      return {
        ok: true,
        message: `Password reset link sent to ${email}. Check your inbox or spam folder.`,
      };
    } catch (err) {
      return { ok: false, error: formatAuthError(err, 'Unable to send reset email.') };
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  useEffect(() => {
    if (authReady && user && (view === 'login' || view === 'register')) {
      navigate('account');
    }
  }, [authReady, user, view, navigate]);

  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);
  const recentlyViewed = recentlyViewedIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));

  const hiddenMerchantIds = useMemo(() => {
    const hidden = new Set<string>();
    dbMerchants.forEach((m) => {
      if (m.status !== 'approved' || m.productsHidden) {
        hidden.add(m.id);
      }
    });
    return hidden;
  }, [dbMerchants]);

  const publishedProducts = useMemo(
    () =>
      products.filter(
        (p) => p.published && (!p.merchantId || !hiddenMerchantIds.has(p.merchantId))
      ),
    [products, hiddenMerchantIds]
  );
  const activeBanners = useMemo(() => {
    const list = banners.filter((b) => b.active);
    return list.length > 0 ? list : SEED_BANNERS;
  }, [banners]);
  const heroBanner = activeBanners[heroSlideIdx % activeBanners.length] || SEED_BANNERS[0];

  useEffect(() => {
    if (activeBanners.length <= 1) return;
    const id = window.setInterval(() => {
      setHeroSlideIdx((i) => (i + 1) % activeBanners.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [activeBanners.length]);

  const sortedCategories = useMemo(
    () =>
      categories
        .filter((c) => c.active)
        .sort((a, b) => a.displayOrder - b.displayOrder),
    [categories]
  );

  const flashDealProducts = useMemo(() => {
    return publishedProducts
      .filter((p) => p.regularPrice > p.salePrice)
      .sort((a, b) => (b.regularPrice - b.salePrice) / b.regularPrice - (a.regularPrice - a.salePrice) / a.regularPrice)
      .slice(0, 6);
  }, [publishedProducts]);

  const featuredProducts = useMemo(() => {
    const feat = publishedProducts.filter((p) => p.featured);
    return (feat.length >= 5 ? feat : publishedProducts).slice(0, 10);
  }, [publishedProducts]);

  const categoryShowcases = useMemo(() => {
    return sortedCategories
      .slice(0, 8)
      .map((cat) => ({
        category: cat,
        items: publishedProducts.filter((p) => p.categoryId === cat.id).slice(0, 5),
      }))
      .filter((row) => row.items.length > 0);
  }, [sortedCategories, publishedProducts]);

  const searchSuggestions = useMemo(() => {
    const q = headerSearch.trim().toLowerCase();
    if (q.length < 2) return [];
    return publishedProducts
      .filter((p) =>
        `${p.name} ${p.bengaliName || ''} ${p.categoryName || ''} ${(p.tags || []).join(' ')}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 5);
  }, [headerSearch, publishedProducts]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of publishedProducts) {
      counts[p.categoryId] = (counts[p.categoryId] || 0) + 1;
    }
    return counts;
  }, [publishedProducts]);

  const sections = {
    ...(SEED_SETTINGS.homepageSections || {}),
    ...(settings.homepageSections || {}),
  };

  const openRfqModal = (prefillProduct?: Product, prefillQty?: number) => {
    setRfqBuyerName(profile?.name || user?.displayName || '');
    setRfqBuyerPhone(profile?.phone || '');
    setRfqProductName(prefillProduct?.name || '');
    setRfqCategoryId(prefillProduct?.categoryId || categories[0]?.id || 'cat-honey');
    setRfqQty(prefillQty || prefillProduct?.moq || 10);
    setRfqUnit(prefillProduct?.unitLabel || 'kg');
    setRfqTargetPrice(prefillProduct?.wholesalePrice ? String(prefillProduct.wholesalePrice) : '');
    setRfqNotes('');
    setRfqNotice('');
    setRfqModalOpen(true);
  };

  const handleRfqSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rfqBuyerName.trim().length < 2 || rfqBuyerPhone.trim().length < 6 || rfqProductName.trim().length < 2) {
      setRfqNotice('Please fill your name, phone number, and required organic product.');
      return;
    }
    setRfqBusy(true);
    setRfqNotice('');
    try {
      await submitRfqRequest({
        userId: user?.uid || 'guest',
        buyerName: rfqBuyerName.trim(),
        buyerPhone: rfqBuyerPhone.trim(),
        district: rfqDistrict,
        productName: rfqProductName.trim(),
        categoryId: rfqCategoryId || undefined,
        quantity: Math.max(1, Number(rfqQty) || 10),
        unit: rfqUnit.trim() || 'kg',
        targetPrice: rfqTargetPrice ? Number(rfqTargetPrice) : undefined,
        notes: rfqNotes.trim() || undefined,
      });
      setRfqNotice('RFQ submitted! Verified organic suppliers will quote you shortly.');
      setTimeout(() => setRfqModalOpen(false), 1800);
    } catch (err) {
      setRfqNotice(err instanceof Error ? err.message : 'Unable to submit RFQ.');
    } finally {
      setRfqBusy(false);
    }
  };

  // Dedicated Standalone Merchandise Board Console (/merchant)
  if (view === 'merchant') {
    return (
      <MerchantDashboard
        user={user}
        categories={categories}
        isAdmin={isAdmin}
        whatsappNumber={settings.whatsappNumber}
        onSignIn={handleSignIn}
        onOpenAdmin={isAdmin ? () => navigate('admin') : undefined}
        onExitMerchant={() => navigate('home')}
      />
    );
  }

  // Admin Gate & Console
  if (view === 'admin') {
    if (!authReady) {
      return (
        <div className="min-h-screen bg-[var(--ku-bg)] flex items-center justify-center p-6 text-sm text-[var(--ku-muted)]">
          Verifying administrator session...
        </div>
      );
    }

    if (!user) {
      return (
        <div className="min-h-screen bg-[var(--ku-bg)] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[var(--ku-card)] border border-[var(--ku-border)] rounded-2xl p-8 text-center space-y-5 shadow-sm">
            <Shield className="h-10 w-10 text-[var(--ku-primary)] mx-auto" />
            <div className="space-y-1.5">
              <h1 className="text-2xl font-display font-semibold text-[var(--ku-text)]">
                Super Admin Console
              </h1>
              <p className="text-sm text-[var(--ku-muted)]">
                Sign in with your verified administrator Google account to manage products, orders, batches, and store configuration.
              </p>
            </div>
            {authError && <p className="text-xs text-rose-700">{authError}</p>}
            <button
              type="button"
              onClick={handleSignIn}
              className="w-full py-3 rounded-lg text-white text-sm font-semibold hover:opacity-95 shadow-sm"
              style={{ background: 'var(--ku-gradient-primary)' }}
            >
              Sign in with Google
            </button>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="text-xs font-medium text-[var(--ku-muted)] hover:text-[var(--ku-text)]"
            >
              ← Return to Storefront
            </button>
          </div>
        </div>
      );
    }

    if (!isAdmin) {
      return (
        <div className="min-h-screen bg-[var(--ku-bg)] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[var(--ku-card)] border border-[var(--ku-border)] rounded-2xl p-8 text-center space-y-4">
            <Shield className="h-10 w-10 text-rose-600 mx-auto" />
            <h1 className="text-xl font-display font-semibold text-[var(--ku-text)]">
              Administrator Access Required
            </h1>
            <p className="text-sm text-[var(--ku-muted)]">
              Signed in as <strong className="text-[var(--ku-text)]">{user.email}</strong>. This account does not have Super Admin or Staff privileges.
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('home')}
                className="flex-1 py-2.5 rounded-lg text-white text-xs font-semibold hover:opacity-95"
                style={{ background: 'var(--ku-gradient-primary)' }}
              >
                Back to Store
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="flex-1 py-2.5 rounded-lg border border-[var(--ku-border)] text-xs font-semibold text-[var(--ku-text)]"
              >
                Switch Account
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <AdminDashboard
        products={products}
        categories={categories}
        batches={batches}
        banners={banners}
        coupons={coupons}
        blogs={blogs}
        reviews={reviews}
        productMedia={dbProductMedia}
        reviewMedia={dbReviewMedia}
        settings={settings}
        currentAdminUser={currentAdminUser}
        initialEditProduct={adminInitialEditProduct}
        onClearInitialEditProduct={() => setAdminInitialEditProduct(null)}
        onExitAdmin={() => navigate('home')}
      />
    );
  }

  // Maintenance Mode Gate for non-admins
  if (settings.maintenanceMode && !isAdmin) {
    return (
      <div className="min-h-screen bg-[var(--ku-bg)] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-[var(--ku-card)] border border-[var(--ku-border)] rounded-2xl p-8 text-center space-y-5">
          <Leaf className="h-10 w-10 text-[var(--ku-primary)] mx-auto" />
          <h1 className="text-3xl font-display font-semibold text-[var(--ku-text)]">
            {settings.storeName}
          </h1>
          <p className="text-sm text-[var(--ku-muted)] leading-relaxed">
            Our harvest storefront is undergoing scheduled inventory updates and will reopen shortly. For urgent orders, call{' '}
            <strong className="font-mono text-[var(--ku-text)]">{settings.contactPhone}</strong>.
          </p>
          <button
            type="button"
            onClick={() => navigate('admin')}
            className="text-xs font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:underline"
          >
            Store Admin Access →
          </button>
        </div>
      </div>
    );
  }

  const handleHeaderSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchFocused(false);
    navigate('shop', { categoryId: 'all', search: headerSearch.trim() });
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip flex flex-col bg-[var(--ku-bg)] dark:bg-[#0B1117] text-[#081149] dark:text-slate-100 antialiased pb-20 md:pb-0">
      {/* OfferTopUp Brand Opener Splash Animation (Dynamic Site Color / Green Ready) */}
      {openerVisible && (
        <div
          aria-hidden="true"
          className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[var(--ku-bg)] dark:bg-[#0B1117] transition-opacity duration-300 pointer-events-none ${
            openerFading ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <div
            className="absolute inset-0 opacity-15"
            style={{
              background:
                'radial-gradient(circle at 50% 44%, var(--ku-primary) 0%, transparent 58%)',
            }}
          />
          <div className="ku-opener-card relative flex flex-col items-center gap-4 px-6 text-center">
            <div className="relative flex items-center justify-center">
              <span
                className="ku-opener-ring absolute h-24 w-24 rounded-[26px] border-2"
                style={{ borderColor: 'var(--ku-primary)' }}
              />
              <div
                className="relative grid h-20 w-20 place-items-center overflow-hidden rounded-[22px] text-white shadow-xl"
                style={{ background: 'var(--ku-gradient-primary)' }}
              >
                <span className="ku-opener-shine-sweep pointer-events-none absolute inset-y-0 w-10 bg-white/30 blur-[1px]" />
                {activeTheme.logoUrl ? (
                  <img
                    src={activeTheme.logoUrl}
                    alt={settings.storeName}
                    className="h-12 w-12 object-contain"
                  />
                ) : (
                  <Leaf className="h-10 w-10" />
                )}
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-lg sm:text-xl font-black tracking-tight text-[#081149] dark:text-white">
                {settings.storeName}
              </p>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                100% Pure Organic Marketplace
              </p>
            </div>
            <div className="h-1.5 w-40 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="ku-opener-bar-fill h-full w-full rounded-full"
                style={{ background: 'var(--ku-gradient-primary)' }}
              />
            </div>
          </div>
        </div>
      )}

      {/* OfferTopUp Frosted-Glass Sticky Navbar */}
      <nav className="sticky top-0 z-40 border-b border-[#e3e6ed] dark:border-slate-800 bg-white/80 dark:bg-[#111923]/85 backdrop-blur-md no-print">
        <div className="max-w-[1280px] w-full mx-auto px-4">
          <div className="relative flex min-h-16 md:min-h-[68px] items-center justify-between gap-2 sm:gap-3">
            {/* Left: Menu Trigger + OfferTopUp Style Brand Mark */}
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 overflow-hidden">
              <button
                type="button"
                onClick={() => setMenuDrawerOpen(true)}
                aria-label="Categories & Menu"
                className="grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-xl bg-[var(--ku-primary-soft)] dark:bg-white/10 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] transition hover:bg-[var(--ku-primary)] hover:text-white active:scale-95"
              >
                <Menu className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => navigate('home')}
                className="flex items-center gap-2 sm:gap-2.5 text-left min-w-0 flex-1 overflow-hidden focus-visible:outline-none"
              >
                {activeTheme.logoUrl ? (
                  <img
                    src={activeTheme.logoUrl}
                    alt={settings.storeName}
                    className="h-9 w-9 sm:h-10 sm:w-10 rounded-[12px] sm:rounded-[14px] object-contain shrink-0"
                  />
                ) : (
                  <span
                    className="grid h-9 w-9 sm:h-10 sm:w-10 rounded-[12px] sm:rounded-[14px] text-white place-items-center shrink-0 shadow-sm"
                    style={{
                      background: 'var(--ku-gradient-primary)',
                    }}
                  >
                    <Leaf className="h-4 w-4 sm:h-5 sm:w-5" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <span className="block text-[15px] sm:text-lg font-extrabold tracking-tight text-[#081149] dark:text-white leading-tight truncate">
                    {settings.storeName}
                  </span>
                  <span className="hidden sm:block text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                    100% Pure Organic Retail &amp; Wholesale
                  </span>
                </div>
              </button>
            </div>

            {/* Center: Search Bar + Quick Links */}
            <div className="mx-2 hidden max-w-md flex-1 relative md:block min-w-0">
              <form
                onSubmit={handleHeaderSearchSubmit}
                className="flex items-center gap-2 rounded-xl border border-[#dfe3ef] dark:border-slate-700 bg-[#f7f8fc] dark:bg-slate-900 px-3 py-1.5 focus-within:border-[var(--ku-primary)] focus-within:bg-white transition"
              >
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  type="text"
                  value={headerSearch}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => setHeaderSearch(e.target.value)}
                  placeholder="খাঁটি মধু, খেজুর গুড়, ঘি, তেল খুঁজুন..."
                  className="min-w-0 flex-1 bg-transparent text-sm text-slate-700 dark:text-slate-100 outline-none placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  aria-label="Search"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white transition hover:opacity-90"
                  style={{ backgroundColor: 'var(--ku-primary, #16a34a)' }}
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
              </form>

              {searchFocused && searchSuggestions.length > 0 && (
                <div className="absolute inset-x-0 top-full mt-2 bg-white dark:bg-[#111923] border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden z-50">
                  {searchSuggestions.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onMouseDown={() => {
                        setHeaderSearch('');
                        navigate('product', { product: p });
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-[var(--ku-primary-soft)] dark:hover:bg-slate-800/70 border-b border-slate-100 dark:border-slate-800 last:border-b-0"
                    >
                      <div className="h-9 w-9 rounded-lg overflow-hidden shrink-0 bg-slate-100">
                        <ResilientImage src={p.images?.[0]} alt={p.name} className="h-full w-full object-cover" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold truncate">{p.name}</p>
                        <p className="text-[11px] text-slate-500 truncate">{p.categoryName}</p>
                      </div>
                      <span className="text-xs font-black tabular-nums text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                        ৳{p.salePrice.toLocaleString()}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Navigation Links, Theme Toggle, Cart, & OfferTopUp Dynamic Login */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 py-2">
              <button
                type="button"
                onClick={() => navigate('shop', { categoryId: 'all' })}
                className="hidden lg:inline-flex items-center px-2.5 py-1.5 rounded-lg text-[13px] font-bold text-slate-700 dark:text-slate-200 hover:bg-[var(--ku-primary-soft)] dark:hover:bg-slate-800 hover:text-[var(--ku-primary)] transition whitespace-nowrap"
              >
                All Organic
              </button>
              <button
                type="button"
                onClick={() => navigate('track')}
                className="hidden lg:inline-flex items-center px-2.5 py-1.5 rounded-lg text-[13px] font-bold text-slate-700 dark:text-slate-200 hover:bg-[var(--ku-primary-soft)] dark:hover:bg-slate-800 hover:text-[var(--ku-primary)] transition whitespace-nowrap"
              >
                Track Order
              </button>

              <button
                type="button"
                onClick={toggleDarkMode}
                aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                className="hidden sm:grid h-9 w-9 place-items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                {isDarkMode ? <Sun className="h-4 w-4 text-[#F56B01]" /> : <Moon className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => setCartOpen(true)}
                aria-label="Shopping Cart"
                className="relative grid h-9 w-9 place-items-center rounded-lg bg-[var(--ku-primary-soft)] dark:bg-white/10 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] transition hover:bg-[var(--ku-primary)] hover:text-white"
              >
                <ShoppingCart className="h-4 w-4" />
                {cartCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 h-4 min-w-4 px-1 rounded-full bg-[#F56B01] text-white text-[10px] font-black flex items-center justify-center tabular-nums">
                    {cartCount}
                  </span>
                )}
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigate('admin')}
                  className="hidden md:inline-flex items-center gap-1 rounded-md border border-[var(--ku-primary-soft-border)] bg-[var(--ku-primary-soft)] text-[var(--ku-primary-dark)] dark:bg-white/10 dark:border-white/15 dark:text-[var(--ku-primary-light)] h-9 px-2.5 text-xs font-bold hover:opacity-90 transition whitespace-nowrap"
                >
                  <Shield className="h-3.5 w-3.5" />
                  Admin
                </button>
              )}

              {canAccessMerchantBoard && (
                <button
                  type="button"
                  onClick={() => navigate('merchant')}
                  className="hidden md:inline-flex items-center gap-1.5 whitespace-nowrap rounded-md text-xs font-bold border border-[#dfe3ef] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#081149] dark:text-slate-100 hover:border-[var(--ku-primary)] h-9 px-3 transition"
                >
                  <Store className="h-3.5 w-3.5 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]" />
                  Merchant
                </button>
              )}

              {user ? (
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => navigate('account')}
                    className="inline-flex items-center gap-1.5 rounded-full px-3 sm:px-3.5 h-9 text-xs font-extrabold text-white shadow-sm hover:opacity-95 transition whitespace-nowrap tabular-nums"
                    style={{ background: 'var(--ku-gradient-primary)' }}
                    aria-label="Open Wallet and Profile"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    <span>{(profile?.walletBalance || 0).toLocaleString()}৳</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('account')}
                    aria-label="My Account"
                    className="relative h-9 w-9 rounded-full border-2 border-[color-mix(in_srgb,var(--ku-primary)_35%,white)] dark:border-slate-700 overflow-hidden bg-[var(--ku-primary-soft)] shrink-0 shadow-xs transition hover:scale-105"
                  >
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName || 'Account'}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span
                        className="grid h-full w-full place-items-center text-xs font-black text-white"
                        style={{ background: 'var(--ku-gradient-primary)' }}
                      >
                        {(profile?.name || user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                      </span>
                    )}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('login')}
                  className="hidden md:inline-flex items-center justify-center whitespace-nowrap rounded-md text-xs sm:text-sm font-bold text-white shadow-sm hover:opacity-95 h-9 px-4 sm:px-5 transition shrink-0"
                  style={{
                    backgroundColor: 'var(--ku-primary, #16a34a)',
                    border: '2px solid var(--ku-primary, #16a34a)',
                  }}
                >
                  লগইন
                </button>
              )}
            </div>
          </div>

          {/* Mobile Search Bar */}
          <div className="pb-2.5 md:hidden">
            <form
              onSubmit={handleHeaderSearchSubmit}
              className="flex items-center gap-2 rounded-xl border border-[#dfe3ef] dark:border-slate-700 bg-[#f7f8fc] dark:bg-slate-900 pl-3 pr-1 py-1"
            >
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
              <input
                type="text"
                value={headerSearch}
                onChange={(e) => setHeaderSearch(e.target.value)}
                placeholder="খাঁটি অর্গানিক পণ্য খুঁজুন..."
                className="min-w-0 flex-1 bg-transparent text-sm text-slate-700 dark:text-slate-100 outline-none placeholder:text-slate-400"
              />
              <button
                type="submit"
                aria-label="Search"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white"
                style={{ backgroundColor: 'var(--ku-primary, #16a34a)' }}
              >
                <Search className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      </nav>

      {/* Slide-out Category & Store Menu Drawer (Opened via Left Circular Hamburger) */}
      <AnimatePresence>
        {menuDrawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMenuDrawerOpen(false)}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex no-print"
          >
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-80 max-w-[85vw] h-full bg-white dark:bg-[#111923] border-r border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden shadow-2xl"
            >
              <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="grid h-8 w-8 rounded-lg text-white place-items-center shadow-xs"
                    style={{ background: 'var(--ku-gradient-primary)' }}
                  >
                    <Leaf className="h-4 w-4" />
                  </span>
                  <span className="font-black text-sm text-[#081149] dark:text-white">{settings.storeName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMenuDrawerOpen(false)}
                  aria-label="Close menu"
                  className="grid h-8 w-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 place-items-center"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-5">
                <div className="space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 pb-1">
                    Quick Links
                  </p>
                  {[
                    { label: 'হোম (Home)', icon: Home, action: () => navigate('home') },
                    { label: `সব অর্গানিক পণ্য (${publishedProducts.length}+)`, icon: Store, action: () => navigate('shop', { categoryId: 'all' }) },
                    { label: user ? 'আমার প্রোফাইল (Profile)' : 'প্রোফাইল ও অ্যাকাউন্ট (Profile)', icon: UserIcon, action: () => navigate('account') },
                    { label: 'অর্ডার ট্র্যাক করুন', icon: Truck, action: () => navigate('track') },
                    { label: 'ব্যাচ QR যাচাই', icon: QrCode, action: () => navigate('trace', { traceCode: batches[0]?.batchNumber || '' }) },
                    { label: 'পাইকারি ও বাল্ক কোট (RFQ)', icon: FileSpreadsheet, action: () => openRfqModal() },
                    ...(canAccessMerchantBoard
                      ? [{ label: 'মার্চেন্ট বোর্ড (Seller Center)', icon: Sparkles, action: () => navigate('merchant') }]
                      : []),
                    { label: 'ডাইরেক্ট হোয়াটসঅ্যাপ অ্যাপ', icon: MessageCircle, action: openDirectWhatsAppApp },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          setMenuDrawerOpen(false);
                          item.action();
                        }}
                        className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-[var(--ku-primary-soft)] dark:hover:bg-slate-800 hover:text-[var(--ku-primary)] transition text-left"
                      >
                        <Icon className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuDrawerOpen(false);
                        navigate('admin');
                      }}
                      className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-xs font-bold text-[var(--ku-primary-dark)] dark:text-[var(--ku-primary-light)] bg-[var(--ku-primary-soft)] dark:bg-white/10 border border-[var(--ku-primary-soft-border)] dark:border-white/15 hover:opacity-90 transition text-left"
                    >
                      <Shield className="h-4 w-4 shrink-0" />
                      <span>এডমিন প্যানেল (Admin Console)</span>
                    </button>
                  )}
                </div>

                <div className="space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 pb-1">
                    Organic Categories
                  </p>
                  {categories
                    .filter((c) => c.active)
                    .sort((a, b) => a.displayOrder - b.displayOrder)
                    .map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setMenuDrawerOpen(false);
                          navigate('shop', { categoryId: cat.id });
                        }}
                        className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition text-left"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="h-9 w-9 rounded-xl border border-[rgb(var(--ku-primary-rgb)/0.18)] bg-white dark:bg-slate-800 p-0.5 shrink-0 shadow-xs">
                            <div className="h-full w-full rounded-[9px] overflow-hidden bg-[var(--ku-primary-50)]">
                              <ResilientImage
                                src={cat.image}
                                alt={cat.name}
                                priority
                                className="h-full w-full object-cover object-center contrast-[1.03] saturate-[1.04]"
                              />
                            </div>
                          </div>
                          <span
                            className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate"
                            style={cat.textColor ? { color: cat.textColor } : undefined}
                          >
                            {cat.bengaliName || cat.name}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {categoryCounts[cat.id] || 0}
                        </span>
                      </button>
                    ))}
                </div>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Storefront Content */}
      <main className="flex-1 w-full min-w-0">
        {view === 'home' && (
          <div className="ku-reveal-entrance bg-[var(--ku-bg)] dark:bg-[#0B1117] pb-14">
            <div className="max-w-[1280px] w-full mx-auto px-4 pt-3.5">
              {/* OfferTopUp Notice Bar */}
              {!topBannerDismissed && (
                <div
                  className="ku-notice-bar mb-3.5"
                  style={{ boxShadow: '0 2px 12px rgb(var(--ku-primary-rgb) / 0.08)' }}
                >
                  <span className="ku-notice-badge">
                    <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                    NOTICE
                  </span>
                  <div className="ku-notice-track">
                    <div className="ku-notice-marquee text-xs sm:text-[13px] font-semibold text-slate-700 dark:text-slate-200">
                      <span>
                        🌿 {settings.announcementText || 'খিদমাতুল উম্মাহ অর্গানিক শপ — ১০০% খাঁটি মধু, চুয়াডাঙ্গার খেজুর গুড়, ঘানি তেল ও সুন্নাহ খাদ্য সারা বাংলাদেশে ক্যাশ অন ডেলিভারিতে অর্ডার করুন · কুপন: UMMAH15 (১৫% ছাড়)'}
                      </span>
                      <span aria-hidden="true">
                        🌿 {settings.announcementText || 'খিদমাতুল উম্মাহ অর্গানিক শপ — ১০০% খাঁটি মধু, চুয়াডাঙ্গার খেজুর গুড়, ঘানি তেল ও সুন্নাহ খাদ্য সারা বাংলাদেশে ক্যাশ অন ডেলিভারিতে অর্ডার করুন · কুপন: UMMAH15 (১৫% ছাড়)'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTopBannerDismissed(true)}
                    aria-label="Close notice"
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:bg-slate-200 transition"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* OfferTopUp Home Banner Carousel */}
              {sections.showHero && (
                <div className="pb-3 md:pb-4">
                  <div className="relative overflow-hidden rounded-[12px] border border-[#e3e6ed] dark:border-slate-800 bg-white shadow-sm h-48 sm:h-64 md:h-[405px] flex items-center">
                    <ResilientImage
                      src={heroBanner.image || IMG_HUNTER_HONEY}
                      alt={heroBanner.title}
                      priority
                      className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
                    />
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background: 'var(--ku-gradient-hero)',
                      }}
                    />

                    <AnimatePresence mode="wait">
                      <motion.div
                        key={heroBanner.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                        className="relative z-10 max-w-xl px-5 sm:px-10 py-6 space-y-2.5 sm:space-y-3 text-white"
                      >
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-white/15 backdrop-blur-xs border border-white/25 px-2.5 py-1 text-[11px] font-bold text-amber-200">
                          <Leaf className="h-3.5 w-3.5" />
                          {heroBanner.subtitle || '2026 Single-Origin Organic · Lab QR Verified'}
                        </span>
                        <h1 className="text-xl sm:text-3xl lg:text-4xl font-black leading-tight tracking-tight text-white text-balance">
                          {heroBanner.title || 'Raw Sundarban Mangrove Honey'}
                        </h1>
                        <p className="hidden sm:block text-xs sm:text-sm text-white/90 leading-relaxed max-w-md">
                          {heroBanner.description ||
                            '100% authentic organic foods delivered nationwide with Cash on Delivery.'}
                        </p>
                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              const target = heroBanner.link || 'shop';
                              if (target.startsWith('cat-')) {
                                navigate('shop', { categoryId: target });
                              } else if (target === 'trace') {
                                navigate('trace', { traceCode: batches[0]?.batchNumber || '' });
                              } else {
                                navigate('shop', { categoryId: 'all' });
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs sm:text-sm font-bold text-white shadow-md hover:opacity-95 transition"
                            style={{ backgroundColor: 'var(--ku-primary, #16a34a)' }}
                          >
                            <span>{heroBanner.buttonText || 'অর্ডার করুন'}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={openDirectWhatsAppApp}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-xs border border-white/30 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white transition"
                          >
                            <MessageCircle className="h-3.5 w-3.5 text-[#4ADE80]" />
                            WhatsApp অর্ডার
                          </button>
                        </div>
                      </motion.div>
                    </AnimatePresence>

                    {activeBanners.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setHeroSlideIdx((i) => (i - 1 + activeBanners.length) % activeBanners.length)
                          }
                          aria-label="Previous slide"
                          className="hidden sm:grid absolute left-3 top-1/2 -translate-y-1/2 z-10 h-9 w-9 rounded-full bg-black/35 hover:bg-black/65 text-white place-items-center transition"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setHeroSlideIdx((i) => (i + 1) % activeBanners.length)}
                          aria-label="Next slide"
                          className="hidden sm:grid absolute right-3 top-1/2 -translate-y-1/2 z-10 h-9 w-9 rounded-full bg-black/35 hover:bg-black/65 text-white place-items-center transition"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>

                  {/* OfferTopUp Rectangular Bar Banner Pagination Dots Below Image */}
                  {activeBanners.length > 1 && (
                    <div className="mt-3 flex items-center justify-center gap-2">
                      {activeBanners.map((b, idx) => {
                        const isActive = heroSlideIdx % activeBanners.length === idx;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            aria-label={`Slide ${idx + 1}`}
                            onClick={() => setHeroSlideIdx(idx)}
                            className={`rounded-[2px] transition-all duration-300 ${
                              isActive
                                ? 'w-6 h-1.5 bg-[#081149] dark:bg-white'
                                : 'w-4 h-1 bg-slate-400/70 hover:bg-slate-600 dark:bg-slate-600 dark:hover:bg-slate-400'
                            }`}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Swipeable + Auto-Scrolling Organic Categories Carousel (Hand Swipe Left/Right + Click to Select) */}
              {sections.showCategories && sortedCategories.length > 0 && (
                <OrganicCategoryStrip
                  categories={sortedCategories}
                  categoryCounts={categoryCounts}
                  selectedCategoryId={shopCategory !== 'all' ? shopCategory : undefined}
                  onSelectCategory={(categoryId) => navigate('shop', { categoryId })}
                  onViewAll={() => navigate('shop', { categoryId: 'all' })}
                />
              )}

              {/* OfferTopUp 4-Column Quick Action Channel Bar */}
              <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3">
                {[
                  {
                    title: 'হোয়াটসঅ্যাপ অর্ডার',
                    subtitle: 'সরাসরি চ্যাট ও SMS অর্ডার',
                    icon: MessageCircle,
                    onClick: openDirectWhatsAppApp,
                  },
                  {
                    title: 'সব অর্গানিক পণ্য',
                    subtitle: `${publishedProducts.length}+ খাঁটি প্রাকৃতিক আইটেম`,
                    icon: Store,
                    onClick: () => navigate('shop', { categoryId: 'all' }),
                  },
                  {
                    title: 'পাইকারি ও বাল্ক (RFQ)',
                    subtitle: 'হোলসেল ডিলার রেট জানুন',
                    icon: FileSpreadsheet,
                    onClick: () => openRfqModal(),
                  },
                  {
                    title: 'ব্যাচ QR যাচাই',
                    subtitle: 'ল্যাব ও হারভেস্ট ট্র্যাকিং',
                    icon: QrCode,
                    onClick: () => navigate('trace', { traceCode: batches[0]?.batchNumber || '' }),
                  },
                ].map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <button
                      key={tile.title}
                      type="button"
                      onClick={tile.onClick}
                      className="flex items-center gap-2.5 rounded-[10px] px-3 py-2.5 sm:px-4 sm:py-3 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                      style={{
                        background: 'var(--ku-gradient-primary)',
                      }}
                    >
                      <span className="grid h-8 w-8 sm:h-9 sm:w-9 shrink-0 place-items-center rounded-full bg-white text-[var(--ku-primary)] shadow-xs">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-[13px] font-extrabold leading-tight truncate">
                          {tile.title}
                        </p>
                        <p className="text-[10px] sm:text-[11px] text-white/80 truncate">
                          {tile.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Collectible Store Vouchers & Delivery Discounts Strip */}
              <VoucherStrip
                coupons={coupons}
                viewer={voucherViewer}
                appliedCoupon={appliedCoupon}
                onApplyVoucher={(c) => setAppliedCoupon(c)}
                onNavigateCheckout={() => {
                  setCheckoutInitialStep('checkout');
                  navigate('checkout');
                }}
              />

              {/* Flash Deals · ফ্ল্যাশ অর্গানিক অফার (OfferTopUp Flash Sale Section Style) */}
              {sections.showFlashSale && flashDealProducts.length > 0 && (
                <section
                  className="mt-9 rounded-2xl border p-4 sm:p-5"
                  style={{
                    borderColor: 'color-mix(in srgb, var(--ku-primary) 18%, var(--ku-border))',
                    background:
                      'linear-gradient(180deg, color-mix(in srgb, var(--ku-primary) 6%, var(--ku-card)) 0%, var(--ku-card) 100%)',
                  }}
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="ku-section-heading flex items-center gap-2 text-lg sm:text-xl font-black tracking-tight text-[#081149] dark:text-[#E8EDF8]">
                      <span
                        className="grid h-7 w-7 place-items-center rounded-lg text-white shrink-0"
                        style={{ background: 'var(--ku-gradient-primary)' }}
                      >
                        <Zap className="h-4 w-4 fill-amber-300 text-amber-300" />
                      </span>
                      <span>
                        ফ্ল্যাশ অফার ·{' '}
                        <span className="text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                          Organic Deals
                        </span>
                      </span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigate('shop', { categoryId: 'all' })}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--ku-border)] bg-[var(--ku-card)] px-3 py-1.5 text-xs font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:border-[var(--ku-primary)] transition whitespace-nowrap"
                    >
                      সব দেখুন
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="ku-section-divider mb-4" />

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-3">
                    {flashDealProducts.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        isWishlisted={wishlist.includes(product.id)}
                        isCompared={compareIds.includes(product.id)}
                        onToggleWishlist={(id) => void toggleWishlist(id)}
                        onToggleCompare={toggleCompare}
                        onSelectProduct={(p) => navigate('product', { product: p })}
                        onQuickView={setQuickViewProduct}
                        onAddToCart={addToCart}
                        onBuyNow={(p, v) => buyNow(p, v, 1)}
                        onSelectSupplier={(merchantId) =>
                          navigate('shop', { categoryId: 'all', merchantId })
                        }
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* OfferTopUp Centered Split Heading + Popular Organic Grid */}
              {sections.showFeatured && (
                <section id="ku-offers-section" className="mt-11">
                  <div className="mb-5 text-center">
                    <h2 className="text-xl sm:text-2xl font-black tracking-tight text-[#081149] dark:text-[#E8EDF8]">
                      জনপ্রিয় অর্গানিক{' '}
                      <span className="text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] underline decoration-[var(--ku-primary)]/40 underline-offset-4">
                        কালেকশন
                      </span>
                    </h2>
                    <p className="mt-1 text-xs sm:text-sm text-[var(--ku-muted)]">
                      ১০০% খাঁটি প্রাকৃতিক মধু, গুড়, ঘি, তেল ও সুন্নাহ খাদ্য — সরাসরি বাগান ও খামার থেকে
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
                    {featuredProducts.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        isWishlisted={wishlist.includes(product.id)}
                        isCompared={compareIds.includes(product.id)}
                        onToggleWishlist={(id) => void toggleWishlist(id)}
                        onToggleCompare={toggleCompare}
                        onSelectProduct={(p) => navigate('product', { product: p })}
                        onQuickView={setQuickViewProduct}
                        onAddToCart={addToCart}
                        onBuyNow={(p, v) => buyNow(p, v, 1)}
                        onSelectSupplier={(merchantId) =>
                          navigate('shop', { categoryId: 'all', merchantId })
                        }
                      />
                    ))}
                  </div>
                </section>
              )}

              {/* Category-by-Category Organic Sections (OfferTopUp Split Heading Rhythm) */}
              {categoryShowcases.map(({ category, items }) => (
                <section key={category.id} className="mt-11">
                  <div className="mb-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="ku-section-heading text-lg sm:text-xl font-black tracking-tight text-[#081149] dark:text-[#E8EDF8] truncate">
                        <span>
                          <span style={category.textColor ? { color: category.textColor } : undefined}>
                            {category.bengaliName || category.name}
                          </span>{' '}
                          <span className="text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                            · {category.name}
                          </span>
                        </span>
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('shop', { categoryId: category.id })}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[var(--ku-border)] bg-[var(--ku-card)] px-3 py-1.5 text-xs font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] hover:border-[var(--ku-primary)] transition"
                    >
                      সবগুলো দেখুন
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="ku-section-divider mb-4" />

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
                    {items.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        isWishlisted={wishlist.includes(product.id)}
                        isCompared={compareIds.includes(product.id)}
                        onToggleWishlist={(id) => void toggleWishlist(id)}
                        onToggleCompare={toggleCompare}
                        onSelectProduct={(p) => navigate('product', { product: p })}
                        onQuickView={setQuickViewProduct}
                        onAddToCart={addToCart}
                        onBuyNow={(p, v) => buyNow(p, v, 1)}
                        onSelectSupplier={(merchantId) =>
                          navigate('shop', { categoryId: 'all', merchantId })
                        }
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </div>
        )}

        {view === 'shop' && (
          <ShopView
            products={publishedProducts}
            categories={categories}
            merchants={effectiveMerchants}
            initialCategory={shopCategory}
            initialSearch={shopSearch}
            initialMerchantId={shopMerchantId}
            initialReadyToShip={shopReadyToShip}
            aiEnabled={settings.aiEnabled}
            wishlist={wishlist}
            compareIds={compareIds}
            defaultGridCols={activeTheme.productCardDensity === 'compact' ? 4 : 3}
            onNavigateHome={() => navigate('home')}
            onToggleWishlist={(id) => void toggleWishlist(id)}
            onToggleCompare={toggleCompare}
            onSelectProduct={(p) => navigate('product', { product: p })}
            onQuickView={setQuickViewProduct}
            onAddToCart={addToCart}
            onBuyNow={(p, v) => buyNow(p, v, 1)}
          />
        )}

        {view === 'product' && selectedProduct && (() => {
          const activeProd = products.find((p) => p.id === selectedProduct.id) || selectedProduct;
          const canEditThis = isAdmin || (Boolean(user) && activeProd.merchantId === user?.uid);
          return (
            <ProductDetailView
              product={activeProd}
              productMedia={dbProductMedia.filter((m) => m.product_id === activeProd.id)}
              reviewMedia={dbReviewMedia.filter((m) => m.product_id === activeProd.id)}
              allProducts={products}
              reviews={reviews}
              batches={batches}
              coupons={coupons}
              appliedCoupon={appliedCoupon}
              voucherViewer={voucherViewer}
              cartCount={cartCount}
              user={user}
              aiEnabled={settings.aiEnabled}
              whatsappNumber={settings.whatsappNumber}
              wishlist={wishlist}
              compareIds={compareIds}
              canEditProduct={canEditThis}
              onApplyCoupon={setAppliedCoupon}
              onOpenCart={() => setCartOpen(true)}
              onNavigateCheckout={() => {
                setCheckoutInitialStep('checkout');
                navigate('checkout');
              }}
              onEditProduct={(prod) => {
                if (isAdmin) {
                  setAdminInitialEditProduct(prod);
                  navigate('admin');
                } else {
                  navigate('merchant');
                }
              }}
              onDeleteProduct={async (prod) => {
                try {
                  await deleteDocAdmin('products', prod.id, prod.name);
                  navigate('shop', { categoryId: 'all' });
                } catch {
                  // Handled cleanly in firestoreStore
                }
              }}
              onRequestRfq={(prod, qtyVal) => openRfqModal(prod, qtyVal)}
              onSelectSupplier={(merchantId) =>
                navigate('shop', { categoryId: 'all', merchantId })
              }
              onToggleWishlist={(id) => void toggleWishlist(id)}
              onToggleCompare={toggleCompare}
              onAddToCart={addToCart}
              onBuyNow={buyNow}
              onSelectProduct={(p) => navigate('product', { product: p })}
              onQuickView={setQuickViewProduct}
              onNavigateTrace={(code) => navigate('trace', { traceCode: code })}
              onSignInPrompt={handleSignIn}
              onBack={() => navigate('shop')}
            />
          );
        })()}

        {view === 'checkout' && (
          <CheckoutView
            key={`checkout-${checkoutInitialStep}`}
            initialStep={checkoutInitialStep}
            items={cart}
            coupons={coupons}
            appliedCoupon={appliedCoupon}
            viewer={voucherViewer}
            settings={settings}
            user={user}
            profile={profile}
            onUpdateQty={updateCartQty}
            onRemoveItem={removeCartItem}
            onApplyCoupon={setAppliedCoupon}
            onBackToShop={() => navigate('shop')}
            onOrderSuccess={() => {
              setCart([]);
              setAppliedCoupon(null);
              if (user?.uid) {
                void refreshUserOrderStats(user.uid);
              }
            }}
            onTrackOrder={(orderCode) => navigate('track', { trackCode: orderCode })}
          />
        )}

        {view === 'trace' && (
          <TraceabilityView
            batches={batches}
            products={products}
            initialBatchCode={traceCode}
            onSelectProduct={(p) => navigate('product', { product: p })}
          />
        )}

        {view === 'track' && <OrderTrackingView initialOrderCode={trackCode} />}

        {(view === 'login' || view === 'register') && (
          <LoginView
            storeName={settings.storeName}
            initialMode={view === 'register' ? 'register' : 'login'}
            authError={authError}
            onClearError={() => setAuthError('')}
            onGoogleSignIn={handleGoogleSignIn}
            onEmailSignIn={handleEmailSignIn}
            onEmailRegister={handleEmailRegister}
            onPasswordReset={handlePasswordReset}
            onBackHome={() => navigate('home')}
          />
        )}

        {view === 'account' && (
          <CustomerAccountView
            user={user}
            profile={profile}
            isAdmin={isAdmin}
            canAccessMerchant={canAccessMerchantBoard}
            isDarkMode={isDarkMode}
            products={products}
            coupons={coupons}
            wishlist={wishlist}
            cartCount={cartCount}
            whatsappNumber={settings.whatsappNumber}
            onSignIn={() => navigate('login')}
            onRegister={() => navigate('register')}
            onSignOut={handleSignOut}
            onToggleDarkMode={toggleDarkMode}
            onOpenAdmin={() => navigate('admin')}
            onOpenMerchant={() => navigate('merchant')}
            onOpenCart={() => setCartOpen(true)}
            onOpenTrack={() => navigate('track')}
            onOpenTrace={() => navigate('trace', { traceCode: batches[0]?.batchNumber || '' })}
            onOpenHelp={() => navigate('policies')}
            onToggleWishlist={(id) => void toggleWishlist(id)}
            onSelectProduct={(p) => navigate('product', { product: p })}
            onAddToCart={addToCart}
            onBuyNow={(p, v) => buyNow(p, v, 1)}
            onTrackOrder={(orderCode) => navigate('track', { trackCode: orderCode })}
            onRefreshProfile={() => void refreshProfile()}
          />
        )}

        {(view === 'blog' || view === 'about' || view === 'contact' || view === 'policies') && (
          <BlogAndPagesView
            mode={view}
            blogs={blogs}
            settings={settings}
            initialBlogId={selectedBlogId}
          />
        )}
      </main>

      {/* OfferTopUp Style 2-Column Footer (.footer2) */}
      <footer className="border-y border-[#e3e6ed] dark:border-slate-800 bg-[#f3f4f6] dark:bg-[#111923] text-[#081149] dark:text-slate-100 no-print">
        <div className="max-w-[1280px] w-full mx-auto px-4 grid gap-8 py-9 md:grid-cols-[minmax(0,1fr)_minmax(320px,420px)] md:items-start md:gap-12 md:py-12">
          {/* Left Column: Logo, Organic Mission, Notice Block & White Shadowed Channel Boxes */}
          <div>
            <div className="flex items-center gap-3">
              <span
                className="grid h-11 w-11 rounded-[14px] text-white place-items-center shrink-0 shadow-sm"
                style={{
                  background: 'var(--ku-gradient-primary)',
                }}
              >
                <Leaf className="h-5 w-5" />
              </span>
              <div>
                <span className="block text-xl sm:text-2xl font-black tracking-tight text-[#081149] dark:text-white">
                  {settings.storeName}
                </span>
                <span className="text-xs font-semibold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                  Pure Organic Marketplace Bangladesh
                </span>
              </div>
            </div>

            <div className="mt-4 rounded-xl bg-white dark:bg-[#16202c] border border-[#e7e9f2] dark:border-slate-800 p-4 shadow-xs">
              <p className="text-xs sm:text-sm font-bold text-[#081149] dark:text-white flex items-center gap-1.5">
                <Bell className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]" />
                নোটিশ ও বিশ্বস্ততার অঙ্গীকার:
              </p>
              <p className="mt-1.5 text-xs sm:text-sm leading-6 text-slate-600 dark:text-slate-300">
                খিদমাতুল উম্মাহ শপে বিক্রিত প্রতিটি অর্গানিক পণ্য (মধু, চুয়াডাঙ্গার খেজুর গুড়, ঘানি ভাঙা তেল, গাওয়া ঘি ও খেজুর) সরাসরি কৃষক ও মৌয়ালদের কাছ থেকে সংগৃহীত এবং ব্যাচ QR কোড দ্বারা যাচাইকৃত। সারা বাংলাদেশে ক্যাশ অন ডেলিভারি সুবিধা।
              </p>
            </div>

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => navigate('shop', { categoryId: 'all' })}
                className="ku-footer-support-box flex items-center gap-2.5 px-3.5 py-2.5 text-left"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--ku-primary-soft)] dark:bg-white/10 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                  <Store className="h-4 w-4" />
                </span>
                <span className="text-xs font-extrabold truncate">All Organic</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('track')}
                className="ku-footer-support-box flex items-center gap-2.5 px-3.5 py-2.5 text-left"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--ku-primary-soft)] dark:bg-white/10 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                  <Truck className="h-4 w-4" />
                </span>
                <span className="text-xs font-extrabold truncate">Track Order</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('trace', { traceCode: batches[0]?.batchNumber || '' })}
                className="ku-footer-support-box flex items-center gap-2.5 px-3.5 py-2.5 text-left"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--ku-primary-soft)] dark:bg-white/10 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                  <QrCode className="h-4 w-4" />
                </span>
                <span className="text-xs font-extrabold truncate">Batch QR</span>
              </button>

              {canAccessMerchantBoard && (
                <button
                  type="button"
                  onClick={() => navigate('merchant')}
                  className="ku-footer-support-box flex items-center gap-2.5 px-3.5 py-2.5 text-left"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--ku-primary-soft)] dark:bg-white/10 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-extrabold truncate">Merchant Board</span>
                </button>
              )}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigate('admin')}
                  className="ku-footer-support-box flex items-center gap-2.5 px-3.5 py-2.5 text-left"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--ku-primary-soft)] dark:bg-white/10 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                    <ShieldCheck className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-extrabold truncate">Admin Panel</span>
                </button>
              )}

              <div className="flex items-center">
                <PWAInstallButton />
              </div>
            </div>
          </div>

          {/* Right Column: OfferTopUp Stacked White Contact Support Cards */}
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-[#081149] dark:text-white">
              Contact Us{' '}
              <span className="text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">· যোগাযোগ</span>
            </h2>
            <div className="mt-4 grid gap-3">
              <button
                type="button"
                onClick={openDirectWhatsAppApp}
                className="ku-footer-support-box flex w-full items-center gap-4 p-4 text-left"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#25d366] text-white shadow-xs">
                  <MessageCircle className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm sm:text-base font-extrabold text-[#081149] dark:text-white">
                    Whatsapp HelpLine{' '}
                    <span className="ml-0.5 inline-flex h-[17px] w-[17px] -translate-y-px items-center justify-center rounded-full bg-[#1d9bf0] align-middle text-white">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300">
                    সকাল ৮টা থেকে রাত ১২টা · সরাসরি মেসেজ করুন
                  </p>
                </div>
              </button>

              <a
                href={`tel:${settings.contactPhone}`}
                className="ku-footer-support-box flex w-full items-center gap-4 p-4 text-left"
              >
                <span
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-white shadow-xs"
                  style={{ backgroundColor: 'var(--ku-primary, #16a34a)' }}
                >
                  <Phone className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm sm:text-base font-extrabold text-[#081149] dark:text-white">
                    হেল্পলাইন কল করুন{' '}
                    <span className="ml-0.5 inline-flex h-[17px] w-[17px] -translate-y-px items-center justify-center rounded-full bg-[#1d9bf0] align-middle text-white">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                  </p>
                  <p className="mt-0.5 font-mono text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                    {settings.contactPhone} · {(settings.address || 'Bangladesh').split(',')[0]}
                  </p>
                </div>
              </a>

              <button
                type="button"
                onClick={() => openRfqModal()}
                className="ku-footer-support-box flex w-full items-center gap-4 p-4 text-left"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#F56B01] text-white shadow-xs">
                  <FileSpreadsheet className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm sm:text-base font-extrabold text-[#081149] dark:text-white">
                    পাইকারি ও বাল্ক কোট (RFQ){' '}
                    <span className="ml-0.5 inline-flex h-[17px] w-[17px] -translate-y-px items-center justify-center rounded-full bg-[#1d9bf0] align-middle text-white">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300">
                    মধু, গুড় ও তেলের হোলসেল ডিলার অর্ডার
                  </p>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* OfferTopUp Centered Legal Bar & Credit Strip */}
        <div
          className="bg-white dark:bg-[#0B1117] text-center"
          style={{ borderTop: '2px solid rgba(193, 188, 188, 0.16)' }}
        >
          <div className="max-w-[1280px] mx-auto flex flex-col items-center justify-center px-3 pt-5 pb-6 md:pb-5 text-sm">
            <nav
              className="ku-footer-legal-links text-slate-600 dark:text-slate-300"
              aria-label="Legal pages"
            >
              <button type="button" onClick={() => navigate('about')}>
                About Us
              </button>
              <button type="button" onClick={() => navigate('policies')}>
                Terms &amp; Conditions
              </button>
              <button type="button" onClick={() => navigate('policies')}>
                Privacy Policy
              </button>
              <button type="button" onClick={() => navigate('policies')}>
                Refund &amp; Return Policy
              </button>
              <button type="button" onClick={() => navigate('contact')}>
                Contact Us
              </button>
            </nav>

            <div className="mt-2 text-center tracking-wide text-black dark:text-slate-100 text-sm">
              <span>© {new Date().getFullYear()} {settings.storeName} · All Rights Reserved | Developed By </span>
              <span className="font-bold text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]">
                Tech Team
              </span>
            </div>
          </div>
        </div>
      </footer>

      {/* OfferTopUp Mobile Bottom Navigation Dock (5-slot rounded top bar with center elevated primary FAB; Merchant removed for normal users) */}
      {view !== 'product' && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#111923]/95 backdrop-blur-md rounded-t-[20px] border-t border-[#e3e6ed] dark:border-slate-800 shadow-[0_-6px_24px_rgba(15,23,42,0.08)] grid grid-cols-5 h-16 text-[11px] font-bold text-[#50607A] dark:text-slate-300 no-print">
          <button
            type="button"
            onClick={() => navigate('home')}
            className={`flex flex-col items-center justify-center gap-0.5 ${
              view === 'home' ? 'text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-extrabold' : ''
            }`}
          >
            <Home className="h-5 w-5" />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => (user ? navigate('account') : navigate('track'))}
            className={`flex flex-col items-center justify-center gap-0.5 ${
              view === 'track' ? 'text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-extrabold' : ''
            }`}
          >
            <ShoppingBag className="h-5 w-5" />
            <span>{user ? 'My Orders' : 'Track'}</span>
          </button>

          <div className="relative flex flex-col items-center justify-end pb-1.5">
            <button
              type="button"
              onClick={() => navigate('shop', { categoryId: 'all' })}
              aria-label="Browse All Organic Products"
              className="absolute -top-6 grid h-14 w-14 place-items-center rounded-full border-4 border-white dark:border-[#111923] text-white shadow-lg transition active:scale-95"
              style={{ background: 'var(--ku-gradient-primary)' }}
            >
              <Store className="h-6 w-6" />
            </button>
            <span className={view === 'shop' ? 'text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-extrabold' : ''}>
              সব পণ্য
            </span>
          </div>

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-[#081149] dark:text-white font-bold"
          >
            <ShoppingCart className="h-5 w-5" />
            <span className="tabular-nums whitespace-nowrap">Cart ({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('account')}
            className={`flex flex-col items-center justify-center gap-0.5 ${
              view === 'account' || view === 'login' || view === 'register'
                ? 'text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)] font-extrabold'
                : ''
            }`}
          >
            <UserIcon className="h-5 w-5" />
            <span>My Account</span>
          </button>
        </nav>
      )}

      {/* Slide-over Cart Drawer */}
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        recentlyViewed={recentlyViewed}
        coupons={coupons}
        appliedCoupon={appliedCoupon}
        freeDeliveryThreshold={settings.freeDeliveryThreshold}
        onUpdateQty={updateCartQty}
        onChangeVariant={changeCartVariant}
        onRemoveItem={removeCartItem}
        onApplyCoupon={setAppliedCoupon}
        onQuickAddProduct={(p) => {
          const v = p.variants?.[0] || {
            id: `${p.id}-std`,
            weight: '500g',
            sku: p.sku,
            regularPrice: p.regularPrice,
            salePrice: p.salePrice,
            stock: p.stock,
          };
          addToCart(p, v, 1);
        }}
        onViewFullCart={() => {
          setCartOpen(false);
          setCheckoutInitialStep('cart');
          navigate('checkout');
        }}
        onProceedCheckout={() => {
          setCartOpen(false);
          setCheckoutInitialStep('checkout');
          navigate('checkout');
        }}
      />

      {/* Product Quick View Modal */}
      <ProductQuickViewModal
        key={quickViewProduct?.id || 'qv'}
        product={quickViewProduct}
        productMedia={
          quickViewProduct
            ? dbProductMedia.filter((m) => m.product_id === quickViewProduct.id)
            : []
        }
        batches={batches}
        isWishlisted={quickViewProduct ? wishlist.includes(quickViewProduct.id) : false}
        onClose={() => setQuickViewProduct(null)}
        onToggleWishlist={(id) => void toggleWishlist(id)}
        onAddToCart={addToCart}
        onBuyNow={buyNow}
        onOpenFullDetails={(p) => navigate('product', { product: p })}
        onNavigateTrace={(code) => navigate('trace', { traceCode: code })}
      />

      {/* 2-Product Side-by-Side Comparison Modal & Floating Tray */}
      <ProductCompareModal
        open={compareModalOpen}
        products={compareIds
          .map((id) => products.find((p) => p.id === id))
          .filter((p): p is Product => Boolean(p))}
        onClose={() => setCompareModalOpen(false)}
        onRemoveProduct={(id) => setCompareIds((prev) => prev.filter((x) => x !== id))}
        onSelectProduct={(p) => navigate('product', { product: p })}
        onAddToCart={addToCart}
      />

      {compareIds.length > 0 && !compareModalOpen && (
        <div className="fixed bottom-20 md:bottom-6 left-4 z-40 flex items-center gap-2 rounded-full bg-[var(--ku-card)] border border-[var(--ku-border)] shadow-xl pl-3.5 pr-2 py-1.5 no-print">
          <Scale className="h-4 w-4 text-[var(--ku-primary)] dark:text-[var(--ku-primary-light)]" />
          <button
            type="button"
            onClick={() => setCompareModalOpen(true)}
            className="text-xs font-semibold text-[var(--ku-text)] hover:text-[var(--ku-primary)]"
          >
            Compare ({compareIds.length}/2)
          </button>
          <button
            type="button"
            onClick={() => setCompareIds([])}
            aria-label="Clear compare list"
            className="p-1 rounded-full text-[var(--ku-muted)] hover:text-[var(--ku-text)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Wholesale Request for Quotation (RFQ) Modal */}
      {rfqModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
          onClick={() => setRfqModalOpen(false)}
        >
          <form
            onSubmit={handleRfqSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-[var(--ku-card)] text-[var(--ku-text)] border border-[var(--ku-border)] rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--ku-border)] pb-3">
              <div>
                <h2 className="text-base font-bold">Request Wholesale Quote (RFQ)</h2>
                <p className="text-xs text-[var(--ku-muted)] mt-0.5">
                  Send one bulk sourcing request to all verified organic suppliers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRfqModalOpen(false)}
                className="p-1 text-[var(--ku-muted)] hover:text-[var(--ku-text)]"
                aria-label="Close RFQ modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {rfqNotice && (
              <p className="p-2.5 rounded-xl bg-[var(--ku-primary-soft)] dark:bg-white/10 border border-[var(--ku-primary-soft-border)] dark:border-white/15 text-xs font-medium text-[var(--ku-primary-dark)] dark:text-[var(--ku-primary-light)]">
                {rfqNotice}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Your Name *</label>
                <input
                  required
                  value={rfqBuyerName}
                  onChange={(e) => setRfqBuyerName(e.target.value)}
                  placeholder="Buyer / Company Name"
                  className="w-full rounded-xl border border-[var(--ku-border)] bg-[var(--ku-bg)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Phone / WhatsApp *</label>
                <input
                  required
                  value={rfqBuyerPhone}
                  onChange={(e) => setRfqBuyerPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full rounded-xl border border-[var(--ku-border)] bg-[var(--ku-bg)] px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Organic Product Needed *</label>
                <input
                  required
                  value={rfqProductName}
                  onChange={(e) => setRfqProductName(e.target.value)}
                  placeholder="e.g., Sundarbans Raw Honey or Chuadanga Patali Gur"
                  className="w-full rounded-xl border border-[var(--ku-border)] bg-[var(--ku-bg)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Bulk Quantity</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={rfqQty}
                  onChange={(e) => setRfqQty(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--ku-border)] bg-[var(--ku-bg)] px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Unit (kg / jar / pack)</label>
                <input
                  value={rfqUnit}
                  onChange={(e) => setRfqUnit(e.target.value)}
                  className="w-full rounded-xl border border-[var(--ku-border)] bg-[var(--ku-bg)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Delivery District</label>
                <select
                  value={rfqDistrict}
                  onChange={(e) => setRfqDistrict(e.target.value)}
                  className="w-full rounded-xl border border-[var(--ku-border)] bg-[var(--ku-bg)] px-3 py-2 text-sm"
                >
                  {BANGLADESH_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Target Unit Price (৳, optional)</label>
                <input
                  type="number"
                  min={0}
                  value={rfqTargetPrice}
                  onChange={(e) => setRfqTargetPrice(e.target.value)}
                  placeholder="e.g., 650"
                  className="w-full rounded-xl border border-[var(--ku-border)] bg-[var(--ku-bg)] px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Packaging / Purity Notes</label>
              <textarea
                rows={2}
                value={rfqNotes}
                onChange={(e) => setRfqNotes(e.target.value)}
                placeholder="Mention custom branding, jar sizes, or recurring monthly delivery..."
                className="w-full rounded-xl border border-[var(--ku-border)] bg-[var(--ku-bg)] p-2.5 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRfqModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[var(--ku-border)] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={rfqBusy}
                className="px-5 py-2 rounded-xl bg-[var(--ku-primary)] text-white text-xs font-bold hover:opacity-95 disabled:opacity-50"
              >
                {rfqBusy ? 'Submitting RFQ...' : 'Submit Wholesale Quote Request'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Direct WhatsApp App Order & Support Desk */}
      <AIChatWidget
        enabled={settings.aiEnabled}
        hideOnMobile={view === 'product'}
        whatsappNumber={settings.whatsappNumber}
        storeName={settings.storeName}
        products={products}
        coupons={coupons}
        deliveryZones={settings.deliveryZones}
        freeDeliveryThreshold={settings.freeDeliveryThreshold}
        onAddToCart={addToCart}
        onLoadCartForCheckout={(items) => {
          setCart(items);
          setCheckoutInitialStep('checkout');
          navigate('checkout');
        }}
      />
      <OfflineIndicator />
    </div>
  );
}
